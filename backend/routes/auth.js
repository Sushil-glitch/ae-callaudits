const express = require('express')
const bcrypt = require('bcryptjs')
const { query } = require('../db')
const { signToken, requireAuth } = require('../middleware/auth')

const router = express.Router()

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' })
    }
    const ident = username.trim().toLowerCase()
    const { rows } = await query(
      `SELECT id, username, name, email, password_hash, role, team_id, avatar_color, status, title
       FROM users WHERE LOWER(username) = $1 OR LOWER(email) = $1 LIMIT 1`,
      [ident]
    )
    const user = rows[0]
    if (!user) return res.status(401).json({ error: 'Account not found' })
    if (user.status !== 'active') return res.status(403).json({ error: 'Account is deactivated' })

    const ok = await bcrypt.compare(password, user.password_hash)
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' })

    const safeUser = {
      id: user.id,
      username: user.username,
      name: user.name,
      email: user.email,
      role: user.role,
      teamId: user.team_id,
      avatarColor: user.avatar_color,
      title: user.title,
    }
    const token = signToken(safeUser)
    res.json({ success: true, token, user: safeUser })
  } catch (err) {
    console.error('[auth/login]', err)
    res.status(500).json({ error: err.message || 'Server error' })
  }
})

// POST /api/auth/register (Invite-only; role assigned strictly by invite)
router.post('/register', async (req, res) => {
  try {
    const { inviteCode, name, username, email, password } = req.body
    if (!inviteCode || !name || !username || !password) {
      return res.status(400).json({ error: 'Missing required registration fields' })
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' })
    }

    const { rows: invRows } = await query(
      `SELECT * FROM invites WHERE UPPER(code) = $1 AND used = FALSE LIMIT 1`,
      [inviteCode.trim().toUpperCase()]
    )
    const invite = invRows[0]
    if (!invite) return res.status(400).json({ error: 'Invalid or already used invitation code' })

    const uname = username.trim().toLowerCase()
    const assignedRole = invite.role === 'manager' ? 'manager' : 'employee'
    const id = `usr_${Date.now()}`
    const hash = await bcrypt.hash(password, 10)
    const color = assignedRole === 'manager' ? '#7c3aed' : '#2563eb'

    await query(
      `INSERT INTO users (id, username, name, email, password_hash, role, team_id, avatar_color, title)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [id, uname, name.trim(), (email || invite.email).trim(), hash, assignedRole, invite.team_id || '', color, assignedRole === 'manager' ? 'Audit Manager' : 'Call Auditor']
    )
    await query(`UPDATE invites SET used = TRUE WHERE code = $1`, [invite.code])

    const safeUser = { id, username: uname, name: name.trim(), email: (email || invite.email).trim(), role: assignedRole, teamId: invite.team_id || '', avatarColor: color }
    res.json({ success: true, token: signToken(safeUser), user: safeUser })
  } catch (err) {
    console.error('[auth/register]', err)
    res.status(500).json({ error: err.message || 'Registration error' })
  }
})

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT id, username, name, email, role, team_id AS "teamId", avatar_color AS "avatarColor", status, title
       FROM users WHERE id = $1 LIMIT 1`,
      [req.user.id]
    )
    if (!rows[0]) return res.status(404).json({ error: 'User not found' })
    res.json({ user: rows[0] })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router
