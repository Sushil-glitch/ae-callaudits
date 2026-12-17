const prisma = require('../lib/prisma')
const { getIstDateString, getIstMinutesOfDay, parseHmToMinutes } = require('../utils/time')
const { getEffectiveProvider, processPendingOutbox, syncAllFromWorkbook } = require('./workbookAdapter')

const DEFAULT_RULES = [
  { name: 'Workbook Sync Retry Worker', jobKey: 'workbook_sync', cronExpr: '*/1 * * * *' },
  { name: 'Missed Audit Detection', jobKey: 'missed_detection', cronExpr: '*/15 * * * *' },
  { name: 'Expired Session Cleanup', jobKey: 'session_cleanup', cronExpr: '0 * * * *' },
  { name: 'Daily Audit Digest (8:00 PM IST)', jobKey: 'daily_digest', cronExpr: '0 20 * * *' },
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
    data: { lockedUntil: new Date(now.getTime() + 60000) },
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
