const express = require('express')
const { z } = require('zod')
const prisma = require('../../lib/prisma')
const { validate } = require('../../middleware/validate')
const { requireAuth, requireRole, assertManagerCanAccessUser } = require('../../middleware/auth')
const { getIstDateString, evaluateSlotWindow } = require('../../utils/time')
const { enqueueSyncEvent, recordActivity } = require('../../services/outbox')

const auditsRouter = express.Router()
const slotsRouter = express.Router()
const approvalsRouter = express.Router()

// --- AUDIT SLOTS ---
slotsRouter.get('/', requireAuth, async (req, res) => {
  const date = req.query.date || getIstDateString()
  const slots = await prisma.auditSlot.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } })
  res.json({
    date,
    slots: slots.map(s => ({ ...s, availability: evaluateSlotWindow(s, date) })),
  })
})

slotsRouter.put('/:id', requireAuth, requireRole('SUPER_ADMIN'), validate(z.object({
  label: z.string().min(2).max(40).optional(),
  startTimeIst: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  deadlineIst: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  windowMinutes: z.number().int().min(1).max(120).optional(),
})), async (req, res) => {
  const updated = await prisma.auditSlot.update({ where: { id: req.params.id }, data: req.body })
  res.json({ slot: updated })
})

// --- AUDITS ---
auditsRouter.get('/', requireAuth, async (req, res) => {
  try {
    const date = req.query.date
    const status = req.query.status
    const page = Math.max(1, Number(req.query.page) || 1)
    const pageSize = Math.min(100, Number(req.query.pageSize) || 25)

    const where = {}
    if (date) where.auditDate = date
    if (status) where.status = status

    if (req.user.role === 'EMPLOYEE') {
      where.userId = req.user.id
    } else if (req.user.role === 'MANAGER') {
      const members = await prisma.teamMember.findMany({
        where: { teamId: { in: req.user.managedTeamIds.length ? req.user.managedTeamIds : ['00000000-0000-0000-0000-000000000000'] } },
        select: { userId: true },
      })
      where.userId = { in: members.map(m => m.userId) }
    } else if (req.query.userId) {
      where.userId = req.query.userId
    }

    const [total, items] = await Promise.all([
      prisma.auditSubmission.count({ where }),
      prisma.auditSubmission.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, username: true, avatarColor: true } },
          slot: true,
          metrics: true,
          revisions: { orderBy: { createdAt: 'desc' } },
        },
        orderBy: [{ auditDate: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ])

    res.json({ items, total, page, pageSize })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

const submitSchema = z.object({
  slotId: z.string().uuid(),
  auditDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  totalCalls: z.number().int().min(1),
  answered: z.number().int().min(0),
  converted: z.number().int().min(0),
  unanswered: z.number().int().min(0),
  ignored: z.number().int().min(0),
  salesPoints: z.number().int().min(0),
}).refine(d => d.answered <= d.totalCalls, { message: 'Answered calls cannot exceed totalCalls' })
  .refine(d => d.converted <= d.answered, { message: 'Converted cannot exceed answered calls' })

auditsRouter.post('/submit', requireAuth, validate(submitSchema), async (req, res) => {
  try {
    const auditDate = req.body.auditDate || getIstDateString()
    const slot = await prisma.auditSlot.findUnique({ where: { id: req.body.slotId } })
    if (!slot) return res.status(404).json({ error: 'Audit slot not found' })

    // Duplicate prevention
    const existing = await prisma.auditSubmission.findUnique({
      where: { userId_slotId_auditDate: { userId: req.user.id, slotId: slot.id, auditDate } },
    })
    if (existing) {
      return res.status(409).json({ error: 'Audit already recorded for this slot and date. Submit a correction request instead.' })
    }

    const windowState = evaluateSlotWindow(slot, auditDate)
    const status = windowState === 'LATE' ? 'LATE' : 'SUBMITTED'

    const submission = await prisma.$transaction(async (tx) => {
      const sub = await tx.auditSubmission.create({
        data: {
          userId: req.user.id,
          slotId: slot.id,
          auditDate,
          status,
          submittedAt: new Date(),
          metrics: {
            create: {
              totalCalls: req.body.totalCalls,
              answered: req.body.answered,
              converted: req.body.converted,
              unanswered: req.body.unanswered,
              ignored: req.body.ignored,
              salesPoints: req.body.salesPoints,
            },
          },
        },
        include: { metrics: true, slot: true },
      })

      await enqueueSyncEvent(tx, 'AuditSubmission', sub.id, 'AUDIT_SUBMITTED', {
        submissionId: sub.id,
        userId: req.user.id,
        auditDate,
        slotCode: slot.code,
        status,
        metrics: sub.metrics,
      })
      await recordActivity(tx, req.user, `Submitted ${slot.label} audit (${req.body.totalCalls} calls)`)
      return sub
    })

    req.app.get('io')?.emit('audit:submitted', { userId: req.user.id, auditDate, slotId: slot.id, status })
    res.status(201).json({ submission })
  } catch (err) {
    console.error('[v1/audits/submit]', err)
    res.status(500).json({ error: err.message })
  }
})

auditsRouter.post('/miss', requireAuth, validate(z.object({
  slotId: z.string().uuid(),
  auditDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  reason: z.string().min(5).max(500),
})), async (req, res) => {
  try {
    const auditDate = req.body.auditDate || getIstDateString()
    const slot = await prisma.auditSlot.findUnique({ where: { id: req.body.slotId } })
    if (!slot) return res.status(404).json({ error: 'Audit slot not found' })

    const existing = await prisma.auditSubmission.findUnique({
      where: { userId_slotId_auditDate: { userId: req.user.id, slotId: slot.id, auditDate } },
    })
    if (existing) return res.status(409).json({ error: 'Record already exists for this slot and date' })

    const result = await prisma.$transaction(async (tx) => {
      const sub = await tx.auditSubmission.create({
        data: {
          userId: req.user.id,
          slotId: slot.id,
          auditDate,
          status: 'MISSED',
          missReason: req.body.reason.trim(),
        },
      })
      const approval = await tx.approvalRequest.create({
        data: {
          submissionId: sub.id,
          requesterId: req.user.id,
          type: 'MISSED_AUDIT',
          reason: req.body.reason.trim(),
        },
      })
      await recordActivity(tx, req.user, `Reported missed slot ${slot.label}`)
      return { sub, approval }
    })

    req.app.get('io')?.emit('audit:submitted', { userId: req.user.id, auditDate, slotId: slot.id, status: 'MISSED' })
    res.status(201).json(result)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

auditsRouter.post('/correction', requireAuth, validate(z.object({
  submissionId: z.string().uuid(),
  reason: z.string().min(5).max(500),
  proposedMetrics: z.object({
    totalCalls: z.number().int().min(1),
    answered: z.number().int().min(0),
    converted: z.number().int().min(0),
    unanswered: z.number().int().min(0),
    ignored: z.number().int().min(0),
    salesPoints: z.number().int().min(0),
  }),
})), async (req, res) => {
  try {
    const sub = await prisma.auditSubmission.findUnique({ where: { id: req.body.submissionId } })
    if (!sub || sub.userId !== req.user.id) return res.status(404).json({ error: 'Submission not found' })

    const approval = await prisma.$transaction(async (tx) => {
      await tx.auditSubmission.update({ where: { id: sub.id }, data: { status: 'UNDER_REVIEW' } })
      const reqApproval = await tx.approvalRequest.create({
        data: {
          submissionId: sub.id,
          requesterId: req.user.id,
          type: 'AUDIT_CORRECTION',
          reason: req.body.reason.trim(),
          proposedMetrics: req.body.proposedMetrics,
        },
      })
      await recordActivity(tx, req.user, `Requested audit correction for ${sub.auditDate}`)
      return reqApproval
    })

    req.app.get('io')?.emit('audit:submitted', { userId: req.user.id, auditDate: sub.auditDate, slotId: sub.slotId, status: 'UNDER_REVIEW' })
    res.status(201).json({ approval })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// --- APPROVALS (Employee sees own, Manager sees team, Super Admin sees all) ---
approvalsRouter.get('/', requireAuth, requireRole('EMPLOYEE', 'MANAGER', 'SUPER_ADMIN'), async (req, res) => {
  const where = {}
  if (req.query.status) where.status = req.query.status
  if (req.user.role === 'EMPLOYEE') {
    where.requesterId = req.user.id
  } else if (req.user.role === 'MANAGER') {
    const members = await prisma.teamMember.findMany({
      where: { teamId: { in: req.user.managedTeamIds.length ? req.user.managedTeamIds : ['00000000-0000-0000-0000-000000000000'] } },
      select: { userId: true },
    })
    where.requesterId = { in: members.map(m => m.userId) }
  }
  const approvals = await prisma.approvalRequest.findMany({
    where,
    include: {
      requester: { select: { id: true, name: true, avatarColor: true } },
      reviewer: { select: { id: true, name: true } },
      submission: { include: { slot: true, metrics: true } },
    },
    orderBy: { createdAt: 'desc' },
  })
  res.json({ approvals })
})

approvalsRouter.post('/:id/review', requireAuth, requireRole('MANAGER', 'SUPER_ADMIN'), validate(z.object({
  approved: z.boolean(),
  reviewNote: z.string().max(400).optional(),
})), async (req, res) => {
  try {
    const approval = await prisma.approvalRequest.findUnique({
      where: { id: req.params.id },
      include: { submission: { include: { metrics: true } } },
    })
    if (!approval) return res.status(404).json({ error: 'Approval request not found' })
    if (!(await assertManagerCanAccessUser(req.user, approval.requesterId))) {
      return res.status(403).json({ error: 'Forbidden: employee is not in your assigned team' })
    }
    if (approval.status !== 'PENDING') return res.status(400).json({ error: 'Request already reviewed' })

    const updated = await prisma.$transaction(async (tx) => {
      const nextStatus = req.body.approved ? 'APPROVED' : 'REJECTED'
      const rev = await tx.approvalRequest.update({
        where: { id: approval.id },
        data: { status: nextStatus, reviewerId: req.user.id, reviewNote: req.body.reviewNote || null, reviewedAt: new Date() },
      })

      if (approval.type === 'AUDIT_CORRECTION' && req.body.approved && approval.proposedMetrics) {
        // Preserve revision history before updating metrics
        await tx.auditRevision.create({
          data: {
            submissionId: approval.submissionId,
            editedById: req.user.id,
            previousMetrics: approval.submission.metrics || {},
            newMetrics: approval.proposedMetrics,
            reason: approval.reason,
          },
        })
        await tx.auditMetric.upsert({
          where: { submissionId: approval.submissionId },
          update: approval.proposedMetrics,
          create: { submissionId: approval.submissionId, ...approval.proposedMetrics },
        })
      }

      await tx.auditSubmission.update({
        where: { id: approval.submissionId },
        data: { status: nextStatus },
      })

      const notif = await tx.notification.create({
        data: {
          userId: approval.requesterId,
          title: `Request ${nextStatus}`,
          message: `Your ${approval.type.toLowerCase().replace('_', ' ')} was ${nextStatus.toLowerCase()} by ${req.user.name}.`,
          type: req.body.approved ? 'success' : 'error',
        },
      })

      await enqueueSyncEvent(tx, 'ApprovalRequest', rev.id, 'APPROVAL_REVIEWED', {
        approvalId: rev.id,
        submissionId: approval.submissionId,
        type: approval.type,
        status: nextStatus,
        reviewerId: req.user.id,
      })
      await recordActivity(tx, req.user, `${nextStatus} ${approval.type} request ${approval.id}`)
      return { rev, notif }
    })

    const io = req.app.get('io')
    io?.to(`user:${approval.requesterId}`).emit('approval:reviewed', updated.rev)
    if (updated.notif) io?.to(`user:${approval.requesterId}`).emit('notification:new', updated.notif)
    res.json({ approval: updated.rev })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = { auditsRouter, slotsRouter, approvalsRouter }
