require('dotenv').config()
const express = require('express')
const cors = require('cors')
const { initDatabase, query } = require('./db')

const authRoutes = require('./routes/auth')
const auditRoutes = require('./routes/audit')
const workspaceRoutes = require('./routes/workspace')

const app = express()
const PORT = process.env.PORT || 5000

app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:3000', credentials: true }))
app.use(express.json())

app.use('/api/auth', authRoutes)
app.use('/api/audit', auditRoutes)
app.use('/api/workspace', workspaceRoutes)

app.get('/api/health', async (_req, res) => {
  let dbStatus = 'not_configured'
  if (process.env.DATABASE_URL) {
    try {
      await query('SELECT 1')
      dbStatus = 'connected'
    } catch (err) {
      dbStatus = `error: ${err.message}`
    }
  }
  res.json({ status: 'ok', database: dbStatus, timestamp: new Date().toISOString() })
})

initDatabase()
  .catch(err => console.error('[DB] Startup init failed:', err.message))
  .finally(() => {
    app.listen(PORT, () => {
      console.log(`AuditFlow backend running on http://localhost:${PORT}`)
    })
  })
