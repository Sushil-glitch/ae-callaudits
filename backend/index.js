require('dotenv').config()
const http = require('http')
const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const cookieParser = require('cookie-parser')
const rateLimit = require('express-rate-limit')
const { Server } = require('socket.io')
const jwt = require('jsonwebtoken')
const swaggerUi = require('swagger-ui-express')

const prisma = require('./lib/prisma')
const { ACCESS_SECRET } = require('./middleware/auth')
const openApiSpec = require('./docs/openapi')
const { startAutomationScheduler } = require('./services/automationEngine')

const authV1 = require('./routes/v1/auth')
const { usersRouter, teamsRouter, departmentsRouter, settingsRouter, logsRouter, holidaysRouter, leavesRouter } = require('./routes/v1/org')
const { auditsRouter, slotsRouter, approvalsRouter } = require('./routes/v1/audits')
const { followupsRouter, tasksRouter, escalationsRouter, notificationsRouter, announcementsRouter } = require('./routes/v1/operations')
const { performanceRouter, analyticsRouter, reportsRouter } = require('./routes/v1/analytics')
const { filesRouter, workbookRouter, automationRouter } = require('./routes/v1/platform')

const app = express()
const server = http.createServer(app)
const PORT = process.env.PORT || 5000

const allowedOrigins = (process.env.FRONTEND_URL || process.env.CORS_ORIGIN || 'http://localhost:3000')
  .split(',')
  .map(s => s.trim().replace(/\/+$/, ''))
  .filter(Boolean)

const corsOptions = {
  origin: (origin, cb) => {
    if (!origin) return cb(null, true)
    const normalized = origin.replace(/\/+$/, '')
    if (allowedOrigins.includes(normalized) || normalized.endsWith('.vercel.app')) {
      return cb(null, true)
    }
    return cb(null, false)
  },
  credentials: true,
}

// Security & Core Middleware
app.set('trust proxy', 1)
app.use(helmet())
app.use(cors(corsOptions))
app.use(cookieParser())
app.use(express.json({ limit: '10mb' }))
app.use('/api', rateLimit({ windowMs: 60 * 1000, max: 240, standardHeaders: true, legacyHeaders: false }))

// Socket.IO with JWT authentication & user/team rooms
const io = new Server(server, { cors: corsOptions })
io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token
    if (!token) return next(new Error('Authentication required'))
    const payload = jwt.verify(token, ACCESS_SECRET)
    socket.userId = payload.sub
    socket.userRole = payload.role
    next()
  } catch {
    next(new Error('Invalid token'))
  }
})
io.on('connection', async (socket) => {
  socket.join(`user:${socket.userId}`)
  const memberships = await prisma.teamMember.findMany({ where: { userId: socket.userId }, select: { teamId: true } })
  memberships.forEach(m => socket.join(`team:${m.teamId}`))
})
app.set('io', io)

// Health & Readiness
app.get('/api/v1/health', (_req, res) => {
  res.json({ status: 'ok', tz: process.env.TZ || 'Asia/Kolkata', timestamp: new Date().toISOString() })
})

app.get('/api/v1/ready', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`
    res.json({ status: 'ready', database: 'connected' })
  } catch (err) {
    res.status(503).json({ status: 'not_ready', error: err.message })
  }
})

// OpenAPI / Swagger Docs
app.use('/api/v1/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec))

// Versioned REST APIs (/api/v1/*)
app.use('/api/v1/auth', authV1)
app.use('/api/v1/users', usersRouter)
app.use('/api/v1/teams', teamsRouter)
app.use('/api/v1/departments', departmentsRouter)
app.use('/api/v1/audits', auditsRouter)
app.use('/api/v1/audit-slots', slotsRouter)
app.use('/api/v1/approvals', approvalsRouter)
app.use('/api/v1/tasks', tasksRouter)
app.use('/api/v1/followups', followupsRouter)
app.use('/api/v1/performance', performanceRouter)
app.use('/api/v1/analytics', analyticsRouter)
app.use('/api/v1/escalations', escalationsRouter)
app.use('/api/v1/notifications', notificationsRouter)
app.use('/api/v1/announcements', announcementsRouter)
app.use('/api/v1/reports', reportsRouter)
app.use('/api/v1/files', filesRouter)
app.use('/api/v1/automation', automationRouter)
app.use('/api/v1/workbook', workbookRouter)
app.use('/api/v1/activity-logs', logsRouter)
app.use('/api/v1/settings', settingsRouter)
app.use('/api/v1/holidays', holidaysRouter)
app.use('/api/v1/leaves', leavesRouter)

// Global Error Handler (never leak secrets)
app.use((err, _req, res, _next) => {
  console.error('[API Error]', err.message)
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' })
})

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`AuditFlow v1 backend running on http://localhost:${PORT}`)
    startAutomationScheduler(io)
  })
}

module.exports = { app, server, io }
