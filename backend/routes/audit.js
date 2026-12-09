const express = require('express')
const { query } = require('../db')
const { requireAuth, requireRole } = require('../middleware/auth')

const router = express.Router()

// GET /api/audit/:userId/:date
router.get('/:userId/:date', requireAuth, async (req, res) => {
  try {
    const { userId, date } = req.params
    const { rows } = await query(
      `SELECT user_id AS "userId", audit_date AS date, slots FROM audits WHERE user_id = $1 AND audit_date = $2 LIMIT 1`,
      [userId, date]
    )
    res.json(rows[0] || { userId, date, slots: {} })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/audit/slot
router.post('/slot', requireAuth, async (req, res) => {
  try {
    const { userId, date, slotId, slotData } = req.body
    const targetUser = req.user.role === 'employee' ? req.user.id : userId
    const { rows } = await query(
      `SELECT slots FROM audits WHERE user_id = $1 AND audit_date = $2 LIMIT 1`,
      [targetUser, date]
    )
    const slots = rows[0]?.slots || {}
    if (slots[slotId]?.status === 'submitted') {
      return res.status(400).json({ error: 'Slot already submitted' })
    }
    slots[slotId] = {
      status: 'submitted',
      data: slotData,
      missReason: '',
      missApproved: null,
      at: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    }
    await query(
      `INSERT INTO audits (id, user_id, audit_date, slots)
       VALUES ($1, $2, $3, $4::jsonb)
       ON CONFLICT (user_id, audit_date) DO UPDATE SET slots = $4::jsonb, updated_at = NOW()`,
      [`${targetUser}_${date}`, targetUser, date, JSON.stringify(slots)]
    )
    res.json({ success: true, slots })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/audit/miss
router.post('/miss', requireAuth, async (req, res) => {
  try {
    const { userId, date, slotId, reason } = req.body
    const targetUser = req.user.role === 'employee' ? req.user.id : userId
    const { rows } = await query(
      `SELECT slots FROM audits WHERE user_id = $1 AND audit_date = $2 LIMIT 1`,
      [targetUser, date]
    )
    const slots = rows[0]?.slots || {}
    slots[slotId] = {
      status: 'missed',
      data: {},
      missReason: reason,
      missApproved: null,
      at: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    }
    await query(
      `INSERT INTO audits (id, user_id, audit_date, slots)
       VALUES ($1, $2, $3, $4::jsonb)
       ON CONFLICT (user_id, audit_date) DO UPDATE SET slots = $4::jsonb, updated_at = NOW()`,
      [`${targetUser}_${date}`, targetUser, date, JSON.stringify(slots)]
    )
    res.json({ success: true, slots })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/audit/approve-miss (Manager / Admin only)
router.post('/approve-miss', requireAuth, requireRole('manager', 'admin'), async (req, res) => {
  try {
    const { userId, date, slotId, approved } = req.body
    const { rows } = await query(
      `SELECT slots FROM audits WHERE user_id = $1 AND audit_date = $2 LIMIT 1`,
      [userId, date]
    )
    const slots = rows[0]?.slots || {}
    if (slots[slotId]) {
      slots[slotId].missApproved = Boolean(approved)
      await query(
        `UPDATE audits SET slots = $1::jsonb, updated_at = NOW() WHERE user_id = $2 AND audit_date = $3`,
        [JSON.stringify(slots), userId, date]
      )
    }
    res.json({ success: true, slots })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/audit/team/summary/:date
router.get('/team/summary/:date', requireAuth, requireRole('manager', 'admin'), async (req, res) => {
  try {
    const { date } = req.params
    const { rows: employees } = await query(
      `SELECT id, name, team_id AS "teamId", avatar_color AS "avatarColor" FROM users WHERE role = 'employee' AND status = 'active'`
    )
    const { rows: audits } = await query(
      `SELECT user_id, slots FROM audits WHERE audit_date = $1`,
      [date]
    )
    const auditMap = Object.fromEntries(audits.map(a => [a.user_id, a.slots]))
    const summary = employees.map(emp => ({
      ...emp,
      slots: auditMap[emp.id] || {},
    }))
    res.json(summary)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router
