const { PrismaClient } = require('@prisma/client')
const bcrypt = require('bcryptjs')
const crypto = require('crypto')

const prisma = new PrismaClient()

async function main() {
  // 1. Roles
  const roleDefs = [
    { name: 'EMPLOYEE', description: 'Call Auditor — own records and assigned tasks' },
    { name: 'MANAGER', description: 'Team Manager — assigned teams and approvals' },
    { name: 'SUPER_ADMIN', description: 'Organization-wide administrator' },
  ]
  for (const r of roleDefs) {
    await prisma.role.upsert({
      where: { name: r.name },
      update: { description: r.description },
      create: r,
    })
  }

  // 2. Permissions
  const permCodes = [
    'audit:submit', 'audit:read_own', 'audit:read_team', 'audit:read_all',
    'approval:review', 'task:assign', 'task:update_own', 'followup:manage',
    'escalation:create', 'escalation:resolve', 'user:manage', 'team:manage',
    'config:manage', 'workbook:manage', 'automation:manage', 'report:export',
  ]
  for (const code of permCodes) {
    await prisma.permission.upsert({
      where: { code },
      update: {},
      create: { code, description: code.replace(':', ' ') },
    })
  }

  // 3. Organization Settings & Default 4 IST Audit Slots
  await prisma.organizationSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      companyName: 'AuditFlow Corp',
      timezone: 'Asia/Kolkata',
      digestTimeIst: '20:00',
      graceMinutes: 15,
      autoEscalateCnt: 2,
    },
  })

  const slots = [
    { code: 's1', label: '11:00 AM', startTimeIst: '11:00', deadlineIst: '11:15', windowMinutes: 15, sortOrder: 1 },
    { code: 's2', label: '02:00 PM', startTimeIst: '14:00', deadlineIst: '14:15', windowMinutes: 15, sortOrder: 2 },
    { code: 's3', label: '04:45 PM', startTimeIst: '16:45', deadlineIst: '17:00', windowMinutes: 15, sortOrder: 3 },
    { code: 's4', label: '07:30 PM', startTimeIst: '19:30', deadlineIst: '19:45', windowMinutes: 15, sortOrder: 4 },
  ]
  for (const s of slots) {
    await prisma.auditSlot.upsert({
      where: { code: s.code },
      update: {},
      create: s,
    })
  }

  // 4. Default KPI Configuration & Mock Workbook Connection
  await prisma.kpiConfiguration.upsert({
    where: { name: 'Default Organization KPI' },
    update: {},
    create: { name: 'Default Organization KPI', dailyCallTarget: 160, minPickRate: 65, minConversionRate: 25, weights: {} },
  })

  const existingWb = await prisma.workbookConnection.findFirst()
  if (!existingWb) {
    await prisma.workbookConnection.create({
      data: { provider: process.env.WORKBOOK_PROVIDER || 'mock', isEnabled: true, healthStatus: 'healthy' },
    })
  }

  // 5. Development-only initial Super Admin (never predictable passwords in prod)
  if (process.env.NODE_ENV !== 'production') {
    const adminRole = await prisma.role.findUnique({ where: { name: 'SUPER_ADMIN' } })
    const existingAdmin = await prisma.user.findUnique({ where: { username: 'admin' } })
    if (!existingAdmin && adminRole) {
      const devPassword = process.env.SEED_ADMIN_PASSWORD || crypto.randomBytes(12).toString('base64url')
      const hash = await bcrypt.hash(devPassword, 12)
      await prisma.user.create({
        data: {
          username: 'admin',
          name: 'Super Admin',
          email: 'admin@auditflow.local',
          passwordHash: hash,
          roleId: adminRole.id,
          avatarColor: '#0891B2',
          title: 'Super Admin',
        },
      })
      if (!process.env.SEED_ADMIN_PASSWORD) {
        console.log(`[DEV SEED] Created initial 'admin' user with generated password: ${devPassword}`)
      }
    }
  }

  console.log('[PRISMA SEED] Completed successfully.')
}

main()
  .catch(e => {
    console.error('[PRISMA SEED] Failed:', e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
