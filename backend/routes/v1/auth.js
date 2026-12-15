const express = require('express')
const bcrypt = require('bcryptjs')
const crypto = require('crypto')
const jwt = require('jsonwebtoken')
const { z } = require('zod')
const rateLimit = require('express-rate-limit')
const prisma = require('../../lib/prisma')
const { validate } = require('../../middleware/validate')
const {
  REFRESH_SECRET,
  signAccessToken,
  signRefreshToken,
  hashToken,
  requireAuth,
} = require('../../middleware/auth')
const { sendMail } = require('../../services/mailer')

const router = express.Router()

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please try again later.' },
})

const cookieOpts = () => ({
  httpOnly: true,
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  secure: process.env.NODE_ENV === 'production',
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: '/api/v1/auth',
})

function extractRefreshToken(req) {
  return req.cookies?.af_refresh || req.get('x-refresh-token') || null
}

const loginSchema = z.object({
  username: z.string().min(1).max(120),
  password: z.string().min(1).max(200),
})

const registerSchema = z.object({
  inviteCode: z.string().min(3).max(64),
  name: z.string().min(2).max(100),
  username: z.string().min(2).max(50).regex(/^[a-zA-Z0-9._-]+$/),
  email: z.string().email().optional(),
  password: z.string().min(8).max(128),
})

router.post('/login', loginLimiter, validate(loginSchema), async (req, res) => {
  try {
    const ident = req.body.username.trim().toLowerCase()
    const user = await prisma.user.findFirst({
      where: {
        deletedAt: null,
        OR: [{ username: ident }, { email: ident }],
      },
      include: { role: true, teamMemberships: { select: { teamId: true } } },
    })

    if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) {
      await prisma.securityLog.create({
        data: { userId: user?.id || null, event: 'LOGIN_FAILED', ipAddress: req.ip, userAgent: req.get('user-agent'), success: false, details: { ident } },
      })
      return res.status(401).json({ error: 'Invalid credentials' })
    }

    if (!user.isActive) {
      return res.status(403).json({ error: 'Account is deactivated. Contact your Super Admin.' })
    }

    const sessionId = crypto.randomUUID()
    const refreshToken = signRefreshToken(user, sessionId)
    await prisma.userSession.create({
      data: {
        id: sessionId,
        userId: user.id,
        refreshTokenHash: hashToken(refreshToken),
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    })

    await prisma.securityLog.create({
      data: { userId: user.id, event: 'LOGIN_SUCCESS', ipAddress: req.ip, userAgent: req.get('user-agent'), success: true },
    })

    const accessToken = signAccessToken({ ...user, roleName: user.role.name })
    res.cookie('af_refresh', refreshToken, cookieOpts())
    res.json({
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        email: user.email,
        role: user.role.name,
        avatarColor: user.avatarColor,
        title: user.title,
        teamIds: user.teamMemberships.map(m => m.teamId),
      },
    })
  } catch (err) {
    console.error('[v1/auth/login]', err)
    res.status(500).json({ error: 'Login failed' })
  }
})

router.post('/refresh', async (req, res) => {
  try {
    const token = extractRefreshToken(req)
    if (!token) return res.status(401).json({ error: 'Missing refresh token' })

    const payload = jwt.verify(token, REFRESH_SECRET)
    const session = await prisma.userSession.findUnique({
      where: { id: payload.sid },
      include: { user: { include: { role: true } } },
    })

    if (!session || session.revokedAt || session.expiresAt < new Date() || session.refreshTokenHash !== hashToken(token)) {
      return res.status(401).json({ error: 'Refresh session expired or revoked' })
    }
    if (!session.user.isActive || session.user.deletedAt) {
      return res.status(403).json({ error: 'Account deactivated' })
    }

    // Rotate refresh token
    const newRefresh = signRefreshToken(session.user, session.id)
    await prisma.userSession.update({
      where: { id: session.id },
      data: { refreshTokenHash: hashToken(newRefresh), expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
    })

    res.cookie('af_refresh', newRefresh, cookieOpts())
    res.json({ accessToken: signAccessToken({ ...session.user, roleName: session.user.role.name }), refreshToken: newRefresh })
  } catch {
    res.status(401).json({ error: 'Invalid refresh token' })
  }
})

router.post('/logout', async (req, res) => {
  try {
    const token = extractRefreshToken(req)
    if (token) {
      try {
        const payload = jwt.verify(token, REFRESH_SECRET)
        await prisma.userSession.updateMany({ where: { id: payload.sid }, data: { revokedAt: new Date() } })
      } catch {
        // ignore expired token on logout
      }
    }
    res.clearCookie('af_refresh', { path: '/api/v1/auth' })
    res.json({ success: true })
  } catch {
    res.status(500).json({ error: 'Logout failed' })
  }
})

router.post('/register', validate(registerSchema), async (req, res) => {
  try {
    const { inviteCode, name, username, email, password } = req.body
    const invite = await prisma.invitation.findFirst({
      where: { code: inviteCode.trim().toUpperCase(), usedAt: null, expiresAt: { gt: new Date() } },
    })
    if (!invite) return res.status(400).json({ error: 'Invalid, expired, or already used invitation code' })

    // Never allow public registration as SUPER_ADMIN
    const assignedRoleName = invite.roleName === 'MANAGER' ? 'MANAGER' : 'EMPLOYEE'
    const role = await prisma.role.findUnique({ where: { name: assignedRoleName } })
    if (!role) return res.status(500).json({ error: 'Role configuration missing' })

    const uname = username.trim().toLowerCase()
    const targetEmail = (email || invite.email).trim().toLowerCase()
    const existing = await prisma.user.findFirst({ where: { OR: [{ username: uname }, { email: targetEmail }] } })
    if (existing) return res.status(409).json({ error: 'Username or email already registered' })

    const passwordHash = await bcrypt.hash(password, 12)
    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          username: uname,
          name: name.trim(),
          email: targetEmail,
          passwordHash,
          roleId: role.id,
          avatarColor: assignedRoleName === 'MANAGER' ? '#7C3AED' : '#2563EB',
          title: assignedRoleName === 'MANAGER' ? 'Audit Manager' : 'Call Auditor',
        },
      })
      if (invite.teamId) {
        await tx.teamMember.create({ data: { teamId: invite.teamId, userId: user.id } })
      }
      await tx.invitation.update({ where: { id: invite.id }, data: { usedAt: new Date() } })
      await tx.activityLog.create({
        data: { userId: user.id, actorName: user.name, role: assignedRoleName, action: `Registered via invitation ${invite.code}` },
      })
      return user
    })

    res.status(201).json({
      success: true,
      user: { id: created.id, username: created.username, name: created.name, email: created.email, role: assignedRoleName },
    })
  } catch (err) {
    console.error('[v1/auth/register]', err)
    res.status(500).json({ error: 'Registration failed' })
  }
})

router.post('/forgot-password', loginLimiter, validate(z.object({ identifier: z.string().min(2) })), async (req, res) => {
  try {
    const ident = req.body.identifier.trim().toLowerCase()
    const user = await prisma.user.findFirst({ where: { OR: [{ username: ident }, { email: ident }], deletedAt: null } })
    if (user) {
      const rawToken = crypto.randomBytes(24).toString('hex')
      await prisma.user.update({
        where: { id: user.id },
        data: { resetTokenHash: hashToken(rawToken), resetTokenExpires: new Date(Date.now() + 30 * 60 * 1000) },
      })
      await prisma.securityLog.create({ data: { userId: user.id, event: 'PASSWORD_RESET_REQUESTED', ipAddress: req.ip, success: true } })
      const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, '')
      const resetLink = `${frontendUrl}/forgot-password?token=${rawToken}`
      sendMail({
        to: user.email,
        subject: 'AuditFlow — Password Reset Request',
        text: `Hello ${user.name},\n\nReset your AuditFlow password using this link (valid for 30 minutes):\n${resetLink}\n\nIf you did not request this, please ignore this email.`,
      }).catch(() => {})
    }
    res.json({ success: true, message: 'If an account matches, password reset instructions have been issued.' })
  } catch {
    res.status(500).json({ error: 'Failed to process request' })
  }
})

router.post('/reset-password', validate(z.object({ token: z.string().min(10), newPassword: z.string().min(8).max(128) })), async (req, res) => {
  try {
    const user = await prisma.user.findFirst({
      where: { resetTokenHash: hashToken(req.body.token), resetTokenExpires: { gt: new Date() }, deletedAt: null },
    })
    if (!user) return res.status(400).json({ error: 'Invalid or expired reset token' })

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(req.body.newPassword, 12), resetTokenHash: null, resetTokenExpires: null },
    })
    await prisma.userSession.updateMany({ where: { userId: user.id }, data: { revokedAt: new Date() } })
    await prisma.securityLog.create({ data: { userId: user.id, event: 'PASSWORD_RESET_COMPLETED', ipAddress: req.ip, success: true } })
    res.json({ success: true })
  } catch {
    res.status(500).json({ error: 'Password reset failed' })
  }
})

router.post('/change-password', requireAuth, validate(z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(8).max(128) })), async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } })
    if (!user || !(await bcrypt.compare(req.body.currentPassword, user.passwordHash))) {
      return res.status(400).json({ error: 'Current password is incorrect' })
    }
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(req.body.newPassword, 12) } })
    await prisma.securityLog.create({ data: { userId: user.id, event: 'PASSWORD_CHANGED', ipAddress: req.ip, success: true } })
    res.json({ success: true })
  } catch {
    res.status(500).json({ error: 'Failed to change password' })
  }
})

router.get('/session', async (req, res) => {
  try {
    const token = extractRefreshToken(req)
    if (!token) return res.json({ user: null, accessToken: null })

    const payload = jwt.verify(token, REFRESH_SECRET)
    const session = await prisma.userSession.findUnique({
      where: { id: payload.sid },
      include: { user: { include: { role: true, teamMemberships: { select: { teamId: true } } } } },
    })

    if (!session || session.revokedAt || session.expiresAt < new Date() || session.refreshTokenHash !== hashToken(token)) {
      return res.json({ user: null, accessToken: null })
    }
    if (!session.user.isActive || session.user.deletedAt) {
      return res.json({ user: null, accessToken: null })
    }

    const accessToken = signAccessToken({ ...session.user, roleName: session.user.role.name })
    res.json({
      accessToken,
      user: {
        id: session.user.id,
        username: session.user.username,
        name: session.user.name,
        email: session.user.email,
        role: session.user.role.name,
        avatarColor: session.user.avatarColor,
        title: session.user.title,
        teamIds: session.user.teamMemberships.map(m => m.teamId),
      },
    })
  } catch {
    res.json({ user: null, accessToken: null })
  }
})

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user })
})

router.patch('/profile', requireAuth, validate(z.object({
  name: z.string().min(2).max(100),
  email: z.string().email().max(160).optional(),
  title: z.string().max(100).optional(),
  avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
})), async (req, res) => {
  try {
    const nextEmail = req.body.email ? req.body.email.trim().toLowerCase() : undefined
    if (nextEmail) {
      const existing = await prisma.user.findFirst({
        where: { email: nextEmail, NOT: { id: req.user.id } },
        select: { id: true },
      })
      if (existing) {
        return res.status(409).json({ error: 'Email is already in use by another account' })
      }
    }
    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: {
        name: req.body.name.trim(),
        ...(nextEmail ? { email: nextEmail } : {}),
        ...(req.body.title !== undefined ? { title: req.body.title.trim() } : {}),
        ...(req.body.avatarColor ? { avatarColor: req.body.avatarColor } : {}),
      },
      include: {
        role: true,
        teamMemberships: { where: { team: { deletedAt: null } }, select: { teamId: true } },
      },
    })
    res.json({
      user: {
        id: updated.id,
        username: updated.username,
        name: updated.name,
        email: updated.email,
        role: updated.role.name,
        title: updated.title,
        avatarColor: updated.avatarColor,
        teamIds: updated.teamMemberships.map(m => m.teamId),
      },
    })
  } catch {
    res.status(500).json({ error: 'Failed to update profile' })
  }
})

router.post('/change-password', requireAuth, validate(z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6).max(100),
})), async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id }, select: { id: true, passwordHash: true } })
    if (!user) return res.status(404).json({ error: 'User not found' })
    const valid = await bcrypt.compare(req.body.currentPassword, user.passwordHash)
    if (!valid) return res.status(400).json({ error: 'Current password is incorrect' })
    const passwordHash = await bcrypt.hash(req.body.newPassword, 10)
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash } })
    res.json({ success: true })
  } catch {
    res.status(500).json({ error: 'Failed to change password' })
  }
})

module.exports = router
