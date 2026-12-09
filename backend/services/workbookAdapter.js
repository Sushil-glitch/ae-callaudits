const prisma = require('../lib/prisma')

class MockWorkbookAdapter {
  async pushRecord(event, mappings = []) {
    // Simulated one-way adapter (AuditFlow -> Company Workbook)
    // Actual provider endpoint & credentials will be supplied later.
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
    // Interface prepared for future two-way synchronization
    return []
  }
}

function getWorkbookAdapter() {
  return new MockWorkbookAdapter()
}

async function processPendingOutbox(io = null) {
  const conn = await prisma.workbookConnection.findFirst()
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

module.exports = { getWorkbookAdapter, processPendingOutbox }
