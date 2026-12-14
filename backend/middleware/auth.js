const jwt = require('jsonwebtoken')
const crypto = require('crypto')
const prisma = require('../lib/prisma')

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || 'auditflow_dev_access_secret'
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET || 'auditflow_dev_refresh_secret'

function signAccessToken(user) {
  return jwt.sign(
    { sub: user.id, username: user.username, name: user.name, role: user.roleName || user.role },
    ACCESS_SECRET,
    { expiresIn: '15m' }
  )
}

function signRefreshToken(user, sessionId) {
  return jwt.sign(
    { sub: user.id, sid: sessionId },
    REFRESH_SECRET,
    { expiresIn: '7d' }
  )
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex')
}

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null
  if (!token) return res.status(401).json({ error: 'Authentication required' })

  try {
    const payload = jwt.verify(token, ACCESS_SECRET)
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        role: true,
        teamMemberships: { where: { team: { deletedAt: null } }, select: { teamId: true } },
        managedTeams: { where: { deletedAt: null }, select: { id: true } },
      },
    })
    if (!user || !user.isActive || user.deletedAt) {
      return res.status(401).json({ error: 'Session invalid or account deactivated' })
    }
    req.user = {
      id: user.id,
      username: user.username,
      name: user.name,
      email: user.email,
      role: user.role.name,
      avatarColor: user.avatarColor,
      title: user.title,
      teamIds: user.teamMemberships.map(m => m.teamId),
      managedTeamIds: user.role.name === 'MANAGER'
        ? [...new Set([...user.managedTeams.map(t => t.id), ...user.teamMemberships.map(m => m.teamId)])]
        : user.managedTeams.map(t => t.id),
    }
    next()
  } catch {
    return res.status(401).json({ error: 'Invalid or expired access token' })
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient permissions' })
    }
    next()
  }
}

async function assertManagerCanAccessUser(managerUser, targetUserId) {
  if (managerUser.role === 'SUPER_ADMIN') return true
  if (managerUser.id === targetUserId) return true
  if (managerUser.role !== 'MANAGER') return false
  const membership = await prisma.teamMember.findFirst({
    where: {
      userId: targetUserId,
      teamId: { in: managerUser.managedTeamIds.length ? managerUser.managedTeamIds : ['00000000-0000-0000-0000-000000000000'] },
    },
  })
  return Boolean(membership)
}

module.exports = {
  ACCESS_SECRET,
  REFRESH_SECRET,
  signAccessToken,
  signRefreshToken,
  hashToken,
  requireAuth,
  requireRole,
  assertManagerCanAccessUser,
}
