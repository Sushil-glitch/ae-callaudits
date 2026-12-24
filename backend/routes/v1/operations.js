const express = require('express')
const { z } = require('zod')
const prisma = require('../../lib/prisma')
const { validate } = require('../../middleware/validate')
const { requireAuth, requireRole, assertManagerCanAccessUser } = require('../../middleware/auth')
const { getIstDateString } = require('../../utils/time')
const { enqueueSyncEvent, recordActivity } = require('../../services/outbox')
const { sendMail } = require('../../services/mailer')

const followupsRouter = express.Router()
const tasksRouter = express.Router()
const escalationsRouter = express.Router()
const notificationsRouter = express.Router()
const announcementsRouter = express.Router()

// --- FOLLOW-UPS ---
followupsRouter.get('/', requireAuth, async (req, res) => {
  const where = { deletedAt: null }
  if (req.user.role === 'EMPLOYEE') {
    where.userId = req.user.id
  } else if (req.user.role === 'MANAGER') {
    const members = await prisma.teamMember.findMany({
      where: { teamId: { in: req.user.managedTeamIds.length ? req.user.managedTeamIds : ['00000000-0000-0000-0000-000000000000'] } },
      select: { userId: true },
    })
    where.userId = { in: members.map(m => m.userId) }
  }
  const followups = await prisma.followup.findMany({
    where,
    include: { user: { select: { id: true, name: true, avatarColor: true } } },
    orderBy: { createdAt: 'desc' },
  })
  res.json({ followups })
})

followupsRouter.post('/', requireAuth, validate(z.object({
  contact: z.string().min(1).max(120),
  phone: z.string().max(30).refine(v => !v || (/^[+]?[\d\s()-]+$/.test(v) && v.replace(/\D/g, '').length >= 10), {
    message: 'Invalid mobile number format',
  }).optional(),
  notes: z.string().max(500).optional(),
  followupDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
})), async (req, res) => {
  const followup = await prisma.$transaction(async (tx) => {
    const f = await tx.followup.create({
      data: {
        userId: req.user.id,
        followupDate: req.body.followupDate || getIstDateString(),
        contact: req.body.contact.trim(),
        phone: req.body.phone?.trim() || '',
        notes: req.body.notes?.trim() || '',
      },
    })
    await enqueueSyncEvent(tx, 'Followup', f.id, 'FOLLOWUP_CREATED', f)
    await recordActivity(tx, req.user, `Added follow-up for ${f.contact}`)
    return f
  })
  req.app.get('io')?.emit('followup:updated', { userId: req.user.id, id: followup.id })
  res.status(201).json({ followup })
})

followupsRouter.patch('/:id', requireAuth, async (req, res) => {
  const existing = await prisma.followup.findUnique({ where: { id: req.params.id } })
  if (!existing || existing.deletedAt) return res.status(404).json({ error: 'Not found' })
  if (req.user.role === 'EMPLOYEE' && existing.userId !== req.user.id) return res.status(403).json({ error: 'Forbidden' })

  const updated = await prisma.$transaction(async (tx) => {
    const f = await tx.followup.update({ where: { id: existing.id }, data: { status: req.body.status || 'Completed' } })
    await enqueueSyncEvent(tx, 'Followup', f.id, 'FOLLOWUP_UPDATED', f)
    return f
  })
  req.app.get('io')?.emit('followup:updated', { userId: existing.userId, id: updated.id })
  res.json({ followup: updated })
})

followupsRouter.delete('/:id', requireAuth, async (req, res) => {
  const existing = await prisma.followup.findUnique({ where: { id: req.params.id } })
  if (!existing || existing.deletedAt) return res.status(404).json({ error: 'Not found' })
  if (req.user.role === 'EMPLOYEE' && existing.userId !== req.user.id) return res.status(403).json({ error: 'Forbidden' })

  await prisma.followup.update({ where: { id: existing.id }, data: { deletedAt: new Date() } })
  req.app.get('io')?.emit('followup:updated', { userId: existing.userId, deletedId: existing.id })
  res.json({ success: true })
})

// --- TASKS ---
tasksRouter.get('/', requireAuth, async (req, res) => {
  const where = { deletedAt: null }
  if (req.user.role === 'EMPLOYEE') {
    where.assigneeId = req.user.id
  } else if (req.user.role === 'MANAGER') {
    const members = await prisma.teamMember.findMany({
      where: { teamId: { in: req.user.managedTeamIds.length ? req.user.managedTeamIds : ['00000000-0000-0000-0000-000000000000'] } },
      select: { userId: true },
    })
    where.assigneeId = { in: members.map(m => m.userId) }
  }
  const tasks = await prisma.task.findMany({
    where,
    include: { assignee: { select: { id: true, name: true } }, assigner: { select: { id: true, name: true } }, updates: true },
    orderBy: { createdAt: 'desc' },
  })
  res.json({ tasks })
})

tasksRouter.post('/', requireAuth, requireRole('MANAGER', 'SUPER_ADMIN'), validate(z.object({
  assigneeId: z.string().uuid(),
  title: z.string().min(2).max(200),
  description: z.string().max(1000).optional(),
  priority: z.enum(['High', 'Medium', 'Low']).default('Medium'),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})), async (req, res) => {
  if (!(await assertManagerCanAccessUser(req.user, req.body.assigneeId))) {
    return res.status(403).json({ error: 'Forbidden: cannot assign tasks outside your team' })
  }
  const { task, taskNotif } = await prisma.$transaction(async (tx) => {
    const t = await tx.task.create({
      data: { ...req.body, assignerId: req.user.id },
    })
    const assignee = await tx.user.findUnique({ where: { id: t.assigneeId }, select: { email: true, name: true } })
    const notif = await tx.notification.create({
      data: { userId: t.assigneeId, title: 'New Task Assigned', message: `${req.user.name} assigned: ${t.title}`, type: 'info' },
    })
    await enqueueSyncEvent(tx, 'Task', t.id, 'TASK_ASSIGNED', {
      ...t,
      assigneeEmail: assignee?.email,
      assigneeName: assignee?.name,
      assignerEmail: req.user.email,
    })
    await recordActivity(tx, req.user, `Assigned task "${t.title}"`)
    return { task: t, taskNotif: notif }
  })
  const io = req.app.get('io')
  io?.to(`user:${task.assigneeId}`).emit('task:assigned', task)
  if (taskNotif) io?.to(`user:${task.assigneeId}`).emit('notification:new', taskNotif)
  prisma.user.findUnique({ where: { id: task.assigneeId }, select: { email: true, name: true } }).then(emp => {
    if (emp?.email) {
      sendMail({
        to: emp.email,
        subject: `AuditFlow — New Task Assigned: ${task.title}`,
        text: `Hello ${emp.name},\n\n${req.user.name} assigned a ${task.priority} priority task to you:\n"${task.title}"\nDue Date: ${task.dueDate}`,
      }).catch(() => {})
    }
  }).catch(() => {})
  res.status(201).json({ task })
})

tasksRouter.patch('/:id/status', requireAuth, validate(z.object({
  status: z.enum(['Pending', 'In Progress', 'Completed']),
  comment: z.string().max(400).optional(),
})), async (req, res) => {
  const task = await prisma.task.findUnique({ where: { id: req.params.id } })
  if (!task || task.deletedAt) return res.status(404).json({ error: 'Task not found' })
  if (req.user.role === 'EMPLOYEE' && task.assigneeId !== req.user.id) return res.status(403).json({ error: 'Forbidden' })
  if (req.user.role === 'MANAGER' && !(await assertManagerCanAccessUser(req.user, task.assigneeId))) {
    return res.status(403).json({ error: 'Forbidden: employee not in your team' })
  }

  const updated = await prisma.$transaction(async (tx) => {
    const t = await tx.task.update({ where: { id: task.id }, data: { status: req.body.status } })
    await tx.taskUpdate.create({
      data: { taskId: t.id, userId: req.user.id, status: req.body.status, comment: req.body.comment || null },
    })
    await enqueueSyncEvent(tx, 'Task', t.id, 'TASK_STATUS_UPDATED', t)
    await recordActivity(tx, req.user, `Updated task "${t.title}" to ${req.body.status}`)
    let mgrNotif = null
    if (req.user.role === 'EMPLOYEE' && t.assignerId && t.assignerId !== req.user.id) {
      mgrNotif = await tx.notification.create({
        data: {
          userId: t.assignerId,
          title: 'Task Status Updated',
          message: `${req.user.name} marked "${t.title}" as ${req.body.status}`,
          type: req.body.status === 'Completed' ? 'success' : 'info',
        },
      })
    }
    return { t, mgrNotif }
  })
  const io = req.app.get('io')
  io?.emit('task:updated', updated.t)
  if (updated.mgrNotif) {
    io?.to(`user:${updated.t.assignerId}`).emit('notification:new', updated.mgrNotif)
  }
  res.json({ task: updated.t })
})

tasksRouter.delete('/:id', requireAuth, requireRole('MANAGER', 'SUPER_ADMIN'), async (req, res) => {
  const task = await prisma.task.findUnique({ where: { id: req.params.id } })
  if (!task || task.deletedAt) return res.status(404).json({ error: 'Task not found' })
  if (!(await assertManagerCanAccessUser(req.user, task.assigneeId))) {
    return res.status(403).json({ error: 'Forbidden: employee not in your team' })
  }
  await prisma.$transaction(async (tx) => {
    await tx.task.update({ where: { id: task.id }, data: { deletedAt: new Date() } })
    await recordActivity(tx, req.user, `Deleted task "${task.title}"`)
  })
  req.app.get('io')?.to(`user:${task.assigneeId}`).emit('task:assigned', { deletedId: task.id })
  res.json({ success: true })
})

// --- ESCALATIONS ---
escalationsRouter.get('/', requireAuth, requireRole('MANAGER', 'SUPER_ADMIN'), async (req, res) => {
  const where = {}
  if (req.user.role === 'MANAGER') {
    const members = await prisma.teamMember.findMany({
      where: { teamId: { in: req.user.managedTeamIds.length ? req.user.managedTeamIds : ['00000000-0000-0000-0000-000000000000'] } },
      select: { userId: true },
    })
    const memberIds = members.map(m => m.userId)
    where.OR = [
      { escalatedById: req.user.id },
      ...(memberIds.length ? [{ userId: { in: memberIds } }] : []),
    ]
  }
  const escalations = await prisma.escalation.findMany({
    where,
    include: { user: { select: { id: true, name: true } }, escalatedBy: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'desc' },
  })
  res.json({ escalations })
})

escalationsRouter.post('/', requireAuth, requireRole('MANAGER', 'SUPER_ADMIN'), validate(z.object({
  userId: z.string().uuid(),
  reason: z.string().min(5).max(500),
})), async (req, res) => {
  if (!(await assertManagerCanAccessUser(req.user, req.body.userId))) {
    return res.status(403).json({ error: 'Forbidden: employee not in your team' })
  }
  const emp = await prisma.user.findUnique({ where: { id: req.body.userId } })
  if (!emp) return res.status(404).json({ error: 'Employee not found' })

  const { escalation, adminNotifications, adminEmails } = await prisma.$transaction(async (tx) => {
    const e = await tx.escalation.create({
      data: { userId: emp.id, escalatedById: req.user.id, reason: req.body.reason.trim() },
      include: { user: { select: { id: true, name: true, email: true } }, escalatedBy: { select: { id: true, name: true, email: true } } },
    })
    const admins = await tx.user.findMany({
      where: { deletedAt: null, isActive: true, role: { name: 'SUPER_ADMIN' } },
      select: { id: true, email: true },
    })
    const adminNotifs = await Promise.all(
      admins.map(a =>
        tx.notification.create({
          data: {
            userId: a.id,
            title: 'Escalation Pending Approval',
            message: `${req.user.name} escalated ${emp.name}: ${e.reason}`,
            type: 'warning',
          },
        })
      )
    )
    await enqueueSyncEvent(tx, 'Escalation', e.id, 'ESCALATION_CREATED', e)
    await recordActivity(tx, req.user, `Submitted escalation for ${emp.name} (pending Super Admin)`)
    const emails = admins
      .map(a => a.email)
      .filter(em => em && !em.toLowerCase().endsWith('@workbook.test'))
    return { escalation: e, adminNotifications: adminNotifs, adminEmails: emails }
  })
  req.app.get('io')?.emit('escalation:updated', escalation)
  adminNotifications.forEach(n => req.app.get('io')?.to(`user:${n.userId}`).emit('notification:new', n))

  if (adminEmails.length > 0) {
    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').split(',')[0].trim().replace(/\/+$/, '')
    sendMail({
      to: adminEmails.join(', '),
      fromName: req.user.name,
      replyTo: req.user.email || undefined,
      subject: `AuditFlow — Escalation Approval Needed: ${emp.name}`,
      text: `Hello Super Admin,\n\nManager ${req.user.name} (${req.user.email || ''}) has raised an escalation requiring your approval:\n\nEmployee: ${emp.name} (${emp.email || 'no email'})\nReason: ${escalation.reason}\n\nPlease review and approve in AuditFlow: ${frontendUrl}/admin/escalations`,
    }).catch(() => {})
  }

  res.status(201).json({ escalation })
})

escalationsRouter.post('/:id/resolve', requireAuth, requireRole('SUPER_ADMIN'), validate(z.object({
  resolutionNote: z.string().min(3).max(500),
  action: z.enum(['accept', 'decline']).default('accept'),
})), async (req, res) => {
  const existing = await prisma.escalation.findUnique({ where: { id: req.params.id } })
  if (!existing) return res.status(404).json({ error: 'Escalation not found' })
  if (existing.status !== 'Open') return res.status(400).json({ error: 'Escalation already reviewed' })

  const isDecline = req.body.action === 'decline'
  const nextStatus = isDecline ? 'Declined' : 'Resolved'

  const { escalation, notification } = await prisma.$transaction(async (tx) => {
    const e = await tx.escalation.update({
      where: { id: req.params.id },
      data: { status: nextStatus, resolutionNote: req.body.resolutionNote.trim(), resolvedAt: new Date() },
      include: {
        user: { select: { id: true, name: true, email: true } },
        escalatedBy: { select: { id: true, name: true, email: true } },
      },
    })
    const notif = await tx.notification.create({
      data: isDecline
        ? {
            userId: e.escalatedById,
            title: 'Escalation Declined',
            message: `Super Admin ${req.user.name} declined escalation for ${e.user?.name || 'employee'}: ${e.resolutionNote}`,
            type: 'info',
          }
        : {
            userId: e.userId,
            title: 'Performance Escalation Notice',
            message: `Escalation from ${e.escalatedBy?.name || 'Manager'} (accepted by ${req.user.name}): ${e.reason}`,
            type: 'warning',
          },
    })
    await enqueueSyncEvent(tx, 'Escalation', e.id, isDecline ? 'ESCALATION_DECLINED' : 'ESCALATION_RESOLVED', e)
    await recordActivity(
      tx,
      req.user,
      isDecline
        ? `Declined escalation for ${e.user?.name || e.userId}`
        : `Accepted escalation for ${e.user?.name || e.userId} and notified via ${e.escalatedBy?.name || 'Manager'}`
    )
    return { escalation: e, notification: notif }
  })

  req.app.get('io')?.emit('escalation:updated', escalation)
  req.app.get('io')?.to(`user:${isDecline ? escalation.escalatedById : escalation.userId}`).emit('notification:new', notification)

  if (isDecline) {
    return res.json({ escalation, mailResult: { sent: false, reason: 'Escalation declined by Super Admin' } })
  }

  let mailResult = { sent: false, reason: 'Employee has no email' }
  if (escalation.user?.email) {
    const mgrEmail = escalation.escalatedBy?.email
    const escText = [
      `Hello ${escalation.user.name},`,
      '',
      'An escalation has been raised against you and has been reviewed and marked by Thejas.',
      '',
      `Reason: ${escalation.reason}`,
      '',
      'Note: For any queries or clarification, please contact:',
      'Thejas',
      'Contact: 9964063388',
      '',
      'Please connect with your manager to address this matter promptly.',
      '',
      'Regards,',
      'Audit Team',
    ].join('\n')
    const safeReason = String(escalation.reason || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    const safeEmpName = String(escalation.user.name || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    const escHtml = `
      <div style="font-family: Arial, sans-serif; color: #1e293b; line-height: 1.6;">
        <p>Hello ${safeEmpName},</p>
        <p>An escalation has been raised against you and has been reviewed and marked by Thejas.</p>
        <p><strong>Reason:</strong> ${safeReason}</p>
        <p><strong>Note:</strong> For any queries or clarification, please contact:<br/>
        <strong>Thejas</strong><br/>
        Contact: 9964063388</p>
        <p>Please connect with your manager to address this matter promptly.</p>
        <p>Regards,<br/><strong>Audit Team</strong></p>
      </div>
    `.trim()
    mailResult = await sendMail({
      to: escalation.user.email,
      fromName: escalation.escalatedBy?.name || 'Thejas',
      replyTo: mgrEmail || undefined,
      subject: 'AuditFlow — Performance Escalation Notice',
      text: escText,
      html: escHtml,
    })
  }
  res.json({ escalation, mailResult })
})

// --- NOTIFICATIONS ---
notificationsRouter.get('/', requireAuth, async (req, res) => {
  const notifications = await prisma.notification.findMany({
    where: { userId: req.user.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
  })
  res.json({ notifications })
})

notificationsRouter.patch('/:id/read', requireAuth, async (req, res) => {
  await prisma.notification.updateMany({ where: { id: req.params.id, userId: req.user.id }, data: { readAt: new Date() } })
  res.json({ success: true })
})

notificationsRouter.post('/read-all', requireAuth, async (req, res) => {
  await prisma.notification.updateMany({ where: { userId: req.user.id, readAt: null }, data: { readAt: new Date() } })
  res.json({ success: true })
})

notificationsRouter.delete('/clear-read', requireAuth, async (req, res) => {
  const result = await prisma.notification.deleteMany({ where: { userId: req.user.id, readAt: { not: null } } })
  res.json({ success: true, deletedCount: result.count })
})

notificationsRouter.post('/trigger', requireAuth, requireRole('MANAGER', 'SUPER_ADMIN'), validate(z.object({
  userId: z.string().uuid(),
  title: z.string().min(2).max(120).optional(),
  message: z.string().min(2).max(500).optional(),
})), async (req, res) => {
  if (!(await assertManagerCanAccessUser(req.user, req.body.userId))) {
    return res.status(403).json({ error: 'Forbidden: employee not in your team' })
  }
  const emp = await prisma.user.findUnique({ where: { id: req.body.userId } })
  if (!emp || emp.deletedAt) return res.status(404).json({ error: 'Employee not found' })

  const title = (req.body.title || 'Manager Audit Reminder').trim()
  const message = (req.body.message || `${req.user.name} triggered an audit alert reminder for you. Please review your pending slots and tasks.`).trim()

  const notification = await prisma.$transaction(async (tx) => {
    const n = await tx.notification.create({
      data: { userId: emp.id, title, message, type: 'warning' },
    })
    await recordActivity(tx, req.user, `Sent alert trigger to ${emp.name}`)
    return n
  })

  req.app.get('io')?.to(`user:${emp.id}`).emit('notification:new', notification)
  if (emp.email) {
    sendMail({
      to: emp.email,
      subject: `AuditFlow — ${title}`,
      text: `Hello ${emp.name},\n\n${message}`,
    }).catch(() => {})
  }
  res.status(201).json({ notification })
})

// --- ANNOUNCEMENTS ---
announcementsRouter.get('/', requireAuth, async (req, res) => {
  const where = { deletedAt: null }
  if (req.user.role === 'EMPLOYEE') {
    where.audience = { in: ['all', 'EMPLOYEE'] }
  } else if (req.user.role === 'MANAGER') {
    where.OR = [
      { authorId: req.user.id },
      { audience: { in: ['all', 'MANAGER'] } },
    ]
  }
  const announcements = await prisma.announcement.findMany({
    where,
    include: { author: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'desc' },
  })
  res.json({ announcements })
})

announcementsRouter.post('/', requireAuth, requireRole('MANAGER', 'SUPER_ADMIN'), validate(z.object({
  title: z.string().min(2).max(150),
  body: z.string().min(2).max(2000),
  audience: z.enum(['all', 'EMPLOYEE', 'MANAGER']).default('all'),
})), async (req, res) => {
  const { announcement, recipientIds } = await prisma.$transaction(async (tx) => {
    const a = await tx.announcement.create({
      data: { ...req.body, authorId: req.user.id },
      include: { author: { select: { id: true, name: true } } },
    })

    const userWhere = {
      deletedAt: null,
      isActive: true,
      id: { not: req.user.id },
      NOT: { email: { endsWith: '@workbook.test' } },
    }
    if (req.body.audience === 'EMPLOYEE') userWhere.role = { name: 'EMPLOYEE' }
    else if (req.body.audience === 'MANAGER') userWhere.role = { name: 'MANAGER' }

    if (req.user.role === 'MANAGER') {
      const teamIds = req.user.managedTeamIds?.length ? req.user.managedTeamIds : ['00000000-0000-0000-0000-000000000000']
      userWhere.teamMemberships = { some: { teamId: { in: teamIds } } }
    }

    const targets = await tx.user.findMany({ where: userWhere, select: { id: true } })
    if (targets.length > 0) {
      await tx.notification.createMany({
        data: targets.map(t => ({
          userId: t.id,
          title: `Announcement: ${a.title}`,
          message: `${req.user.name}: ${a.body.slice(0, 240)}`,
          type: 'info',
        })),
      })
    }

    await recordActivity(tx, req.user, `Published announcement: ${a.title} (${targets.length} notified)`)
    return { announcement: a, recipientIds: targets.map(t => t.id) }
  })

  const io = req.app.get('io')
  if (io) {
    io.emit('announcement:new', announcement)
    recipientIds.forEach(uid => {
      io.to(`user:${uid}`).emit('notification:new', {
        id: `ann_${announcement.id}_${uid}`,
        userId: uid,
        title: `Announcement: ${announcement.title}`,
        message: `${req.user.name}: ${announcement.body.slice(0, 240)}`,
        type: 'info',
      })
    })
  }
  res.status(201).json({ announcement, notifiedCount: recipientIds.length })
})

announcementsRouter.delete('/:id', requireAuth, requireRole('MANAGER', 'SUPER_ADMIN'), async (req, res) => {
  const existing = await prisma.announcement.findUnique({ where: { id: req.params.id } })
  if (!existing || existing.deletedAt) return res.status(404).json({ error: 'Announcement not found' })
  if (req.user.role === 'MANAGER' && existing.authorId !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden: you can only delete announcements you published' })
  }
  await prisma.$transaction(async (tx) => {
    await tx.announcement.update({ where: { id: existing.id }, data: { deletedAt: new Date() } })
    await recordActivity(tx, req.user, `Deleted announcement: ${existing.title}`)
  })
  req.app.get('io')?.emit('announcement:new', { deletedId: existing.id })
  res.json({ success: true })
})

module.exports = { followupsRouter, tasksRouter, escalationsRouter, notificationsRouter, announcementsRouter }
