const prisma = require('../lib/prisma')
const { getIstDateString, getIstMinutesOfDay, parseHmToMinutes } = require('../utils/time')
const { getEffectiveProvider, processPendingOutbox, syncAllFromWorkbook, isRealWorkbookEmail } = require('./workbookAdapter')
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

async function buildDailyDigestEmail(todayIst) {
  const [snap, audits, pendingApprovals, openEscalations, tasksCompletedToday] = await Promise.all([
    prisma.workbookSyncSnapshot.findUnique({ where: { syncDate: todayIst } }),
    prisma.auditSubmission.findMany({ where: { auditDate: todayIst }, select: { status: true } }),
    prisma.approvalRequest.count({ where: { status: 'PENDING' } }),
    prisma.escalation.count({ where: { status: 'Open' } }),
    prisma.task.count({ where: { deletedAt: null, status: 'Completed', dueDate: todayIst } }),
  ])

  const counts = snap?.counts || {}
  const spRows = snap?.salepoint?.rows || []
  const attempted = Number(counts.salepointAttempted ?? snap?.salepoint?.totals?.totalAttempted ?? 0)
  const answered = Number(counts.salepointAnswered ?? spRows.reduce((s, r) => s + Number(r.pickedCount ?? Math.max(0, Number(r.totalAttempted || 0) - Number(r.notPicked || 0))), 0))
  const notPicked = Number(snap?.salepoint?.totals?.notPicked ?? Math.max(0, attempted - answered))
  const converted = Number(counts.salepointConverted ?? snap?.salepoint?.totals?.convertedCount ?? 0)
  const answerPct = attempted > 0 ? Math.round((answered / attempted) * 100) : 0
  const convPct = answered > 0 ? Math.round((converted / answered) * 100) : 0
  const activeCallers = Number(counts.salepointActiveUsers ?? spRows.filter(r => (r.totalAttempted || 0) > 0).length)
  const eodSubmitted = Number(counts.reportsSubmitted ?? 0)

  const teamMap = new Map()
  spRows.forEach(r => {
    const att = Number(r.totalAttempted || 0)
    const ans = Number(r.pickedCount ?? Math.max(0, att - Number(r.notPicked || 0)))
    const conv = Number(r.convertedCount || 0)
    const teams = (r.user?.teams || []).length ? r.user.teams.map(t => t.name) : ['Unassigned']
    teams.forEach(tName => {
      const cur = teamMap.get(tName) || { name: tName, attempted: 0, answered: 0, converted: 0, callers: 0 }
      cur.attempted += att
      cur.answered += ans
      cur.converted += conv
      if (att > 0) cur.callers += 1
      teamMap.set(tName, cur)
    })
  })
  const teamStats = Array.from(teamMap.values()).sort((a, b) => b.attempted - a.attempted)

  const topCallers = [...spRows]
    .filter(r => (r.totalAttempted || 0) > 0)
    .sort((a, b) => (b.convertedCount || 0) - (a.convertedCount || 0) || (b.totalAttempted || 0) - (a.totalAttempted || 0))
    .slice(0, 5)

  const submittedAudits = audits.filter(a => ['SUBMITTED', 'LATE', 'APPROVED'].includes(a.status)).length
  const missedAudits = audits.filter(a => a.status === 'MISSED').length

  const escHtml = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

  const textLines = [
    `AuditFlow — Daily Audit & WorkBook Digest (${todayIst})`,
    '',
    '1. CALLS & CONVERSIONS SUMMARY',
    `- Attempted Calls: ${attempted}`,
    `- Answered Calls: ${answered} (${answerPct}% pick rate)`,
    `- Not Picked: ${notPicked}`,
    `- Converted: ${converted} (${convPct}% conversion)`,
    `- Active Callers: ${activeCallers}`,
    '',
    '2. COMPLIANCE & OPERATIONS',
    `- EOD Reports Submitted: ${eodSubmitted}`,
    `- Audit Slots Submitted: ${submittedAudits} | Missed: ${missedAudits}`,
    `- Pending Approvals: ${pendingApprovals} | Open Escalations: ${openEscalations} | Tasks Due & Completed Today: ${tasksCompletedToday}`,
    '',
    '3. TEAM BREAKDOWN',
    ...(teamStats.length ? teamStats.map(t => `- ${t.name}: ${t.attempted} attempted, ${t.answered} answered, ${t.converted} converted (${t.callers} active)`) : ['- No team data synced today']),
    '',
    '4. TOP PERFORMERS',
    ...(topCallers.length ? topCallers.map((r, i) => {
      const ans = Number(r.pickedCount ?? Math.max(0, Number(r.totalAttempted || 0) - Number(r.notPicked || 0)))
      return `${i + 1}. ${r.user?.name || 'Employee'} — ${r.totalAttempted || 0} attempted, ${ans} answered, ${r.convertedCount || 0} converted`
    }) : ['- No active callers recorded yet']),
    '',
    'Regards,',
    'Audit Team',
  ]

  const teamRowsHtml = teamStats.length
    ? teamStats.map(t => `
        <tr>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-weight:600;">${escHtml(t.name)}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;">${t.callers}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;">${t.attempted}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;">${t.answered}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;color:#16a34a;font-weight:700;">${t.converted}</td>
        </tr>`).join('')
    : '<tr><td colspan="5" style="padding:10px;color:#64748b;text-align:center;">No team data synced today</td></tr>'

  const topRowsHtml = topCallers.length
    ? topCallers.map((r, i) => {
        const ans = Number(r.pickedCount ?? Math.max(0, Number(r.totalAttempted || 0) - Number(r.notPicked || 0)))
        return `
        <tr>
          <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;">#${i + 1} ${escHtml(r.user?.name || 'Employee')}</td>
          <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;text-align:right;">${r.totalAttempted || 0}</td>
          <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;text-align:right;">${ans}</td>
          <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;text-align:right;color:#16a34a;font-weight:700;">${r.convertedCount || 0}</td>
        </tr>`
      }).join('')
    : '<tr><td colspan="4" style="padding:10px;color:#64748b;text-align:center;">No active callers recorded yet</td></tr>'

  const html = `
    <div style="font-family:Arial,sans-serif;color:#0f172a;max-width:680px;margin:0 auto;line-height:1.5;">
      <div style="background:#2563eb;color:#fff;padding:16px 20px;border-radius:10px 10px 0 0;">
        <h2 style="margin:0;font-size:18px;">AuditFlow — Daily Update Digest</h2>
        <div style="font-size:13px;opacity:0.9;margin-top:4px;">${escHtml(todayIst)} · 8:00 PM IST Summary</div>
      </div>
      <div style="border:1px solid #e2e8f0;border-top:none;padding:18px 20px;border-radius:0 0 10px 10px;">
        <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
          <tr>
            <td style="padding:10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;text-align:center;">
              <div style="font-size:11px;color:#64748b;text-transform:uppercase;">Attempted</div>
              <div style="font-size:20px;font-weight:800;">${attempted}</div>
            </td>
            <td style="width:8px;"></td>
            <td style="padding:10px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;text-align:center;">
              <div style="font-size:11px;color:#15803d;text-transform:uppercase;">Answered (${answerPct}%)</div>
              <div style="font-size:20px;font-weight:800;color:#15803d;">${answered}</div>
            </td>
            <td style="width:8px;"></td>
            <td style="padding:10px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;text-align:center;">
              <div style="font-size:11px;color:#b91c1c;text-transform:uppercase;">Not Picked</div>
              <div style="font-size:20px;font-weight:800;color:#b91c1c;">${notPicked}</div>
            </td>
            <td style="width:8px;"></td>
            <td style="padding:10px;background:#faf5ff;border:1px solid #e9d5ff;border-radius:8px;text-align:center;">
              <div style="font-size:11px;color:#7e22ce;text-transform:uppercase;">Converted</div>
              <div style="font-size:20px;font-weight:800;color:#7e22ce;">${converted}</div>
            </td>
          </tr>
        </table>

        <p style="font-size:13px;color:#334155;margin:0 0 16px;">
          <strong>Active Callers:</strong> ${activeCallers} &nbsp;|&nbsp;
          <strong>EOD Reports:</strong> ${eodSubmitted} &nbsp;|&nbsp;
          <strong>Pending Approvals:</strong> ${pendingApprovals} &nbsp;|&nbsp;
          <strong>Open Escalations:</strong> ${openEscalations}
        </p>

        <h3 style="font-size:14px;margin:16px 0 8px;">Team Breakdown</h3>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
          <thead>
            <tr style="background:#f8fafc;color:#475569;">
              <th style="padding:8px 10px;text-align:left;border-bottom:1px solid #cbd5e1;">Team</th>
              <th style="padding:8px 10px;text-align:right;border-bottom:1px solid #cbd5e1;">Active</th>
              <th style="padding:8px 10px;text-align:right;border-bottom:1px solid #cbd5e1;">Attempted</th>
              <th style="padding:8px 10px;text-align:right;border-bottom:1px solid #cbd5e1;">Answered</th>
              <th style="padding:8px 10px;text-align:right;border-bottom:1px solid #cbd5e1;">Converted</th>
            </tr>
          </thead>
          <tbody>${teamRowsHtml}</tbody>
        </table>

        <h3 style="font-size:14px;margin:16px 0 8px;">Top Performers</h3>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
          <thead>
            <tr style="background:#f8fafc;color:#475569;">
              <th style="padding:7px 10px;text-align:left;border-bottom:1px solid #cbd5e1;">Employee</th>
              <th style="padding:7px 10px;text-align:right;border-bottom:1px solid #cbd5e1;">Attempted</th>
              <th style="padding:7px 10px;text-align:right;border-bottom:1px solid #cbd5e1;">Answered</th>
              <th style="padding:7px 10px;text-align:right;border-bottom:1px solid #cbd5e1;">Converted</th>
            </tr>
          </thead>
          <tbody>${topRowsHtml}</tbody>
        </table>

        <p style="font-size:13px;color:#475569;margin:14px 0 0;">Regards,<br/><strong>Audit Team</strong></p>
      </div>
    </div>
  `.trim()

  return {
    subject: `AuditFlow — Daily Update Digest (${todayIst})`,
    text: textLines.join('\n'),
    html,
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
          prisma.workbookSyncSnapshot.findUnique({ where: { syncDate: todayIst }, select: { salepoint: true, users: true } }),
        ])

        const exemptUsers = new Set(approvedLeaves.map(l => l.userId))
        const spByEmail = new Map()
        ;(snap?.salepoint?.rows || []).forEach(r => {
          if (r.user?.email) spByEmail.set(r.user.email.trim().toLowerCase(), r)
        })
        const wbStatusByEmail = new Map()
        ;(snap?.users || []).forEach(u => {
          if (u?.email) wbStatusByEmail.set(u.email.trim().toLowerCase(), u.status)
        })

        const targets = employees.filter(emp => {
          if (exemptUsers.has(emp.id)) return false
          if (!isRealWorkbookEmail(emp.email)) return false
          const emailLower = emp.email.trim().toLowerCase()
          const wbStatus = wbStatusByEmail.get(emailLower)
          if (wbStatus && wbStatus !== 'ACTIVE') return false
          const sp = spByEmail.get(emailLower)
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
    } else if (rule.jobKey === 'daily_digest') {
      if (nowMin < 20 * 60 || nowMin > 20 * 60 + 25) continue
      await runJobWithLock(rule, `digest_${todayIst}`, async () => {
        const recipientsEnv = (process.env.DAILY_DIGEST_TO || '').split(',').map(s => s.trim()).filter(Boolean)
        let recipients = recipientsEnv
        if (recipients.length === 0) {
          const leaders = await prisma.user.findMany({
            where: { isActive: true, deletedAt: null, role: { name: { in: ['SUPER_ADMIN', 'MANAGER'] } } },
            select: { email: true },
          })
          recipients = [...new Set(leaders.map(u => u.email).filter(e => e && e.includes('@') && !e.endsWith('.local')))]
        }
        if (recipients.length === 0) return
        const digest = await buildDailyDigestEmail(todayIst)
        let sentCount = 0
        for (const to of recipients) {
          const r = await sendMail({ to, fromName: 'Audit Team', ...digest }).catch(() => null)
          if (r?.sent && r?.mode === 'smtp') sentCount++
        }
        await prisma.activityLog.create({
          data: {
            actorName: 'Automation Scheduler',
            role: 'SYSTEM',
            action: `Sent 8:00 PM Daily Audit Digest to ${sentCount}/${recipients.length} recipient(s)`,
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

module.exports = { ensureDefaultAutomationRules, runAutomationTick, startAutomationScheduler, stopAutomationScheduler, buildDailyDigestEmail }
