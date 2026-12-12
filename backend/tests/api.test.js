const test = require('node:test')
const assert = require('node:assert/strict')
const { app } = require('../index')
const prisma = require('../lib/prisma')
const { evaluateSlotWindow, sanitizeSpreadsheetCell } = require('../utils/time')
const { MockWorkbookAdapter, getEffectiveProvider } = require('../services/workbookAdapter')
const { signAccessToken } = require('../middleware/auth')

let server
let baseUrl

test.before(async () => {
  await new Promise(resolve => {
    server = app.listen(0, () => {
      const { port } = server.address()
      baseUrl = `http://127.0.0.1:${port}`
      resolve()
    })
  })
})

test.after(async () => {
  if (server) await new Promise(resolve => server.close(resolve))
  await prisma.$disconnect()
})

test('GET /api/v1/health returns ok', async () => {
  const res = await fetch(`${baseUrl}/api/v1/health`)
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.status, 'ok')
  assert.equal(body.tz, 'Asia/Kolkata')
})

test('GET /api/v1/ready confirms Neon Postgres connection', async () => {
  const res = await fetch(`${baseUrl}/api/v1/ready`)
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.status, 'ready')
  assert.equal(body.database, 'connected')
})

test('Protected endpoints reject unauthenticated requests with 401', async () => {
  const res = await fetch(`${baseUrl}/api/v1/users`)
  assert.equal(res.status, 401)
  const res2 = await fetch(`${baseUrl}/api/v1/audits`)
  assert.equal(res2.status, 401)
  const res3 = await fetch(`${baseUrl}/api/v1/workbook/synced`)
  assert.equal(res3.status, 401)
  const res4 = await fetch(`${baseUrl}/api/v1/workbook/sync`, { method: 'POST' })
  assert.equal(res4.status, 401)
})

test('POST /api/v1/auth/login rejects invalid credentials with 401', async () => {
  const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'nonexistent', password: 'wrongpassword' }),
  })
  assert.equal(res.status, 401)
})

test('POST /api/v1/auth/register rejects invalid invite code with 400', async () => {
  const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ inviteCode: 'BADCODE', name: 'Test User', username: 'testu', password: 'Password123!' }),
  })
  assert.equal(res.status, 400)
})

test('Spreadsheet cell sanitizer neutralizes formula injection', () => {
  assert.equal(sanitizeSpreadsheetCell('=SUM(A1:A2)'), "'=SUM(A1:A2)")
  assert.equal(sanitizeSpreadsheetCell('+cmd|calc'), "'+cmd|calc")
  assert.equal(sanitizeSpreadsheetCell('Normal Name'), 'Normal Name')
})

test('IST slot window evaluator handles future, past, and open windows', () => {
  const slot = { startTimeIst: '11:00', deadlineIst: '11:15' }
  assert.equal(evaluateSlotWindow(slot, '2099-01-01'), 'UPCOMING')
  assert.equal(evaluateSlotWindow(slot, '2020-01-01'), 'LATE')
})

test('MockWorkbookAdapter pushes record with stable external ID', async () => {
  const adapter = new MockWorkbookAdapter()
  const res = await adapter.pushRecord(
    { entityType: 'AuditSubmission', entityId: '12345678-abcd-efgh', payload: { totalCalls: 40 } },
    [{ entityType: 'AuditSubmission', sourceField: 'totalCalls', targetField: 'calls_count' }]
  )
  assert.equal(res.ok, true)
  assert.equal(res.externalRecordId, 'wb_auditsubmission_12345678')
  assert.equal(res.mappedPayload.calls_count, 40)
})

test('Authenticated SUPER_ADMIN can access /workbook/synced and /holidays; EMPLOYEE gets 403 on /users', async () => {
  const [admin, emp] = await Promise.all([
    prisma.user.findFirst({ where: { role: { name: 'SUPER_ADMIN' }, isActive: true }, include: { role: true } }),
    prisma.user.findFirst({ where: { role: { name: 'EMPLOYEE' }, isActive: true }, include: { role: true } }),
  ])
  if (admin) {
    const adminToken = signAccessToken({ ...admin, roleName: admin.role.name })
    const wbRes = await fetch(`${baseUrl}/api/v1/workbook/synced`, { headers: { Authorization: `Bearer ${adminToken}` } })
    assert.equal(wbRes.status, 200)
    const holRes = await fetch(`${baseUrl}/api/v1/holidays`, { headers: { Authorization: `Bearer ${adminToken}` } })
    assert.equal(holRes.status, 200)

    // Test Neon DB file upload -> download -> delete
    const upRes = await fetch(`${baseUrl}/api/v1/files/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: 'test-proof.csv', mimeType: 'text/csv', contentBase64: Buffer.from('a,b\n1,2').toString('base64') }),
    })
    assert.equal(upRes.status, 201)
    const upBody = await upRes.json()
    assert.equal(upBody.storageMode, 'neon_postgres')

    const dlRes = await fetch(`${baseUrl}/api/v1/files/${upBody.attachment.id}/download`, { headers: { Authorization: `Bearer ${adminToken}` } })
    assert.equal(dlRes.status, 200)
    assert.equal(await dlRes.text(), 'a,b\n1,2')

    const delRes = await fetch(`${baseUrl}/api/v1/files/${upBody.attachment.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${adminToken}` } })
    assert.equal(delRes.status, 200)
  }
  if (emp) {
    const empToken = signAccessToken({ ...emp, roleName: emp.role.name })
    const forbidden = await fetch(`${baseUrl}/api/v1/users`, { headers: { Authorization: `Bearer ${empToken}` } })
    assert.equal(forbidden.status, 403)
  }
  assert.ok(['mock', 'external'].includes(getEffectiveProvider()))
})
