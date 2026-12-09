const express = require('express')
const router = express.Router()

// In-memory store (will be replaced with DB later)
let auditData = {}

// GET /api/audit/:employee/:date
router.get('/:employee/:date', (req, res) => {
  const { employee, date } = req.params
  const key = `${employee}_${date}`
  res.json(auditData[key] || null)
})

// POST /api/audit/:employee/:date
router.post('/:employee/:date', (req, res) => {
  const { employee, date } = req.params
  const key = `${employee}_${date}`
  auditData[key] = req.body
  res.json({ success: true })
})

// GET /api/audit/team/summary/:date
router.get('/team/summary/:date', (req, res) => {
  const { date } = req.params
  const employees = ['Sushil', 'Teja']
  const summaries = employees.map(emp => {
    const key = `${emp}_${date}`
    return {
      name: emp,
      data: auditData[key] || null,
    }
  })
  res.json(summaries)
})

// POST /api/audit/escalate
router.post('/escalate', (req, res) => {
  const { employee } = req.body
  // Log escalation (will be expanded with DB)
  console.log(`Escalation: ${employee} at ${new Date().toISOString()}`)
  res.json({ success: true })
})

module.exports = router
