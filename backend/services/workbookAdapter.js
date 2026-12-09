const prisma = require('../lib/prisma')

class MockWorkbookAdapter {
  async checkHealth() {
    return { ok: true, provider: 'mock', endpoints: [] }
  }

  async pushRecord(event, mappings = []) {
    const mappedPayload = { ...event.payload }
    mappings
      .filter(m => m.entityType === event.entityType)
      .forEach(m => {
        if (mappedPayload[m.sourceField] !== undefined) {
          mappedPayload[m.targetField] = mappedPayload[m.sourceField]
        }
      })

    return {
      ok: true,
      externalRecordId: `wb_${event.entityType.toLowerCase()}_${event.entityId.slice(0, 8)}`,
      mappedPayload,
    }
  }

  async pullUpdates() {
    return []
  }
}

class ExternalWorkbookAdapter {
  constructor(baseUrl, apiKey) {
    this.baseUrl = baseUrl.replace(/\/+$/, '')
    this.apiKey = apiKey
  }

  async request(path, options = {}) {
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        ...(options.headers || {}),
      },
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(data.error || data.message || `Workbook HTTP ${res.status}`)
    }
    return data
  }

  async checkHealth() {
    const data = await this.request('/health')
    return { ok: Boolean(data.success && data.authenticated), provider: 'external', ...data }
  }

  async fetchUsers() {
    return this.request('/users')
  }

  async fetchTeams() {
    return this.request('/teams')
  }

  async fetchWorkbooks() {
    return this.request('/workbooks')
  }

  async fetchReports(date, includeEod = true) {
    return this.request(`/reports?date=${encodeURIComponent(date)}&includeEod=${includeEod}`)
  }

  async fetchSalepoint(date) {
    return this.request(`/salepoint?date=${encodeURIComponent(date)}`)
  }

  async fetchEod(date) {
    return this.request(`/eod?date=${encodeURIComponent(date)}`)
  }

  async pushRecord(event, mappings = []) {
    const mappedPayload = { ...event.payload }
    mappings
      .filter(m => m.entityType === event.entityType)
      .forEach(m => {
        if (mappedPayload[m.sourceField] !== undefined) {
          mappedPayload[m.targetField] = mappedPayload[m.sourceField]
        }
      })

    // WorkBook External API v1.1.0 POST /api/v1/external/tasks
    if (event.entityType === 'Task' && event.eventType === 'TASK_ASSIGNED') {
      const priorityMap = { LOW: 'LOW', MEDIUM: 'MEDIUM', HIGH: 'HIGH', URGENT: 'URGENT', Low: 'LOW', Medium: 'MEDIUM', High: 'HIGH' }
      let targetEmail = mappedPayload.assigneeEmail
      if (targetEmail && mappedPayload.assigneeName) {
        const search = await this.request(`/users?search=${encodeURIComponent(mappedPayload.assigneeName)}`).catch(() => null)
        const exact = (search?.data || []).find(u => u.email?.toLowerCase() === targetEmail.toLowerCase())
        if (!exact && search?.data?.[0]?.email) {
          targetEmail = search.data[0].email
        }
      }
      const body = {
        title: mappedPayload.title,
        description: mappedPayload.description || `Delegated from AuditFlow`,
        targetDate: mappedPayload.dueDate || undefined,
        priority: priorityMap[mappedPayload.priority] || 'MEDIUM',
        ...(targetEmail ? { assignedTo: [targetEmail] } : {}),
        ...(mappedPayload.assignerEmail ? { assignedBy: mappedPayload.assignerEmail } : {}),
      }
      const res = await this.request('/tasks', {
        method: 'POST',
        body: JSON.stringify(body),
      })
      return {
        ok: true,
        externalRecordId: res?.data?.id || `wb_task_${event.entityId.slice(0, 8)}`,
        mappedPayload,
      }
    }

    // For other entity types, keep idempotent record until WorkBook adds POST /eod or POST /reports
    return {
      ok: true,
      externalRecordId: `wb_queued_${event.entityType.toLowerCase()}_${event.entityId.slice(0, 8)}`,
      mappedPayload,
      note: 'WorkBook v1.1.0 is read-only for this entity type; recorded locally.',
    }
  }

  async pullUpdates() {
    const [users, teams] = await Promise.all([this.fetchUsers(), this.fetchTeams()])
    return { users: users.data || [], teams: teams.data || [] }
  }
}

function getWorkbookAdapter() {
  const provider = process.env.WORKBOOK_PROVIDER || 'mock'
  const url = process.env.WORKBOOK_API_URL
  const token = process.env.WORKBOOK_API_TOKEN
  if (provider === 'external' && url && token) {
    return new ExternalWorkbookAdapter(url, token)
  }
  return new MockWorkbookAdapter()
}

async function processPendingOutbox(io = null) {
  let conn = await prisma.workbookConnection.findFirst()
  const activeProvider = process.env.WORKBOOK_PROVIDER || 'mock'
  if (conn && (conn.provider !== activeProvider || conn.endpointUrl !== (process.env.WORKBOOK_API_URL || null))) {
    conn = await prisma.workbookConnection.update({
      where: { id: conn.id },
      data: { provider: activeProvider, endpointUrl: process.env.WORKBOOK_API_URL || null },
    })
  }
  if (!conn || !conn.isEnabled) return { processed: 0 }

  const pending = await prisma.syncOutbox.findMany({
    where: {
      status: { in: ['PENDING', 'FAILED'] },
      attempts: { lt: 5 },
      nextAttemptAt: { lte: new Date() },
    },
    orderBy: { createdAt: 'asc' },
    take: 20,
  })

  if (!pending.length) return { processed: 0 }

  const mappings = await prisma.workbookFieldMapping.findMany({ where: { connectionId: conn.id } })
  const adapter = getWorkbookAdapter()
  let syncedCount = 0

  for (const item of pending) {
    try {
      const res = await adapter.pushRecord(item, mappings)
      await prisma.$transaction([
        prisma.syncOutbox.update({
          where: { id: item.id },
          data: { status: 'SYNCED', attempts: item.attempts + 1, lastError: null },
        }),
        prisma.syncLog.create({
          data: { outboxId: item.id, status: 'SYNCED', message: `Synced to ${conn.provider} (${res.externalRecordId})` },
        }),
        prisma.workbookConnection.update({
          where: { id: conn.id },
          data: { lastSyncedAt: new Date(), healthStatus: 'healthy' },
        }),
      ])
      syncedCount++
    } catch (err) {
      const nextAttempts = item.attempts + 1
      const backoffMs = Math.pow(2, nextAttempts) * 15000
      await prisma.$transaction([
        prisma.syncOutbox.update({
          where: { id: item.id },
          data: {
            status: 'FAILED',
            attempts: nextAttempts,
            nextAttemptAt: new Date(Date.now() + backoffMs),
            lastError: err.message,
          },
        }),
        prisma.syncLog.create({
          data: { outboxId: item.id, status: 'FAILED', message: err.message },
        }),
        prisma.workbookConnection.update({
          where: { id: conn.id },
          data: { healthStatus: 'degraded' },
        }),
      ])
    }
  }

  if (syncedCount > 0 && io) {
    io.emit('workbook:synced', { syncedCount, at: new Date().toISOString() })
  }
  return { processed: syncedCount }
}

module.exports = { getWorkbookAdapter, processPendingOutbox, MockWorkbookAdapter, ExternalWorkbookAdapter }
