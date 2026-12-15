const express = require('express')
const bcrypt = require('bcryptjs')
const crypto = require('crypto')
const { z } = require('zod')
const prisma = require('../../lib/prisma')
const { validate } = require('../../middleware/validate')
const { requireAuth, requireRole } = require('../../middleware/auth')
const { recordActivity } = require('../../services/outbox')
const { sendMail } = require('../../services/mailer')

const usersRouter = express.Router()
const teamsRouter = express.Router()
const departmentsRouter = express.Router()
const settingsRouter = express.Router()
const logsRouter = express.Router()
const holidaysRouter = express.Router()
const leavesRouter = express.Router()

// --- USERS ---
usersRouter.get('/', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const where = { deletedAt: null }
    if (req.user.role === 'MANAGER') {
      where.teamMemberships = { some: { teamId: { in: req.user.managedTeamIds } } }
    }
    const users = await prisma.user.findMany({
      where,
      select: {
        id: true, username: true, name: true, email: true, avatarColor: true, title: true, isActive: true, createdAt: true,
        role: { select: { name: true } },
        teamMemberships: { select: { team: { select: { id: true, name: true } } } },
      },
      orderBy: { createdAt: 'asc' },
    })
    res.json({
      users: users.map(u => ({
        ...u,
        role: u.role.name,
        teams: u.teamMemberships.map(m => m.team),
      })),
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

const createUserSchema = z.object({
  name: z.string().min(2).max(100),
  username: z.string().min(2).max(50),
  email: z.string().email(),
  password: z.string().min(8).max(128).optional(),
  role: z.enum(['EMPLOYEE', 'MANAGER', 'SUPER_ADMIN']).default('EMPLOYEE'),
  teamId: z.string().uuid().optional(),
  title: z.string().max(100).optional(),
})

usersRouter.post('/', requireAuth, requireRole('SUPER_ADMIN'), validate(createUserSchema), async (req, res) => {
  try {
    const role = await prisma.role.findUnique({ where: { name: req.body.role } })
    const rawPass = req.body.password || crypto.randomBytes(12).toString('base64url')
    const passwordHash = await bcrypt.hash(rawPass, 12)

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          username: req.body.username.trim().toLowerCase(),
          name: req.body.name.trim(),
          email: req.body.email.trim().toLowerCase(),
          passwordHash,
          roleId: role.id,
          title: req.body.title || 'Call Auditor',
          avatarColor: req.body.role === 'SUPER_ADMIN' ? '#0891B2' : req.body.role === 'MANAGER' ? '#7C3AED' : '#2563EB',
        },
      })
      if (req.body.teamId) {
        await tx.teamMember.create({ data: { teamId: req.body.teamId, userId: created.id } })
      }
      await recordActivity(tx, req.user, `Created user ${created.name} (${req.body.role})`)
      return created
    })

    res.status(201).json({ id: user.id, username: user.username, name: user.name, email: user.email, role: req.body.role })
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

usersRouter.patch('/:id', requireAuth, requireRole('SUPER_ADMIN'), async (req, res) => {
  try {
    const { isActive, role, teamId, teamIds, title } = req.body
    const data = {}
    if (typeof isActive === 'boolean') data.isActive = isActive
    if (title) data.title = title
    if (role) {
      const r = await prisma.role.findUnique({ where: { name: role } })
      if (r) data.roleId = r.id
    }
    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.user.update({ where: { id: req.params.id }, data, include: { role: true } })
      if (Array.isArray(teamIds)) {
        await tx.teamMember.deleteMany({ where: { userId: u.id } })
        if (teamIds.length) {
          await tx.teamMember.createMany({ data: teamIds.map(tid => ({ teamId: tid, userId: u.id })), skipDuplicates: true })
        }
      } else if (teamId) {
        await tx.teamMember.createMany({ data: [{ teamId, userId: u.id }], skipDuplicates: true })
      }
      if (isActive === false) {
        await tx.userSession.updateMany({ where: { userId: u.id }, data: { revokedAt: new Date() } })
      }
      await recordActivity(tx, req.user, `Updated user ${u.name}`)
      return u
    })
    res.json({ id: updated.id, isActive: updated.isActive, role: updated.role.name })
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

usersRouter.post('/invitations', requireAuth, requireRole('SUPER_ADMIN'), validate(z.object({
  email: z.string().email(),
  role: z.enum(['EMPLOYEE', 'MANAGER']).default('EMPLOYEE'),
  teamId: z.string().uuid().optional(),
})), async (req, res) => {
  try {
    const code = `INV-${req.body.role.slice(0, 3)}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
    const invite = await prisma.invitation.create({
      data: {
        code,
        email: req.body.email.trim().toLowerCase(),
        roleName: req.body.role,
        teamId: req.body.teamId || null,
        invitedBy: req.user.id,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    })
    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, '')
    sendMail({
      to: invite.email,
      subject: 'You are invited to AuditFlow',
      text: `Hello,\n\nYou have been invited to join AuditFlow as ${invite.roleName}.\nInvitation Code: ${invite.code}\nRegister here: ${frontendUrl}/register`,
    }).catch(() => {})
    res.status(201).json({ invitation: invite })
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

usersRouter.get('/invitations', requireAuth, requireRole('SUPER_ADMIN'), async (_req, res) => {
  const invitations = await prisma.invitation.findMany({ orderBy: { createdAt: 'desc' } })
  res.json({ invitations })
})

// --- TEAMS ---
teamsRouter.get('/', requireAuth, async (req, res) => {
  const where = { deletedAt: null }
  if (req.user.role === 'MANAGER') where.id = { in: req.user.managedTeamIds }
  if (req.user.role === 'EMPLOYEE') where.id = { in: req.user.teamIds }
  const teams = await prisma.team.findMany({
    where,
    include: { manager: { select: { id: true, name: true } }, members: { select: { userId: true } } },
    orderBy: { createdAt: 'asc' },
  })
  res.json({ teams })
})

teamsRouter.post('/', requireAuth, requireRole('SUPER_ADMIN'), validate(z.object({
  name: z.string().min(2).max(100),
  departmentId: z.string().uuid().optional(),
  managerId: z.string().uuid().optional(),
  targetCalls: z.number().int().min(1).default(160),
  targetConversion: z.number().int().min(1).max(100).default(25),
})), async (req, res) => {
  const team = await prisma.$transaction(async (tx) => {
    const t = await tx.team.create({ data: req.body })
    await recordActivity(tx, req.user, `Created team ${t.name}`)
    return t
  })
  res.status(201).json({ team })
})

// --- DEPARTMENTS ---
departmentsRouter.get('/', requireAuth, async (_req, res) => {
  const departments = await prisma.department.findMany({ where: { deletedAt: null }, orderBy: { name: 'asc' } })
  res.json({ departments })
})

departmentsRouter.post('/', requireAuth, requireRole('SUPER_ADMIN'), validate(z.object({
  name: z.string().min(2).max(100),
  code: z.string().min(2).max(20),
})), async (req, res) => {
  const department = await prisma.department.create({ data: req.body })
  res.status(201).json({ department })
})

// --- SETTINGS & SLOTS ---
settingsRouter.get('/', requireAuth, async (req, res) => {
  const [settings, slots, kpi] = await Promise.all([
    prisma.organizationSettings.findUnique({ where: { id: 1 } }),
    prisma.auditSlot.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
    prisma.kpiConfiguration.findFirst({ where: { isActive: true } }),
  ])
  const extra = req.user.role === 'SUPER_ADMIN'
    ? { smtp: { configured: Boolean(process.env.SMTP_USER && process.env.SMTP_PASS), user: process.env.SMTP_USER || null } }
    : {}
  res.json({ settings, slots, kpi, ...extra })
})

settingsRouter.put('/', requireAuth, requireRole('SUPER_ADMIN'), async (req, res) => {
  try {
    const { companyName, digestTimeIst, graceMinutes, autoEscalateCnt, dailyCallTarget, minPickRate, minConversionRate, weights } = req.body
    await prisma.$transaction(async (tx) => {
      await tx.organizationSettings.update({
        where: { id: 1 },
        data: {
          ...(companyName ? { companyName } : {}),
          ...(digestTimeIst ? { digestTimeIst } : {}),
          ...(graceMinutes !== undefined ? { graceMinutes: Number(graceMinutes) } : {}),
          ...(autoEscalateCnt !== undefined ? { autoEscalateCnt: Number(autoEscalateCnt) } : {}),
        },
      })
      const kpi = await tx.kpiConfiguration.findFirst({ where: { isActive: true } })
      if (kpi) {
        await tx.kpiConfiguration.update({
          where: { id: kpi.id },
          data: {
            ...(dailyCallTarget !== undefined ? { dailyCallTarget: Number(dailyCallTarget) } : {}),
            ...(minPickRate !== undefined ? { minPickRate: Number(minPickRate) } : {}),
            ...(minConversionRate !== undefined ? { minConversionRate: Number(minConversionRate) } : {}),
            ...(weights !== undefined ? { weights } : {}),
          },
        })
      }
      await recordActivity(tx, req.user, 'Updated organization & KPI settings')
    })
    res.json({ success: true })
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

// --- LOGS ---
logsRouter.get('/', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (req, res) => {
  const limit = Math.min(200, Number(req.query.limit) || 50)
  const logs = await prisma.activityLog.findMany({ orderBy: { createdAt: 'desc' }, take: limit })
  res.json({ logs })
})

logsRouter.get('/security', requireAuth, requireRole('SUPER_ADMIN'), async (req, res) => {
  const limit = Math.min(200, Number(req.query.limit) || 50)
  const logs = await prisma.securityLog.findMany({ orderBy: { createdAt: 'desc' }, take: limit })
  res.json({ logs })
})

// --- HOLIDAYS ---
holidaysRouter.get('/', requireAuth, async (_req, res) => {
  const holidays = await prisma.holiday.findMany({ orderBy: { date: 'asc' } })
  res.json({ holidays })
})

holidaysRouter.post('/', requireAuth, requireRole('SUPER_ADMIN'), validate(z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  name: z.string().min(2).max(120),
})), async (req, res) => {
  const holiday = await prisma.holiday.upsert({
    where: { date: req.body.date },
    update: { name: req.body.name.trim() },
    create: { date: req.body.date, name: req.body.name.trim() },
  })
  res.status(201).json({ holiday })
})

holidaysRouter.delete('/:id', requireAuth, requireRole('SUPER_ADMIN'), async (req, res) => {
  await prisma.holiday.delete({ where: { id: req.params.id } })
  res.json({ success: true })
})

// --- LEAVE RECORDS ---
leavesRouter.get('/', requireAuth, async (req, res) => {
  const where = req.user.role === 'EMPLOYEE' ? { userId: req.user.id } : {}
  const leaves = await prisma.leaveRecord.findMany({
    where,
    include: { user: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'desc' },
  })
  res.json({ leaves })
})

leavesRouter.post('/', requireAuth, validate(z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().min(3).max(400),
})), async (req, res) => {
  const leave = await prisma.leaveRecord.create({
    data: { userId: req.user.id, startDate: req.body.startDate, endDate: req.body.endDate, reason: req.body.reason.trim() },
  })
  res.status(201).json({ leave })
})

leavesRouter.patch('/:id/review', requireAuth, requireRole('MANAGER', 'SUPER_ADMIN'), validate(z.object({
  approved: z.boolean(),
})), async (req, res) => {
  const leave = await prisma.leaveRecord.update({
    where: { id: req.params.id },
    data: { status: req.body.approved ? 'APPROVED' : 'REJECTED' },
  })
  res.json({ leave })
})

module.exports = { usersRouter, teamsRouter, departmentsRouter, settingsRouter, logsRouter, holidaysRouter, leavesRouter }
