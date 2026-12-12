const express = require('express')
const crypto = require('crypto')
const { z } = require('zod')
const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3')
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner')
const prisma = require('../../lib/prisma')
const { validate } = require('../../middleware/validate')
const { requireAuth, requireRole } = require('../../middleware/auth')
const { getEffectiveProvider, getWorkbookAdapter, ensureWorkbookConnectionSynced, syncAllFromWorkbook, processPendingOutbox } = require('../../services/workbookAdapter')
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
const MAX_FILE_BYTES = 10 * 1024 * 1024 // 10 MB

function getS3Client() {
  if (!process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY || !process.env.AWS_BUCKET_NAME) {
    return null
  }
  return new S3Client({
    region: process.env.AWS_REGION || 'ap-south-1',
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
  })
}

// --- PRIVATE S3 FILE MANAGEMENT ---
filesRouter.post('/presign-upload', requireAuth, validate(z.object({
  fileName: z.string().min(1).max(200),
  mimeType: z.string().refine(m => ALLOWED_MIME.has(m), { message: 'Unsupported file type' }),
  sizeBytes: z.number().int().min(1).max(MAX_FILE_BYTES),
  submissionId: z.string().uuid().optional(),
  taskId: z.string().uuid().optional(),
})), async (req, res) => {
  try {
    const safeName = req.body.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')
    const objectKey = `private/${req.user.id}/${crypto.randomUUID()}-${safeName}`

    const attachment = await prisma.attachment.create({
      data: {
        uploaderId: req.user.id,
        submissionId: req.body.submissionId || null,
        taskId: req.body.taskId || null,
        objectKey,
        fileName: safeName,
        mimeType: req.body.mimeType,
        sizeBytes: req.body.sizeBytes,
      },
    })

    const s3 = getS3Client()
    let uploadUrl = null
    if (s3) {
      uploadUrl = await getSignedUrl(
        s3,
        new PutObjectCommand({ Bucket: process.env.AWS_BUCKET_NAME, Key: objectKey, ContentType: req.body.mimeType }),
        { expiresIn: 300 }
      )
    }

    res.status(201).json({
      attachment,
      uploadUrl,
      storageMode: s3 ? 's3' : 'metadata_only_s3_unconfigured',
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

filesRouter.get('/', requireAuth, async (req, res) => {
  const where = { deletedAt: null }
  if (req.user.role === 'EMPLOYEE') where.uploaderId = req.user.id
  const files = await prisma.attachment.findMany({ where, orderBy: { createdAt: 'desc' }, take: 50 })
  res.json({ files })
})

filesRouter.get('/:id/download-url', requireAuth, async (req, res) => {
  const file = await prisma.attachment.findUnique({ where: { id: req.params.id } })
  if (!file || file.deletedAt) return res.status(404).json({ error: 'File not found' })
  if (req.user.role === 'EMPLOYEE' && file.uploaderId !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden' })
  }
  const s3 = getS3Client()
  if (!s3) return res.json({ downloadUrl: null, note: 'S3 storage credentials not configured' })
  const downloadUrl = await getSignedUrl(
    s3,
    new GetObjectCommand({ Bucket: process.env.AWS_BUCKET_NAME, Key: file.objectKey }),
    { expiresIn: 120 }
  )
  res.json({ downloadUrl })
})

filesRouter.delete('/:id', requireAuth, async (req, res) => {
  const file = await prisma.attachment.findUnique({ where: { id: req.params.id } })
  if (!file || file.deletedAt) return res.status(404).json({ error: 'File not found' })
  if (req.user.role !== 'SUPER_ADMIN' && file.uploaderId !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden' })
  }
  const s3 = getS3Client()
  if (s3) {
    await s3.send(new DeleteObjectCommand({ Bucket: process.env.AWS_BUCKET_NAME, Key: file.objectKey }))
  }
  await prisma.attachment.update({ where: { id: file.id }, data: { deletedAt: new Date() } })
  res.json({ success: true })
})

// --- WORKBOOK INTEGRATION ---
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

workbookRouter.get('/synced', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const date = (req.query.date || getIstDateString()).slice(0, 10)
    let snapshot = await prisma.workbookSyncSnapshot.findUnique({ where: { syncDate: date } })
    if (!snapshot && getEffectiveProvider() === 'external') {
      const result = await syncAllFromWorkbook(date, req.user.name, req.app.get('io'))
      snapshot = result.snapshot
    }
    res.json({ date, snapshot: snapshot || null })
  } catch (err) {
    res.status(502).json({ error: err.message })
  }
})

workbookRouter.post('/sync', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const date = (req.body?.date || req.query.date || getIstDateString()).slice(0, 10)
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
    res.status(502).json({ error: err.message })
  }
})

workbookRouter.get('/health', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (_req, res) => {
  try {
    const adapter = getWorkbookAdapter()
    const health = await adapter.checkHealth()
    res.json(health)
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message })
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
