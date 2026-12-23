const express = require('express')
const crypto = require('crypto')
const { z } = require('zod')
const prisma = require('../../lib/prisma')
const { validate } = require('../../middleware/validate')
const { requireAuth, requireRole } = require('../../middleware/auth')
const { isRealWorkbookEmail, getEffectiveProvider, getWorkbookAdapter, ensureWorkbookConnectionSynced, syncAllFromWorkbook, processPendingOutbox } = require('../../services/workbookAdapter')
const { getIstDateString } = require('../../utils/time')
const { runAutomationTick } = require('../../services/automationEngine')

const filesRouter = express.Router()
const workbookRouter = express.Router()
const automationRouter = express.Router()

const ALLOWED_MIME = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
])
const MAX_FILE_BYTES = 5 * 1024 * 1024 // 5 MB stored in Neon Postgres

// --- NEON POSTGRES FILE STORAGE ---
filesRouter.post('/upload', requireAuth, validate(z.object({
  fileName: z.string().min(1).max(200),
  mimeType: z.string().refine(m => ALLOWED_MIME.has(m), { message: 'Unsupported file type' }),
  contentBase64: z.string().min(1),
  submissionId: z.string().uuid().optional(),
  taskId: z.string().uuid().optional(),
})), async (req, res) => {
  try {
    const raw = req.body.contentBase64.replace(/^data:[^;]+;base64,/, '')
    const buffer = Buffer.from(raw, 'base64')
    if (!buffer.length || buffer.length > MAX_FILE_BYTES) {
      return res.status(400).json({ error: 'File must be between 1 byte and 5 MB' })
    }
    const safeName = req.body.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')
    const objectKey = `neon/${req.user.id}/${crypto.randomUUID()}-${safeName}`

    const attachment = await prisma.attachment.create({
      data: {
        uploaderId: req.user.id,
        submissionId: req.body.submissionId || null,
        taskId: req.body.taskId || null,
        objectKey,
        fileName: safeName,
        mimeType: req.body.mimeType,
        sizeBytes: buffer.length,
        fileData: buffer,
      },
      select: {
        id: true, uploaderId: true, submissionId: true, taskId: true,
        objectKey: true, fileName: true, mimeType: true, sizeBytes: true, createdAt: true,
      },
    })

    res.status(201).json({ attachment, storageMode: 'neon_postgres' })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

filesRouter.get('/', requireAuth, async (req, res) => {
  const where = { deletedAt: null }
  if (req.user.role === 'EMPLOYEE') where.uploaderId = req.user.id
  const files = await prisma.attachment.findMany({
    where,
    select: {
      id: true, uploaderId: true, submissionId: true, taskId: true,
      objectKey: true, fileName: true, mimeType: true, sizeBytes: true, createdAt: true,
      uploader: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  })
  res.json({ files })
})

filesRouter.get('/:id/download', requireAuth, async (req, res) => {
  const file = await prisma.attachment.findUnique({ where: { id: req.params.id } })
  if (!file || file.deletedAt || !file.fileData) return res.status(404).json({ error: 'File not found' })
  if (req.user.role === 'EMPLOYEE' && file.uploaderId !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden' })
  }
  res.setHeader('Content-Type', file.mimeType)
  res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`)
  res.send(Buffer.from(file.fileData))
})

filesRouter.delete('/:id', requireAuth, async (req, res) => {
  const file = await prisma.attachment.findUnique({ where: { id: req.params.id } })
  if (!file || file.deletedAt) return res.status(404).json({ error: 'File not found' })
  if (req.user.role !== 'SUPER_ADMIN' && file.uploaderId !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden' })
  }
  await prisma.attachment.update({ where: { id: file.id }, data: { deletedAt: new Date(), fileData: null } })
  res.json({ success: true })
})

// --- WORKBOOK INTEGRATION ---
workbookRouter.get('/my', requireAuth, async (req, res) => {
  try {
    const date = (req.query.date || getIstDateString()).slice(0, 10)
    const emailLower = (req.user.email || '').trim().toLowerCase()
    const nameLower = (req.user.name || '').trim().toLowerCase()
    const matchesUser = (u) => {
      if (!u) return false
      const ue = (u.email || '').trim().toLowerCase()
      const un = (u.name || '').trim().toLowerCase()
      return (emailLower && ue && ue === emailLower) || (nameLower && un && un === nameLower)
    }

    const snapshots = await prisma.workbookSyncSnapshot.findMany({
      orderBy: { syncDate: 'desc' },
      take: 14,
    })
    const todaySnap = snapshots.find(s => s.syncDate === date) || snapshots[0] || null

    const spRows = Array.isArray(todaySnap?.salepoint?.rows) ? todaySnap.salepoint.rows : []
    const mySalepoint = spRows.find(r => matchesUser(r.user)) || null

    const repRows = Array.isArray(todaySnap?.reports?.rows) ? todaySnap.reports.rows : []
    const myReport = repRows.find(r => matchesUser(r.user)) || null

    const allTasks = Array.isArray(todaySnap?.tasks) ? todaySnap.tasks : []
    const myTasks = allTasks.filter(t => matchesUser(t.assignee || t.assignedTo || t.user || { email: t.assigneeEmail, name: t.assigneeName }))

    const history = snapshots
      .map(snap => {
        const rows = Array.isArray(snap.salepoint?.rows) ? snap.salepoint.rows : []
        const r = rows.find(row => matchesUser(row.user))
        if (!r) return null
        const calls = Number(r.totalAttempted || r.cumulative?.totalSinceMorning || 0)
        const unanswered = Number(r.notPicked || 0)
        const answered = Number(r.pickedCount ?? Math.max(0, calls - unanswered))
        const converted = Number(r.convertedCount || 0)
        return { date: snap.syncDate, calls, answered, converted, unanswered }
      })
      .filter(Boolean)
      .sort((a, b) => a.date.localeCompare(b.date))

    res.json({
      date,
      syncedAt: todaySnap?.syncedAt || null,
      checkpoints: todaySnap?.salepoint?.checkpoints || [],
      salepoint: mySalepoint,
      report: myReport,
      tasks: myTasks,
      history,
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

workbookRouter.get('/', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (req, res) => {
  const date = req.query.date || getIstDateString()
  const [connection, mappings, outbox, logs, snapshot] = await Promise.all([
    ensureWorkbookConnectionSynced(),
    prisma.workbookFieldMapping.findMany(),
    prisma.syncOutbox.findMany({ orderBy: { createdAt: 'desc' }, take: 25 }),
    prisma.syncLog.findMany({ orderBy: { createdAt: 'desc' }, take: 25 }),
    prisma.workbookSyncSnapshot.findUnique({ where: { syncDate: date } }),
  ])
  res.json({ connection, mappings, outbox, logs, snapshot })
})

workbookRouter.get('/range', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const today = getIstDateString()
    const from = String(req.query.from || today).slice(0, 10)
    const to = String(req.query.to || today).slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) {
      return res.status(400).json({ error: 'Invalid date range (from/to)' })
    }

    const snapshots = await prisma.workbookSyncSnapshot.findMany({
      where: { syncDate: { gte: from, lte: to } },
      orderBy: { syncDate: 'asc' },
    })
    const snapByDate = new Map(snapshots.map(s => [s.syncDate, s]))
    const callersOnly = req.query.callersOnly !== 'false'

    // Build calling roster from all snapshots in range (keeps callers visible even on 0-call days; hides Tech/non-callers)
    const callerKeys = new Set()
    snapshots.forEach(snap => {
      const spRows = Array.isArray(snap.salepoint?.rows) ? snap.salepoint.rows : []
      spRows.forEach(r => {
        const em = (r.user?.email || '').trim().toLowerCase()
        if (!isRealWorkbookEmail(em) || em === 'admin@workbook.local') return
        if (Number(r.totalAttempted ?? r.cumulative?.totalSinceMorning ?? 0) > 0) {
          callerKeys.add(em)
        }
      })
    })

    const allDates = []
    const curDt = new Date(`${from}T00:00:00Z`)
    const endDt = new Date(`${to}T00:00:00Z`)
    while (curDt <= endDt && allDates.length < 62) {
      allDates.push(curDt.toISOString().slice(0, 10))
      curDt.setUTCDate(curDt.getUTCDate() + 1)
    }

    const rows = []
    allDates.forEach(dateStr => {
      const snap = snapByDate.get(dateStr)
      if (!snap) {
        rows.push({
          date: dateStr,
          name: 'Not Available',
          email: '—',
          team: '—',
          attempted: 0,
          answered: 0,
          notPicked: 0,
          answerRate: 0,
          positive: 0,
          converted: 0,
          reportStatus: 'Not Available',
          cellsEdited: 0,
          sheetsWorked: 0,
          filesUploaded: 0,
          recordingsCount: 0,
          recordings: '',
          screenshotsCount: 0,
          screenshots: '',
          proofLinks: '',
          dataAdded: 'Not Available',
        })
        return
      }

      const spRows = Array.isArray(snap.salepoint?.rows) ? snap.salepoint.rows : []
      const repRows = Array.isArray(snap.reports?.rows) ? snap.reports.rows : []
      const eodRows = Array.isArray(snap.eod) ? snap.eod : []

      const byKey = new Map()
      const keyFor = (u) => (u?.email || u?.id || u?.name || '').trim().toLowerCase()

      spRows.forEach(r => {
        if (!isRealWorkbookEmail(r.user?.email) || r.user?.email === 'admin@workbook.local') return
        const k = keyFor(r.user)
        if (!k) return
        const att = Number(r.totalAttempted ?? r.cumulative?.totalSinceMorning ?? 0)
        const unans = Number(r.notPicked ?? 0)
        const ans = Number(r.pickedCount ?? Math.max(0, att - unans))
        byKey.set(k, {
          date: snap.syncDate,
          name: r.user?.name || '',
          email: r.user?.email || '',
          team: (r.user?.teams || []).map(t => t.name).join(' | '),
          attempted: att,
          answered: ans,
          notPicked: unans,
          answerRate: r.answerRate ?? (att > 0 ? Math.round((ans / att) * 100) : 0),
          positive: Number(r.positiveCount ?? 0),
          converted: Number(r.convertedCount ?? 0),
          reportStatus: 'NOT_SUBMITTED',
          cellsEdited: 0,
          sheetsWorked: 0,
          filesUploaded: 0,
          recordingsCount: 0,
          recordings: '',
          screenshotsCount: 0,
          screenshots: '',
          proofLinks: '',
        })
      })

      repRows.forEach(r => {
        if (!isRealWorkbookEmail(r.user?.email) || r.user?.email === 'admin@workbook.local') return
        const k = keyFor(r.user)
        if (!k) return
        const cur = byKey.get(k) || {
          date: snap.syncDate,
          name: r.user?.name || '',
          email: r.user?.email || '',
          team: (r.user?.teams || []).map(t => t.name).join(' | '),
          attempted: 0, answered: 0, notPicked: 0, answerRate: 0, positive: 0, converted: 0,
          reportStatus: 'NOT_SUBMITTED', cellsEdited: 0, sheetsWorked: 0, filesUploaded: 0,
          recordingsCount: 0, recordings: '', screenshotsCount: 0, screenshots: '', proofLinks: '',
        }
        cur.reportStatus = r.status || cur.reportStatus
        cur.filesUploaded = Math.max(cur.filesUploaded, Number(r.attachmentStats?.filesCount ?? 0))
        byKey.set(k, cur)
      })

      eodRows.forEach(e => {
        if (!isRealWorkbookEmail(e.email) || e.email === 'admin@workbook.local') return
        const k = (e.email || e.userId || e.name || '').trim().toLowerCase()
        if (!k) return
        const cur = byKey.get(k) || {
          date: snap.syncDate,
          name: e.name || '',
          email: e.email || '',
          team: '',
          attempted: 0, answered: 0, notPicked: 0, answerRate: 0, positive: 0, converted: 0,
          reportStatus: e.eodStatus || 'NOT_SUBMITTED', cellsEdited: 0, sheetsWorked: 0, filesUploaded: 0,
          recordingsCount: 0, recordings: '', screenshotsCount: 0, screenshots: '', proofLinks: '',
        }
        cur.cellsEdited = Number(e.cellsEdited ?? cur.cellsEdited ?? 0)
        cur.sheetsWorked = Number(e.sheetsWorked ?? cur.sheetsWorked ?? 0)
        cur.filesUploaded = Math.max(cur.filesUploaded, Number(e.filesUploaded ?? 0))
        const recs = Array.isArray(e.recordings) ? e.recordings : []
        const shots = Array.isArray(e.screenshots) ? e.screenshots : []
        const links = Array.isArray(e.links) ? e.links : []
        cur.recordingsCount = recs.length
        cur.recordings = recs.map(x => x.downloadUrl ? `${x.name} (${x.downloadUrl})` : x.name).filter(Boolean).join(' | ')
        cur.screenshotsCount = shots.length
        cur.screenshots = shots.map(x => x.downloadUrl ? `${x.name} (${x.downloadUrl})` : x.name).filter(Boolean).join(' | ')
        cur.proofLinks = links.map(l => typeof l === 'string' ? l : (l?.url || '')).filter(Boolean).join(' | ')
        if (e.eodStatus && cur.reportStatus === 'NOT_SUBMITTED') cur.reportStatus = e.eodStatus
        byKey.set(k, cur)
      })

      if (byKey.size === 0) {
        rows.push({
          date: dateStr,
          name: 'Not Available',
          email: '—',
          team: '—',
          attempted: 0, answered: 0, notPicked: 0, answerRate: 0, positive: 0, converted: 0,
          reportStatus: 'Not Available', cellsEdited: 0, sheetsWorked: 0, filesUploaded: 0,
          recordingsCount: 0, recordings: '', screenshotsCount: 0, screenshots: '', proofLinks: '', dataAdded: 'Not Available',
        })
        return
      }

      let dayRows = Array.from(byKey.values()).map(row => {
        const dataAdded = row.attempted > 0 || row.cellsEdited > 0 || row.sheetsWorked > 0 || (row.reportStatus && row.reportStatus !== 'NOT_SUBMITTED')
        return { ...row, dataAdded: dataAdded ? 'Yes' : 'No' }
      })
      if (callersOnly && callerKeys.size > 0) {
        dayRows = dayRows.filter(row => {
          const em = (row.email || '').trim().toLowerCase()
          return row.attempted > 0 || callerKeys.has(em)
        })
      }
      dayRows.sort((a, b) => {
        const rank = (x) => (x.attempted > 0 ? 0 : x.dataAdded === 'Yes' ? 1 : 2)
        return rank(a) - rank(b) || b.attempted - a.attempted || b.answered - a.answered || (a.name || '').localeCompare(b.name || '')
      })
      rows.push(...dayRows)
    })

    res.json({ from, to, daysCount: snapshots.length, totalDates: allDates.length, dates: snapshots.map(s => s.syncDate), rows })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

workbookRouter.get('/attachment/:assetId', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const baseUrl = (process.env.WORKBOOK_API_URL || '').replace(/\/+$/, '')
    const apiKey = (process.env.WORKBOOK_API_TOKEN || process.env.WORKBOOK_API_KEY || '').trim()
    if (!baseUrl || !apiKey) return res.status(400).json({ error: 'WorkBook API not configured' })
    const upstream = await fetch(`${baseUrl}/attachments/${encodeURIComponent(req.params.assetId)}`, {
      headers: { 'x-api-key': apiKey },
    })
    if (!upstream.ok) {
      const text = await upstream.text().catch(() => '')
      return res.status(upstream.status).send(text || 'Attachment unavailable')
    }
    const ct = upstream.headers.get('content-type')
    if (ct) res.setHeader('Content-Type', ct)
    const buf = Buffer.from(await upstream.arrayBuffer())
    res.send(buf)
  } catch (err) {
    res.status(502).json({ error: err.message })
  }
})

workbookRouter.get('/synced', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const date = (req.query.date || getIstDateString()).slice(0, 10)
    let snapshot = await prisma.workbookSyncSnapshot.findUnique({ where: { syncDate: date } })
    if (!snapshot && getEffectiveProvider() === 'external') {
      try {
        const result = await syncAllFromWorkbook(date, req.user.name, req.app.get('io'))
        snapshot = result.snapshot
      } catch (syncErr) {
        const latest = await prisma.workbookSyncSnapshot.findFirst({ orderBy: { syncDate: 'desc' } })
        return res.json({ date, snapshot: latest || null, stale: true, warning: syncErr.message })
      }
    }
    res.json({ date, snapshot: snapshot || null })
  } catch (err) {
    res.status(502).json({ error: err.message })
  }
})

workbookRouter.post('/sync', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (req, res) => {
  const date = (req.body?.date || req.query.date || getIstDateString()).slice(0, 10)
  try {
    const [inbound, outbound] = await Promise.all([
      syncAllFromWorkbook(date, req.user.name, req.app.get('io')),
      processPendingOutbox(req.app.get('io')),
    ])
    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        actorName: req.user.name,
        role: req.user.role,
        action: `Synced WorkBook data for ${date} (${inbound.snapshot?.counts?.usersCount || 0} users, ${inbound.snapshot?.counts?.teamsCount || 0} teams, ${inbound.snapshot?.counts?.tasksCount || 0} tasks)`,
      },
    }).catch(() => {})
    res.json({
      success: true,
      date,
      snapshot: inbound.snapshot,
      orgSync: inbound.orgSync,
      outboxProcessed: outbound.processed || 0,
    })
  } catch (err) {
    const latest = await prisma.workbookSyncSnapshot.findFirst({ orderBy: { syncDate: 'desc' } }).catch(() => null)
    res.json({
      success: false,
      cached: true,
      warning: err.message,
      date,
      snapshot: latest || null,
    })
  }
})

workbookRouter.get('/health', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (_req, res) => {
  try {
    const adapter = getWorkbookAdapter()
    const health = await adapter.checkHealth()
    res.json(health)
  } catch (err) {
    res.json({ ok: false, provider: getEffectiveProvider(), error: err.message })
  }
})

workbookRouter.get('/remote', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const adapter = getWorkbookAdapter()
    if (!adapter.fetchUsers) {
      return res.json({ provider: 'mock', usersCount: 0, teamsCount: 0, workbooksCount: 0, salepoint: null })
    }
    const date = req.query.date || getIstDateString()
    const { snapshot } = await syncAllFromWorkbook(date, req.user.name, req.app.get('io'))
    res.json({
      provider: 'external',
      date,
      usersCount: snapshot.counts?.usersCount ?? 0,
      teamsCount: snapshot.counts?.teamsCount ?? 0,
      workbooksCount: snapshot.counts?.workbooksCount ?? 0,
      reportsCount: snapshot.counts?.reportsSubmitted ?? 0,
      tasksCount: snapshot.counts?.tasksCount ?? 0,
      salepoint: snapshot.salepoint || null,
    })
  } catch (err) {
    res.status(502).json({ error: err.message })
  }
})

workbookRouter.post('/resync', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const date = (req.body?.date || getIstDateString()).slice(0, 10)
    await prisma.syncOutbox.updateMany({
      where: { status: 'FAILED' },
      data: { status: 'PENDING', nextAttemptAt: new Date() },
    })
    const [outbound, inbound] = await Promise.all([
      processPendingOutbox(req.app.get('io')),
      syncAllFromWorkbook(date, req.user.name, req.app.get('io')),
    ])
    res.json({
      success: true,
      processed: outbound.processed || 0,
      snapshot: inbound.snapshot,
      orgSync: inbound.orgSync,
    })
  } catch (err) {
    res.status(502).json({ error: err.message })
  }
})

workbookRouter.post('/mappings', requireAuth, requireRole('SUPER_ADMIN'), validate(z.object({
  entityType: z.string().min(2),
  sourceField: z.string().min(1),
  targetField: z.string().min(1),
})), async (req, res) => {
  const conn = await prisma.workbookConnection.findFirst()
  if (!conn) return res.status(404).json({ error: 'Workbook connection not initialized' })
  const mapping = await prisma.workbookFieldMapping.upsert({
    where: {
      connectionId_entityType_sourceField: {
        connectionId: conn.id,
        entityType: req.body.entityType,
        sourceField: req.body.sourceField,
      },
    },
    update: { targetField: req.body.targetField },
    create: { connectionId: conn.id, ...req.body },
  })
  res.status(201).json({ mapping })
})

// --- AUTOMATION ENGINE ---
automationRouter.get('/', requireAuth, requireRole('SUPER_ADMIN'), async (_req, res) => {
  const [rules, executions] = await Promise.all([
    prisma.automationRule.findMany({ orderBy: { createdAt: 'asc' } }),
    prisma.jobExecution.findMany({ orderBy: { startedAt: 'desc' }, take: 30, include: { rule: { select: { name: true } } } }),
  ])
  res.json({ rules, executions })
})

automationRouter.patch('/:id/toggle', requireAuth, requireRole('SUPER_ADMIN'), async (req, res) => {
  const rule = await prisma.automationRule.findUnique({ where: { id: req.params.id } })
  if (!rule) return res.status(404).json({ error: 'Rule not found' })
  const updated = await prisma.automationRule.update({ where: { id: rule.id }, data: { isEnabled: !rule.isEnabled } })
  res.json({ rule: updated })
})

automationRouter.post('/run-now', requireAuth, requireRole('SUPER_ADMIN'), async (req, res) => {
  await runAutomationTick(req.app.get('io'))
  res.json({ success: true })
})

module.exports = { filesRouter, workbookRouter, automationRouter }
