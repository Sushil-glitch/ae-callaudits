const express = require('express')
const bcrypt = require('bcryptjs')
const { query } = require('../db')
const { requireAuth, requireRole } = require('../middleware/auth')

const router = express.Router()

// GET /api/workspace/bootstrap (returns store slice for authenticated user)
router.get('/bootstrap', requireAuth, async (req, res) => {
  try {
    const [configRes, teamsRes, usersRes, followupsRes, tasksRes, corrRes, escRes, annRes, notifRes, autoRes, logsRes] = await Promise.all([
      query(`SELECT company_name AS "companyName", daily_call_target AS "dailyCallTarget", min_pick_rate AS "minPickRate", min_conversion_rate AS "minConversionRate", grace_minutes AS "graceMinutes", slots FROM org_config WHERE id = 1`),
      query(`SELECT id, name, manager_id AS "managerId", target_calls AS "targetCalls", target_conversion AS "targetConversion" FROM teams ORDER BY created_at ASC`),
      query(`SELECT id, username, name, email, role, team_id AS "teamId", avatar_color AS "avatarColor", status, title FROM users ORDER BY created_at ASC`),
      query(`SELECT id, user_id AS "userId", followup_date AS date, contact, phone, notes, status FROM followups ORDER BY created_at DESC`),
      query(`SELECT id, assignee_id AS "assigneeId", assigned_by AS "assignedBy", title, priority, due_date AS "dueDate", status FROM tasks ORDER BY created_at DESC`),
      query(`SELECT id, user_id AS "userId", audit_date AS date, slot_id AS "slotId", reason, proposed_calls AS "proposedCalls", status, reviewed_by AS "reviewedBy" FROM correction_requests ORDER BY created_at DESC`),
      query(`SELECT id, user_id AS "userId", employee_name AS "employeeName", escalated_by AS "escalatedBy", reason, status, resolution_note AS "resolutionNote", resolved_by AS "resolvedBy" FROM escalations ORDER BY created_at DESC`),
      query(`SELECT id, author_id AS "authorId", title, body, audience, created_at AS "createdAt" FROM announcements ORDER BY created_at DESC`),
      query(`SELECT id, user_id AS "userId", title, message, type, read, created_at AS "createdAt" FROM notifications WHERE user_id = $1 ORDER BY created_at DESC`, [req.user.id]),
      query(`SELECT id, name, trigger_expr AS trigger, condition_expr AS condition, action_expr AS action, enabled FROM automations ORDER BY created_at ASC`),
      query(`SELECT id, actor_name AS "actorName", role, action, created_at AS timestamp FROM activity_logs ORDER BY created_at DESC LIMIT 100`),
    ])

    res.json({
      config: configRes.rows[0] || {},
      teams: teamsRes.rows,
      users: usersRes.rows,
      followups: followupsRes.rows,
      tasks: tasksRes.rows,
      correctionRequests: corrRes.rows,
      escalations: escRes.rows,
      announcements: annRes.rows,
      notifications: notifRes.rows,
      automations: autoRes.rows,
      activityLogs: logsRes.rows,
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/workspace/followups
router.post('/followups', requireAuth, async (req, res) => {
  try {
    const { contact, notes = '', phone = '', date } = req.body
    const id = `fu_${Date.now()}`
    await query(
      `INSERT INTO followups (id, user_id, followup_date, contact, phone, notes) VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, req.user.id, date || new Date().toISOString().slice(0, 10), contact, phone, notes]
    )
    res.json({ success: true, id })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// PATCH /api/workspace/followups/:id/complete
router.patch('/followups/:id/complete', requireAuth, async (req, res) => {
  try {
    await query(`UPDATE followups SET status = 'Completed' WHERE id = $1`, [req.params.id])
    res.json({ success: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/workspace/admin/invites (Admin only)
router.post('/admin/invites', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { email, role = 'employee', teamId = '' } = req.body
    const code = `INV-${role.slice(0, 3).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`
    await query(
      `INSERT INTO invites (code, email, role, team_id) VALUES ($1, $2, $3, $4)`,
      [code, email.trim(), role === 'manager' ? 'manager' : 'employee', teamId]
    )
    res.json({ success: true, code })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/workspace/admin/users (Admin only)
router.post('/admin/users', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { name, username, email, role = 'employee', teamId = '', password = 'changeme123' } = req.body
    const id = `usr_${Date.now()}`
    const hash = await bcrypt.hash(password, 10)
    await query(
      `INSERT INTO users (id, username, name, email, password_hash, role, team_id) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, username.trim().toLowerCase(), name.trim(), email.trim(), hash, role, teamId]
    )
    res.json({ success: true, id })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// PUT /api/workspace/admin/config (Admin only)
router.put('/admin/config', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { companyName, dailyCallTarget, minPickRate, minConversionRate, graceMinutes, slots } = req.body
    await query(
      `UPDATE org_config SET company_name = $1, daily_call_target = $2, min_pick_rate = $3, min_conversion_rate = $4, grace_minutes = $5, slots = $6::jsonb WHERE id = 1`,
      [companyName, dailyCallTarget, minPickRate, minConversionRate, graceMinutes, JSON.stringify(slots)]
    )
    res.json({ success: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router
