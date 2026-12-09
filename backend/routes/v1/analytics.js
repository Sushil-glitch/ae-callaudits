const express = require('express')
const ExcelJS = require('exceljs')
const prisma = require('../../lib/prisma')
const { requireAuth, requireRole } = require('../../middleware/auth')
const { getIstDateString, sanitizeSpreadsheetCell } = require('../../utils/time')

const performanceRouter = express.Router()
const analyticsRouter = express.Router()
const reportsRouter = express.Router()

function safePct(part, total) {
  if (!total || total <= 0) return 0
  return Math.round((part / total) * 100)
}

async function getScopedSubmissions(user, dateFrom, dateTo) {
  const where = {}
  if (dateFrom && dateTo) {
    where.auditDate = { gte: dateFrom, lte: dateTo }
  } else if (dateFrom) {
    where.auditDate = dateFrom
  }

  if (user.role === 'EMPLOYEE') {
    where.userId = user.id
  } else if (user.role === 'MANAGER') {
    const members = await prisma.teamMember.findMany({
      where: { teamId: { in: user.managedTeamIds.length ? user.managedTeamIds : ['00000000-0000-0000-0000-000000000000'] } },
      select: { userId: true },
    })
    where.userId = { in: members.map(m => m.userId) }
  }

  return prisma.auditSubmission.findMany({
    where,
    include: {
      metrics: true,
      slot: true,
      user: { select: { id: true, name: true, avatarColor: true } },
    },
    orderBy: { auditDate: 'asc' },
  })
}

// GET /api/v1/performance
performanceRouter.get('/', requireAuth, async (req, res) => {
  const date = req.query.date || getIstDateString()
  const [submissions, kpi, slots] = await Promise.all([
    getScopedSubmissions(req.user, date),
    prisma.kpiConfiguration.findFirst({ where: { isActive: true } }),
    prisma.auditSlot.findMany({ where: { isActive: true } }),
  ])

  let totalCalls = 0, answered = 0, converted = 0, unanswered = 0, ignored = 0, salesPoints = 0, submittedCount = 0
  submissions.forEach(s => {
    if (s.metrics && ['SUBMITTED', 'LATE', 'APPROVED', 'UNDER_REVIEW'].includes(s.status)) {
      submittedCount++
      totalCalls += s.metrics.totalCalls
      answered += s.metrics.answered
      converted += s.metrics.converted
      unanswered += s.metrics.unanswered
      ignored += s.metrics.ignored
      salesPoints += s.metrics.salesPoints
    }
  })

  res.json({
    date,
    totals: {
      totalCalls,
      answered,
      converted,
      unanswered,
      ignored,
      salesPoints,
      submittedCount,
      totalSlots: slots.length,
      pickRatePct: safePct(answered, totalCalls),
      conversionPct: safePct(converted, answered),
      compliancePct: safePct(submittedCount, slots.length),
    },
    kpi,
  })
})

// GET /api/v1/analytics
analyticsRouter.get('/', requireAuth, async (req, res) => {
  const today = getIstDateString()
  const dateFrom = req.query.from || today
  const dateTo = req.query.to || today

  const [submissions, kpi] = await Promise.all([
    getScopedSubmissions(req.user, dateFrom, dateTo),
    prisma.kpiConfiguration.findFirst({ where: { isActive: true } }),
  ])

  const byEmployee = new Map()
  submissions.forEach(s => {
    const key = s.userId
    if (!byEmployee.has(key)) {
      byEmployee.set(key, {
        userId: s.userId,
        name: s.user.name,
        avatarColor: s.user.avatarColor,
        calls: 0,
        answered: 0,
        converted: 0,
        unanswered: 0,
        salesPoints: 0,
        submitted: 0,
        missed: 0,
      })
    }
    const row = byEmployee.get(key)
    if (s.status === 'MISSED') {
      row.missed++
    } else if (s.metrics) {
      row.submitted++
      row.calls += s.metrics.totalCalls
      row.answered += s.metrics.answered
      row.converted += s.metrics.converted
      row.unanswered += s.metrics.unanswered
      row.salesPoints += s.metrics.salesPoints
    }
  })

  const employees = Array.from(byEmployee.values()).map(e => ({
    ...e,
    pickRatePct: safePct(e.answered, e.calls),
    conversionPct: safePct(e.converted, e.answered),
  }))

  res.json({ from: dateFrom, to: dateTo, employees, kpi })
})

// GET /api/v1/reports/export?format=csv|xlsx
reportsRouter.get('/export', requireAuth, requireRole('MANAGER', 'SUPER_ADMIN'), async (req, res) => {
  try {
    const format = (req.query.format || 'csv').toLowerCase()
    const date = req.query.date || getIstDateString()
    const submissions = await getScopedSubmissions(req.user, date)

    const rows = submissions.map(s => ({
      Date: sanitizeSpreadsheetCell(s.auditDate),
      Employee: sanitizeSpreadsheetCell(s.user.name),
      Slot: sanitizeSpreadsheetCell(s.slot.label),
      Status: sanitizeSpreadsheetCell(s.status),
      TotalCalls: s.metrics?.totalCalls ?? 0,
      Answered: s.metrics?.answered ?? 0,
      Converted: s.metrics?.converted ?? 0,
      Unanswered: s.metrics?.unanswered ?? 0,
      Ignored: s.metrics?.ignored ?? 0,
      SalesPoints: s.metrics?.salesPoints ?? 0,
    }))

    if (format === 'xlsx') {
      const wb = new ExcelJS.Workbook()
      const ws = wb.addWorksheet('AuditReport')
      ws.columns = [
        { header: 'Date', key: 'Date', width: 14 },
        { header: 'Employee', key: 'Employee', width: 20 },
        { header: 'Slot', key: 'Slot', width: 14 },
        { header: 'Status', key: 'Status', width: 14 },
        { header: 'Total Calls', key: 'TotalCalls', width: 12 },
        { header: 'Answered', key: 'Answered', width: 12 },
        { header: 'Converted', key: 'Converted', width: 12 },
        { header: 'Unanswered', key: 'Unanswered', width: 12 },
        { header: 'Ignored', key: 'Ignored', width: 10 },
        { header: 'Sales Points', key: 'SalesPoints', width: 14 },
      ]
      rows.forEach(r => ws.addRow(r))
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      res.setHeader('Content-Disposition', `attachment; filename="auditflow-report-${date}.xlsx"`)
      await wb.xlsx.write(res)
      return res.end()
    }

    const headers = ['Date', 'Employee', 'Slot', 'Status', 'TotalCalls', 'Answered', 'Converted', 'Unanswered', 'Ignored', 'SalesPoints']
    const csvLines = [
      headers.join(','),
      ...rows.map(r => headers.map(h => `"${String(r[h]).replace(/"/g, '""')}"`).join(',')),
    ]
    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename="auditflow-report-${date}.csv"`)
    res.send(csvLines.join('\n'))
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = { performanceRouter, analyticsRouter, reportsRouter }
