// Transactional Outbox helper — never includes passwords, tokens, secrets, or security logs
async function enqueueSyncEvent(tx, entityType, entityId, eventType, payload) {
  const safePayload = { ...payload }
  delete safePayload.passwordHash
  delete safePayload.password
  delete safePayload.resetTokenHash
  delete safePayload.refreshTokenHash

  return tx.syncOutbox.create({
    data: {
      entityType,
      entityId: String(entityId),
      eventType,
      payload: safePayload,
      status: 'PENDING',
    },
  })
}

async function recordActivity(tx, user, action, metadata = null) {
  return tx.activityLog.create({
    data: {
      userId: user?.id || null,
      actorName: user?.name || 'System',
      role: user?.role || 'SYSTEM',
      action,
      metadata,
    },
  })
}

module.exports = { enqueueSyncEvent, recordActivity }
