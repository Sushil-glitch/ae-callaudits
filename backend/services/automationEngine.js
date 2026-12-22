const prisma = require('../lib/prisma')
const { getIstDateString, getIstMinutesOfDay, parseHmToMinutes } = require('../utils/time')
const { getEffectiveProvider, processPendingOutbox, syncAllFromWorkbook } = require('./workbookAdapter')
const { sendMail } = require('./mailer')

const DEFAULT_RULES = [
  { name: 'Workbook Sync Retry Worker', jobKey: 'workbook_sync', cronExpr: '*/5 * * * *' },
  { name: 'WorkBook Slot Reminder Emails (11:00 AM, 12:40 PM, 4:40 PM, 7:00 PM IST)', jobKey: 'workbook_slot_reminders', cronExpr: '50,30 10,12,16,18 * * *' },
  { name: 'Missed Audit Detection', jobKey: 'missed_detection', cronExpr: '*/15 * * * *' },
  { name: 'Expired Session Cleanup', jobKey: 'session_cleanup', cronExpr: '0 * * * *' },
  { name: 'Daily Audit Digest (8:00 PM IST)', jobKey: 'daily_digest', cronExpr: '0 20 * * *' },
]

const WORKBOOK_REMINDER_SLOTS = [
  { key: '1100', label: '11:00 AM', targetMin: 11 * 60 },
  { key: '1240', label: '12:40 PM', targetMin: 12 * 60 + 40 },
  { key: '1640', label: '4:40 PM', targetMin: 16 * 60 + 40 },
  { key: '1900', label: '7:00 PM', targetMin: 19 * 60 },
]

async function ensureDefaultAutomationRules() {
  for (const r of DEFAULT_RULES) {
    await prisma.automationRule.upsert({
      where: { jobKey: r.jobKey },
      update: {},
      create: r,
    })
  }
}

async function runJobWithLock(rule, idempotencyKey, fn) {
  const now = new Date()
  // Acquire DB lock to prevent duplicate execution across restarts/instances
  const locked = await prisma.automationRule.updateMany({
    where: {
      id: rule.id,
      isEnabled: true,
      OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }],
    },
    data: { lockedUntil: new Date(now.getTime() + 5 * 60 * 1000) },
  })
  if (locked.count === 0) return

  const existingExec = await prisma.jobExecution.findUnique({ where: { idempotency: idempotencyKey } })
  if (existingExec && existingExec.status === 'SUCCESS') {
    await prisma.automationRule.update({ where: { id: rule.id }, data: { lockedUntil: null } })
    return
  }

  const exec = await prisma.jobExecution.upsert({
    where: { idempotency: idempotencyKey },
    update: { status: 'RUNNING', attempts: { increment: 1 } },
    create: { ruleId: rule.id, idempotency: idempotencyKey, status: 'RUNNING' },
  })

  try {
    await fn()
    await prisma.$transaction([
      prisma.jobExecution.update({ where: { id: exec.id }, data: { status: 'SUCCESS', finishedAt: new Date() } }),
      prisma.automationRule.update({ where: { id: rule.id }, data: { lastRunAt: new Date(), lockedUntil: null } }),
    ])
  } catch (err) {
    await prisma.$transaction([
      prisma.jobExecution.update({ where: { id: exec.id }, data: { status: 'FAILED', error: err.message, finishedAt: new Date() } }),
      prisma.automationRule.update({ where: { id: rule.id }, data: { lockedUntil: null } }),
    ])
  }
}

async function runAutomationTick(io = null) {
  const rules = await prisma.automationRule.findMany({ where: { isEnabled: true } })
  const todayIst = getIstDateString()
  const nowMin = getIstMinutesOfDay()
  const minuteBucket = Math.floor(Date.now() / 60000)

  for (const rule of rules) {
    if (rule.jobKey === 'workbook_sync') {
      await runJobWithLock(rule, `wb_${minuteBucket}`, async () => {
        await processPendingOutbox(io)
        if (getEffectiveProvider() === 'external') {
          const existing = await prisma.workbookSyncSnapshot.findUnique({ where: { syncDate: todayIst }, select: { syncedAt: true } })
          const staleMs = 5 * 60 * 1000
          if (!existing || Date.now() - new Date(existing.syncedAt).getTime() > staleMs) {
            await syncAllFromWorkbook(todayIst, 'Automation Scheduler', io)
          }
        }
      })
    } else if (rule.jobKey === 'session_cleanup') {
      const hourBucket = Math.floor(Date.now() / 3600000)
      await runJobWithLock(rule, `sess_${hourBucket}`, async () => {
        await prisma.userSession.deleteMany({ where: { expiresAt: { lt: new Date() } } })
      })
    } else if (rule.jobKey === 'missed_detection') {
      const slotBucket = Math.floor(Date.now() / 900000)
      await runJobWithLock(rule, `miss_${todayIst}_${slotBucket}`, async () => {
        const isHoliday = await prisma.holiday.findUnique({ where: { date: todayIst } })
        if (isHoliday) return
        const approvedLeaves = await prisma.leaveRecord.findMany({
          where: { status: 'APPROVED', startDate: { lte: todayIst }, endDate: { gte: todayIst } },
          select: { userId: true },
        })
        const exemptUsers = new Set(approvedLeaves.map(l => l.userId))
        const slots = await prisma.auditSlot.findMany({ where: { isActive: true } })
        const employees = await prisma.user.findMany({
          where: { isActive: true, deletedAt: null, role: { name: 'EMPLOYEE' } },
          select: { id: true },
        })
        const existingSubs = await prisma.auditSubmission.findMany({
          where: { auditDate: todayIst },
          select: { userId: true, slotId: true },
        })
        const existingSet = new Set(existingSubs.map(x => `${x.userId}:${x.slotId}`))
        const toCreate = []
        for (const s of slots) {
          if (nowMin > parseHmToMinutes(s.deadlineIst) + 15) {
            for (const emp of employees) {
              if (exemptUsers.has(emp.id)) continue
              if (!existingSet.has(`${emp.id}:${s.id}`)) {
                toCreate.push({
                  userId: emp.id,
                  slotId: s.id,
                  auditDate: todayIst,
                  status: 'MISSED',
                  missReason: 'Auto-detected missed deadline',
                })
              }
            }
          }
        }
        if (toCreate.length > 0) {
          await prisma.auditSubmission.createMany({ data: toCreate, skipDuplicates: true })
          if (io) io.emit('audit:submitted', { date: todayIst, autoMissed: toCreate.length })
        }
      })
    } else if (rule.jobKey === 'workbook_slot_reminders') {
      const activeSlot = WORKBOOK_REMINDER_SLOTS.find(s => nowMin >= s.targetMin - 10 && nowMin <= s.targetMin + 15)
      if (!activeSlot) continue
      await runJobWithLock(rule, `wb_rem_${todayIst}_${activeSlot.key}`, async () => {
        const isHoliday = await prisma.holiday.findUnique({ where: { date: todayIst } })
        if (isHoliday) return

        const [approvedLeaves, employees, snap] = await Promise.all([
          prisma.leaveRecord.findMany({
            where: { status: 'APPROVED', startDate: { lte: todayIst }, endDate: { gte: todayIst } },
            select: { userId: true },
          }),
          prisma.user.findMany({
            where: { isActive: true, deletedAt: null, role: { name: 'EMPLOYEE' } },
            select: { id: true, name: true, email: true },
          }),
          prisma.workbookSyncSnapshot.findUnique({ where: { syncDate: todayIst }, select: { salepoint: true } }),
        ])

        const exemptUsers = new Set(approvedLeaves.map(l => l.userId))
        const spByEmail = new Map()
        ;(snap?.salepoint?.rows || []).forEach(r => {
          if (r.user?.email) spByEmail.set(r.user.email.trim().toLowerCase(), r)
        })

        const targets = employees.filter(emp => {
          if (exemptUsers.has(emp.id)) return false
          if (!emp.email || !emp.email.includes('@')) return false
          const sp = spByEmail.get(emp.email.trim().toLowerCase())
          if (sp && Number(sp.intervals?.[`slot${activeSlot.key}`] || 0) > 0) return false
          return true
        })
        if (targets.length === 0) return

        const notifTitle = `WorkBook Reminder — ${activeSlot.label} Slot`
        const notifMsg = `Please update your WorkBook calls for the ${activeSlot.label} IST checkpoint.`
        await prisma.notification.createMany({
          data: targets.map(t => ({ userId: t.id, title: notifTitle, message: notifMsg, type: 'info' })),
        })
        if (io) {
          targets.forEach(t => io.to(`user:${t.id}`).emit('notification:new', { userId: t.id, title: notifTitle, message: notifMsg, type: 'info' }))
        }

        let sentCount = 0
        const BATCH_SIZE = 5
        for (let i = 0; i < targets.length; i += BATCH_SIZE) {
          const batch = targets.slice(i, i + BATCH_SIZE)
          const results = await Promise.allSettled(batch.map(emp => {
            const safeName = String(emp.name || 'Team Member').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            const text = [
              `Hello ${emp.name || 'Team Member'},`,
              '',
              `This is an automated reminder to update your WorkBook call entries for the ${activeSlot.label} IST slot (${todayIst}).`,
              '',
              'Please log in to WorkBook and AuditFlow to ensure your attempted, answered, and converted calls are up to date.',
              '',
              'Regards,',
              'Audit Team',
            ].join('\n')
            const html = `
              <div style="font-family: Arial, sans-serif; color: #1e293b; line-height: 1.6;">
                <p>Hello ${safeName},</p>
                <p>This is an automated reminder to update your <strong>WorkBook</strong> call entries for the <strong>${activeSlot.label} IST</strong> slot (${todayIst}).</p>
                <p>Please log in to WorkBook and AuditFlow to ensure your attempted, answered, and converted calls are up to date.</p>
                <p>Regards,<br/><strong>Audit Team</strong></p>
              </div>
            `.trim()
            return sendMail({
              to: emp.email,
              fromName: 'Audit Team',
              subject: `WorkBook Update Reminder — ${activeSlot.label} Slot`,
              text,
              html,
            })
          }))
          results.forEach(r => {
            if (r.status === 'fulfilled' && r.value?.sent && r.value?.mode === 'smtp') sentCount++
          })
        }

        await prisma.activityLog.create({
          data: {
            actorName: 'Automation Scheduler',
            role: 'SYSTEM',
            action: `Sent WorkBook ${activeSlot.label} slot reminder to ${sentCount}/${targets.length} employee(s)`,
          },
        }).catch(() => {})
      })
    }
  }
}

let intervalHandle = null
function startAutomationScheduler(io = null) {
  ensureDefaultAutomationRules()
    .then(() => runAutomationTick(io))
    .catch(err => console.error('[Automation] Init error:', err.message))

  if (!intervalHandle) {
    intervalHandle = setInterval(() => {
      runAutomationTick(io).catch(err => console.error('[Automation] Tick error:', err.message))
    }, 5 * 60 * 1000)
  }
}

function stopAutomationScheduler() {
  if (intervalHandle) {
    clearInterval(intervalHandle)
    intervalHandle = null
  }
}

module.exports = { ensureDefaultAutomationRules, runAutomationTick, startAutomationScheduler, stopAutomationScheduler }
