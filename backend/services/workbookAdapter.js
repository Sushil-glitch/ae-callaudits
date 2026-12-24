const bcrypt = require('bcryptjs')
const crypto = require('crypto')
const prisma = require('../lib/prisma')
const { getIstDateString, getIstMinutesOfDay } = require('../utils/time')

function isRealWorkbookEmail(email) {
  if (!email || typeof email !== 'string') return false
  const e = email.trim().toLowerCase()
  if (!e || !e.includes('@')) return false
  if (e.endsWith('@workbook.test') || e.endsWith('@invalid.local') || e.endsWith('@auditflow.local')) return false
  if (e.startsWith('deleted+')) return false
  const local = e.split('@')[0]
  if (/^(attacker|pending_user|suspended_|rejected_user|col_lock_|wb_collab_|auth_test_|share_owner_|candidate_|delta_owner_|sec_user)/.test(local)) {
    return false
  }
  return true
}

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

  async request(path, options = {}, attempt = 0) {
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        ...(options.headers || {}),
      },
    })
    if ((res.status === 429 || res.status === 503) && attempt < 1) {
      const retryAfterSec = Number(res.headers.get('retry-after')) || (res.status === 503 ? 3 : 2)
      await new Promise(r => setTimeout(r, Math.min(retryAfterSec, 4) * 1000))
      return this.request(path, options, attempt + 1)
    }
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      const errMsg = typeof data.error === 'string'
        ? data.error
        : (data.error?.message || data.message || `Workbook HTTP ${res.status}`)
      throw new Error(errMsg)
    }
    return data
  }

  async checkHealth() {
    const data = await this.request('/health')
    return { ok: Boolean(data.success && data.authenticated), provider: 'external', ...data }
  }

  async fetchUsers() {
    return this.request('/users?status=ALL')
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

  async fetchEodUser(identifier, date) {
    return this.request(`/eod/user/${encodeURIComponent(identifier)}?date=${encodeURIComponent(date)}`)
  }

  async fetchSalepointAttachments(date) {
    return this.request(`/salepoint/attachments?date=${encodeURIComponent(date)}`)
  }

  async fetchTasks() {
    return this.request('/tasks')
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

function getWorkbookCredentials() {
  const url = (process.env.WORKBOOK_API_URL || process.env.WORKBOOK_API_BASE_URL || '').trim()
  const token = (process.env.WORKBOOK_API_TOKEN || process.env.WORKBOOK_API_KEY || '').trim()
  return { url, token }
}

function getEffectiveProvider() {
  if (process.env.WORKBOOK_PROVIDER === 'mock') return 'mock'
  const { url, token } = getWorkbookCredentials()
  if (url && token) return 'external'
  return process.env.WORKBOOK_PROVIDER || 'mock'
}

function getWorkbookAdapter() {
  const provider = getEffectiveProvider()
  const { url, token } = getWorkbookCredentials()
  if (provider === 'external' && url && token) {
    return new ExternalWorkbookAdapter(url, token)
  }
  return new MockWorkbookAdapter()
}

async function ensureWorkbookConnectionSynced() {
  const activeProvider = getEffectiveProvider()
  const activeUrl = getWorkbookCredentials().url || null
  let conn = await prisma.workbookConnection.findFirst()
  if (!conn) {
    conn = await prisma.workbookConnection.create({
      data: { provider: activeProvider, endpointUrl: activeUrl, isEnabled: true, healthStatus: 'healthy' },
    })
  } else if (conn.provider !== activeProvider || conn.endpointUrl !== activeUrl) {
    conn = await prisma.workbookConnection.update({
      where: { id: conn.id },
      data: { provider: activeProvider, endpointUrl: activeUrl },
    })
  }
  return conn
}

function mapWorkbookRole(systemRole) {
  if (systemRole === 'ADMIN') return 'SUPER_ADMIN'
  if (systemRole === 'MANAGER') return 'MANAGER'
  return 'EMPLOYEE'
}

async function syncWorkbookDirectoryToOrg(wbUsers = [], wbTeams = []) {
  const roles = await prisma.role.findMany()
  const roleMap = Object.fromEntries(roles.map(r => [r.name, r.id]))
  const existingUsers = await prisma.user.findMany({ select: { id: true, email: true, username: true } })
  const userByEmail = new Map(existingUsers.map(u => [u.email.toLowerCase(), u]))
  const usedUsernames = new Set(existingUsers.map(u => u.username.toLowerCase()))

  // Random unguessable password hash for imported WorkBook users (never overwrites existing users' hashes)
  const placeholderHash = await bcrypt.hash(crypto.randomBytes(24).toString('base64url'), 10)

  const toActivate = []
  const toDeactivate = []
  const newUsersData = []
  for (const wu of wbUsers) {
    if (!isRealWorkbookEmail(wu.email)) continue
    const email = wu.email.trim().toLowerCase()
    const existing = userByEmail.get(email)
    if (existing) {
      if (wu.status === 'ACTIVE') toActivate.push(existing.id)
      else if (wu.status) toDeactivate.push(existing.id)
      continue
    }

    const baseName = email.split('@')[0].replace(/[^a-z0-9._-]/gi, '').toLowerCase() || 'wbuser'
    let candidate = baseName.slice(0, 40)
    let suffix = 1
    while (usedUsernames.has(candidate)) {
      candidate = `${baseName.slice(0, 32)}_${suffix++}`
    }
    usedUsernames.add(candidate)

    const roleName = mapWorkbookRole(wu.systemRole)
    const roleId = roleMap[roleName] || roleMap.EMPLOYEE
    newUsersData.push({
      username: candidate,
      name: (wu.name || candidate).trim(),
      email,
      passwordHash: placeholderHash,
      roleId,
      title: wu.title || (roleName === 'MANAGER' ? 'Audit Manager' : roleName === 'SUPER_ADMIN' ? 'Super Admin' : 'Call Auditor'),
      avatarColor: roleName === 'SUPER_ADMIN' ? '#0891B2' : roleName === 'MANAGER' ? '#7C3AED' : '#2563EB',
      isActive: wu.status === 'ACTIVE',
    })
  }

  if (newUsersData.length > 0) {
    await prisma.user.createMany({ data: newUsersData, skipDuplicates: true })
    const refreshedUsers = await prisma.user.findMany({ select: { id: true, email: true, username: true } })
    refreshedUsers.forEach(u => userByEmail.set(u.email.toLowerCase(), u))
  }
  if (toActivate.length > 0) {
    await prisma.user.updateMany({ where: { id: { in: toActivate }, isActive: false }, data: { isActive: true } })
  }
  if (toDeactivate.length > 0) {
    await prisma.user.updateMany({ where: { id: { in: toDeactivate }, isActive: true }, data: { isActive: false } })
  }

  // Sync Departments & Teams
  const existingDepts = await prisma.department.findMany({ where: { deletedAt: null } })
  const deptByName = new Map(existingDepts.map(d => [d.name.toLowerCase(), d]))
  const deptCodes = new Set(existingDepts.map(d => d.code.toUpperCase()))

  const existingTeams = await prisma.team.findMany({ where: { deletedAt: null } })
  const teamByName = new Map(existingTeams.map(t => [t.name.toLowerCase(), t]))
  const fallbackManager = await prisma.user.findFirst({
    where: { isActive: true, deletedAt: null, role: { name: 'MANAGER' } },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
  })

  let teamsCreated = 0
  const pendingMemberships = []

  for (const wt of wbTeams) {
    if (!wt.name) continue
    let departmentId = null
    if (wt.department) {
      const deptKey = wt.department.trim().toLowerCase()
      let dept = deptByName.get(deptKey)
      if (!dept) {
        let code = (wt.code || wt.department.replace(/[^a-z0-9]/gi, '').slice(0, 6) || 'DEPT').toUpperCase()
        let idx = 1
        while (deptCodes.has(code)) {
          code = `${code.slice(0, 4)}${idx++}`
        }
        deptCodes.add(code)
        dept = await prisma.department.create({ data: { name: wt.department.trim(), code } })
        deptByName.set(deptKey, dept)
      }
      departmentId = dept.id
    }

    const leaderMember = (wt.members || []).find(m =>
      isRealWorkbookEmail(m.user?.email) && (m.teamRole === 'Leader' || m.user?.systemRole === 'MANAGER')
    )
    const leaderUser = leaderMember ? userByEmail.get(leaderMember.user.email.trim().toLowerCase()) : null

    const teamKey = wt.name.trim().toLowerCase()
    const resolvedManagerId = leaderUser?.id || fallbackManager?.id || null
    let team = teamByName.get(teamKey)
    if (!team) {
      team = await prisma.team.create({
        data: {
          name: wt.name.trim(),
          departmentId,
          managerId: resolvedManagerId,
        },
      })
      teamByName.set(teamKey, team)
      teamsCreated++
    } else if ((!team.departmentId && departmentId) || (!team.managerId && resolvedManagerId)) {
      team = await prisma.team.update({
        where: { id: team.id },
        data: {
          ...(!team.departmentId && departmentId ? { departmentId } : {}),
          ...(!team.managerId && resolvedManagerId ? { managerId: resolvedManagerId } : {}),
        },
      })
    }

    for (const m of wt.members || []) {
      if (!isRealWorkbookEmail(m.user?.email)) continue
      const memberUser = userByEmail.get(m.user.email.trim().toLowerCase())
      if (memberUser) {
        pendingMemberships.push({ teamId: team.id, userId: memberUser.id })
      }
    }
  }

  let membershipsAdded = 0
  if (pendingMemberships.length > 0) {
    const res = await prisma.teamMember.createMany({ data: pendingMemberships, skipDuplicates: true })
    membershipsAdded = res.count || 0
  }

  return { usersCreated: newUsersData.length, teamsCreated, membershipsAdded }
}

async function syncWorkbookTasksToOrg(realTasks = []) {
  if (!Array.isArray(realTasks) || realTasks.length === 0) return { tasksImported: 0 }

  const [users, fallbackAssigner, existingExtTasks] = await Promise.all([
    prisma.user.findMany({ where: { isActive: true, deletedAt: null }, select: { id: true, email: true, name: true } }),
    prisma.user.findFirst({
      where: { isActive: true, deletedAt: null, role: { name: { in: ['MANAGER', 'SUPER_ADMIN'] } } },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.task.findMany({
      where: { externalRecordId: { not: null } },
      select: { externalRecordId: true },
    }),
  ])
  if (!fallbackAssigner) return { tasksImported: 0 }

  const userByEmail = new Map()
  const userByName = new Map()
  users.forEach(u => {
    if (u.email) userByEmail.set(u.email.trim().toLowerCase(), u)
    if (u.name) userByName.set(u.name.trim().toLowerCase(), u)
  })
  const existingIds = new Set(existingExtTasks.map(t => t.externalRecordId))
  const todayIst = getIstDateString()

  const toCreate = []
  for (const wt of realTasks) {
    if (!wt?.id) continue
    const extId = `wb_task_${wt.id}`
    if (existingIds.has(extId)) continue

    const target = wt.assignedTo || wt.assignee || wt.user || {}
    const emailKey = (target.email || wt.assigneeEmail || '').trim().toLowerCase()
    const nameKey = (target.name || wt.assigneeName || '').trim().toLowerCase()
    const assignee = (emailKey && userByEmail.get(emailKey)) || (nameKey && userByName.get(nameKey))
    if (!assignee) continue

    const rawPri = String(wt.priority || 'Medium').toLowerCase()
    const priority = rawPri.includes('high') ? 'High' : rawPri.includes('low') ? 'Low' : 'Medium'
    const rawStatus = String(wt.status || 'Pending').toUpperCase()
    const status = rawStatus === 'COMPLETED' || rawStatus === 'DONE'
      ? 'Completed'
      : rawStatus === 'IN_PROGRESS' || rawStatus === 'IN PROGRESS'
        ? 'In Progress'
        : 'Pending'

    toCreate.push({
      assigneeId: assignee.id,
      assignerId: fallbackAssigner.id,
      title: String(wt.title || wt.name || 'WorkBook Task').slice(0, 200),
      description: wt.description ? String(wt.description).slice(0, 1000) : null,
      priority,
      dueDate: wt.dueDate ? String(wt.dueDate).slice(0, 10) : todayIst,
      status,
      externalRecordId: extId,
    })
    existingIds.add(extId)
  }

  if (toCreate.length === 0) return { tasksImported: 0 }
  const created = await prisma.task.createMany({ data: toCreate, skipDuplicates: true })
  return { tasksImported: created.count || 0 }
}

async function syncAllFromWorkbook(dateInput = null, syncedBy = 'System', io = null) {
  const date = dateInput || getIstDateString()
  const conn = await ensureWorkbookConnectionSynced()
  const adapter = getWorkbookAdapter()

  if (!adapter.fetchUsers) {
    const emptySnapshot = await prisma.workbookSyncSnapshot.upsert({
      where: { syncDate: date },
      update: { syncedBy, syncedAt: new Date() },
      create: { syncDate: date, syncedBy, counts: { provider: 'mock' } },
    })
    return { snapshot: emptySnapshot, orgSync: { usersCreated: 0, teamsCreated: 0, membershipsAdded: 0 } }
  }

  const existing = await prisma.workbookSyncSnapshot.findUnique({ where: { syncDate: date } })
  if (existing?.syncedAt && Date.now() - new Date(existing.syncedAt).getTime() < 45 * 1000 && existing.counts?.provider === 'external') {
    return { snapshot: existing, orgSync: { usersCreated: 0, teamsCreated: 0, membershipsAdded: 0 }, cached: true }
  }

  const batch1 = await Promise.allSettled([adapter.fetchUsers(), adapter.fetchTeams()])
  const batch2 = await Promise.allSettled([adapter.fetchWorkbooks(), adapter.fetchSalepoint(date), adapter.fetchReports(date, true)])
  const batch3 = await Promise.allSettled([
    adapter.fetchEod(date),
    adapter.fetchTasks(),
    adapter.fetchSalepointAttachments ? adapter.fetchSalepointAttachments(date) : Promise.resolve(null),
  ])
  const settled = [...batch1, ...batch2, ...batch3]

  const allFailed = settled.every(r => r.status === 'rejected')
  if (allFailed) {
    if (existing) {
      return { snapshot: existing, orgSync: { usersCreated: 0, teamsCreated: 0, membershipsAdded: 0 }, cached: true, rateLimited: true }
    }
    throw new Error(settled[0].reason?.message || 'WorkBook API rate limit or network error')
  }

  const usersRes = settled[0].status === 'fulfilled' ? settled[0].value : null
  const teamsRes = settled[1].status === 'fulfilled' ? settled[1].value : null
  const workbooksRes = settled[2].status === 'fulfilled' ? settled[2].value : null
  const salepointRes = settled[3].status === 'fulfilled' ? settled[3].value : null
  const reportsRes = settled[4].status === 'fulfilled' ? settled[4].value : null
  const eodRes = settled[5].status === 'fulfilled' ? settled[5].value : null
  const tasksRes = settled[6].status === 'fulfilled' ? settled[6].value : null
  const spAttRes = settled[7]?.status === 'fulfilled' ? settled[7].value : null

  const rawUsers = usersRes?.data || existing?.users || []
  const rawTeams = teamsRes?.data || existing?.teams || []
  const rawWorkbooks = workbooksRes?.data || existing?.workbooks || []
  const rawTasks = tasksRes ? (tasksRes.data || []) : (existing?.tasks || [])
  const rawEod = eodRes ? (Array.isArray(eodRes.data) ? eodRes.data : []) : (existing?.eod || [])

  const realUsers = rawUsers.filter(u => isRealWorkbookEmail(u.email))
  const realTeams = rawTeams.map(t => ({
    ...t,
    members: (t.members || []).filter(m => isRealWorkbookEmail(m.user?.email)),
  }))
  const realWorkbooks = rawWorkbooks.filter(w => isRealWorkbookEmail(w.owner?.email))
  const realEodBase = rawEod.filter(e => isRealWorkbookEmail(e.email || e.user?.email))
  const realTasks = rawTasks.filter(t => !t.assignedTo?.email || isRealWorkbookEmail(t.assignedTo.email))

  // Enrich EOD rows that have uploaded files with per-user recordings/screenshots metadata
  const repDataPre = reportsRes ? (reportsRes.data || {}) : (existing?.reports || {})
  const repFilesByEmail = new Map()
  ;(repDataPre.rows || []).forEach(r => {
    const em = (r.user?.email || '').trim().toLowerCase()
    if (em) repFilesByEmail.set(em, Number(r.attachmentStats?.filesCount || 0) + Number(r.attachmentStats?.linksCount || 0))
  })
  const eodCandidates = realEodBase
    .filter(e => Number(e.filesUploaded || 0) > 0 || (repFilesByEmail.get((e.email || '').trim().toLowerCase()) || 0) > 0)
    .sort((a, b) => (repFilesByEmail.get((b.email || '').trim().toLowerCase()) || 0) - (repFilesByEmail.get((a.email || '').trim().toLowerCase()) || 0))
    .slice(0, 25)

  const eodDetailsByEmail = new Map()
  if (adapter.fetchEodUser && eodCandidates.length > 0) {
    for (let i = 0; i < eodCandidates.length; i += 3) {
      if (i > 0) await new Promise(r => setTimeout(r, 300))
      const batch = eodCandidates.slice(i, i + 3)
      const resList = await Promise.allSettled(batch.map(e => adapter.fetchEodUser(e.email || e.userId, date)))
      resList.forEach((r, idx) => {
        if (r.status !== 'fulfilled') return
        const d = r.value?.data || {}
        const emailKey = (batch[idx].email || d.user?.email || '').trim().toLowerCase()
        const allFiles = []
        const seenFileKeys = new Set()
        const pushFile = (f) => {
          if (!f || typeof f !== 'object') return
          const fName = String(f.originalName || f.fileName || f.name || f.assetId || '').trim()
          const fKey = (f.fileObjectId || f.assetId || fName).toLowerCase()
          if (fKey && seenFileKeys.has(fKey)) return
          if (fKey) seenFileKeys.add(fKey)
          allFiles.push(f)
        }
        const linkSet = new Set()
        const pushLink = (l) => {
          const u = typeof l === 'string' ? l.trim() : String(l?.downloadUrl || l?.signedUrl || l?.url || l?.href || '').trim()
          if (u && /^https?:\/\//i.test(u)) linkSet.add(u)
        }
        ;(d.uploadedFiles || []).forEach(f => { pushFile(f); pushLink(f) })
        ;(d.userReport?.tasksData || []).forEach(td => {
          ;(td.externalFiles || []).forEach(f => { pushFile(f); pushLink(f) })
          ;(td.links || []).forEach(pushLink)
        })
        ;(d.userReport?.externalFiles || []).forEach(f => { pushFile(f); pushLink(f) })
        ;(d.userReport?.links || []).forEach(pushLink)
        ;(d.userReport?.attachments || []).forEach(att => { pushFile(att); pushLink(att) })
        ;(d.externalFiles || []).forEach(f => { pushFile(f); pushLink(f) })
        ;(d.attachments || []).forEach(f => { pushFile(f); pushLink(f) })
        ;(d.salepointAttachments || []).forEach(f => { pushFile(f); pushLink(f) })
        ;(d.files || []).forEach(f => { pushFile(f); pushLink(f) })
        ;(d.links || []).forEach(pushLink)
        ;(d.checklistProofs || []).forEach(cp => {
          if (cp?.assetId || cp?.originalName) pushFile(cp)
          pushLink(cp)
        })
        const allLinks = Array.from(linkSet)
        const recordings = []
        const screenshots = []
        const otherFiles = []
        allFiles.forEach(f => {
          const name = String(f.originalName || f.fileName || f.name || f.assetId || 'file')
          const mime = String(f.mimeType || '').toLowerCase()
          const downloadUrl = String(f.downloadUrl || f.signedUrl || f.url || '').trim() || null
          const item = { assetId: f.assetId || f.fileObjectId || null, fileObjectId: f.fileObjectId || null, name, mimeType: mime, sizeBytes: f.sizeBytes || 0, ...(downloadUrl ? { downloadUrl } : {}) }
          if (mime.startsWith('audio/') || mime.startsWith('video/') || /\.(mp3|wav|m4a|ogg|aac|webm)$/i.test(name) || /voice|record|audio/i.test(name)) {
            recordings.push(item)
          } else if (mime.startsWith('image/') || /\.(png|jpg|jpeg|webp|gif)$/i.test(name) || /screen|shot|snap|img/i.test(name)) {
            screenshots.push(item)
          } else {
            otherFiles.push(item)
          }
        })
        if (emailKey) {
          eodDetailsByEmail.set(emailKey, { recordings, screenshots, otherFiles, links: allLinks })
        }
      })
    }
  }

  // Merge bulk /salepoint/attachments byUser files (with public signed downloadUrl)
  const spAttByUser = Array.isArray(spAttRes?.byUser) ? spAttRes.byUser : (Array.isArray(spAttRes?.data?.byUser) ? spAttRes.data.byUser : [])
  spAttByUser.forEach(entry => {
    const emailKey = String(entry?.email || '').trim().toLowerCase()
    if (!emailKey || !isRealWorkbookEmail(emailKey)) return
    const cur = eodDetailsByEmail.get(emailKey) || { recordings: [], screenshots: [], otherFiles: [], links: [] }
    const seenKeys = new Set()
    ;[...cur.recordings, ...cur.screenshots, ...cur.otherFiles].forEach(f => {
      if (f.fileObjectId) seenKeys.add(String(f.fileObjectId).toLowerCase())
      if (f.assetId) seenKeys.add(String(f.assetId).toLowerCase())
      if (f.name) seenKeys.add(String(f.name).toLowerCase())
    })
    const linkSet = new Set(cur.links || [])
    ;(entry.files || []).forEach(f => {
      if (!f || typeof f !== 'object') return
      const name = String(f.originalName || f.fileName || f.name || f.assetId || 'file')
      const key = String(f.fileObjectId || f.assetId || name).toLowerCase()
      const altKey = String(f.assetId || '').toLowerCase()
      const dl = String(f.downloadUrl || f.signedUrl || f.url || '').trim() || null
      if (dl && /^https?:\/\//i.test(dl)) linkSet.add(dl)
      if (seenKeys.has(key) || (altKey && seenKeys.has(altKey))) return
      seenKeys.add(key)
      if (altKey) seenKeys.add(altKey)
      const mime = String(f.mimeType || '').toLowerCase()
      const item = { assetId: f.assetId || f.fileObjectId || null, fileObjectId: f.fileObjectId || null, name, mimeType: mime, sizeBytes: f.sizeBytes || 0, ...(dl ? { downloadUrl: dl } : {}) }
      if (mime.startsWith('audio/') || mime.startsWith('video/') || /\.(mp3|wav|m4a|ogg|aac|webm|mp4)$/i.test(name) || /voice|record|audio/i.test(name)) {
        cur.recordings.push(item)
      } else if (mime.startsWith('image/') || /\.(png|jpg|jpeg|webp|gif)$/i.test(name) || /screen|shot|snap|img/i.test(name)) {
        cur.screenshots.push(item)
      } else {
        cur.otherFiles.push(item)
      }
    })
    cur.links = Array.from(linkSet)
    eodDetailsByEmail.set(emailKey, cur)
  })

  const realEod = realEodBase.map(e => {
    const emailKey = (e.email || e.user?.email || '').trim().toLowerCase()
    const extra = eodDetailsByEmail.get(emailKey)
    return extra ? { ...e, ...extra } : e
  })

  const spData = salepointRes ? (salepointRes.data || salepointRes || {}) : (existing?.salepoint || {})
  const prevRowsByEmail = new Map()
  ;(existing?.salepoint?.rows || []).forEach(pr => {
    if (pr.user?.email) prevRowsByEmail.set(pr.user.email.trim().toLowerCase(), pr)
  })
  const isTodayIst = date === getIstDateString()
  const nowMin = getIstMinutesOfDay()

function distributePickedByIntervals(picked, intervals = {}) {
  const keys = ['slot1100', 'slot1240', 'slot1640', 'slot1900']
  const weights = keys.map(k => Math.max(0, Number(intervals[k] || 0)))
  const totalWeight = weights.reduce((s, w) => s + w, 0)
  if (picked <= 0 || totalWeight <= 0) {
    return { slot1100: 0, slot1240: 0, slot1640: 0, slot1900: 0 }
  }
  const exact = weights.map(w => (picked * w) / totalWeight)
  const floors = exact.map(v => Math.floor(v))
  let remainder = picked - floors.reduce((s, v) => s + v, 0)
  const order = exact.map((v, i) => ({ i, frac: v - floors[i] })).sort((a, b) => b.frac - a.frac)
  for (let k = 0; k < order.length && remainder > 0; k++) {
    floors[order[k].i] += 1
    remainder--
  }
  return {
    slot1100: floors[0],
    slot1240: floors[1],
    slot1640: floors[2],
    slot1900: floors[3],
  }
}

  const spRows = (spData.rows || [])
    .filter(r => isRealWorkbookEmail(r.user?.email))
    .map(r => {
      if (r.pickedIntervals || r.answeredIntervals) return r
      const emailKey = r.user.email.trim().toLowerCase()
      const prev = prevRowsByEmail.get(emailKey)
      const cp = { ...(prev?.pickedCheckpoints || {}) }
      const picked = Number(r.pickedCount ?? Math.max(0, Number(r.totalAttempted || 0) - Number(r.notPicked || 0)))
      const iv = r.intervals || {}

      if (Number(iv.slot1100 || 0) === 0) cp.at1100 = 0
      if (Number(iv.slot1240 || 0) === 0 && cp.at1100 !== undefined) cp.at1240 = cp.at1100
      if (Number(iv.slot1640 || 0) === 0 && cp.at1240 !== undefined) cp.at1640 = cp.at1240

      if (isTodayIst) {
        if (nowMin <= 11 * 60 + 5) cp.at1100 = picked
        else if (nowMin <= 12 * 60 + 45) cp.at1240 = picked
        else if (nowMin <= 16 * 60 + 45) cp.at1640 = picked
        else if (nowMin <= 19 * 60 + 5) cp.at1900 = picked
      }

      const need1100 = Number(iv.slot1100 || 0) > 0 && cp.at1100 === undefined
      const need1240 = isTodayIst && nowMin > 12 * 60 + 45 && Number(iv.slot1240 || 0) > 0 && cp.at1240 === undefined
      const need1640 = isTodayIst && nowMin > 16 * 60 + 45 && Number(iv.slot1640 || 0) > 0 && cp.at1640 === undefined

      let pickedIntervals
      if (!need1100 && !need1240 && !need1640 && cp.at1100 !== undefined) {
        const s1100 = Math.min(picked, Math.max(0, cp.at1100 ?? 0))
        const rawC1240 = cp.at1240 ?? (isTodayIst && nowMin <= 12 * 60 + 45 ? picked : s1100)
        const c1240 = Math.min(picked, Math.max(s1100, rawC1240))
        const s1240 = c1240 - s1100
        const rawC1640 = cp.at1640 ?? (isTodayIst && nowMin <= 16 * 60 + 45 ? picked : c1240)
        const c1640 = Math.min(picked, Math.max(c1240, rawC1640))
        const s1640 = c1640 - c1240
        const rawC1900 = cp.at1900 ?? (isTodayIst && nowMin > 16 * 60 + 45 ? picked : c1640)
        const c1900 = Math.min(picked, Math.max(c1640, rawC1900))
        const s1900 = c1900 - c1640

        const missingActiveSlot =
          (Number(iv.slot1100 || 0) > 0 && s1100 === 0) ||
          (Number(iv.slot1240 || 0) > 0 && s1240 === 0) ||
          (Number(iv.slot1640 || 0) > 0 && s1640 === 0) ||
          (Number(iv.slot1900 || 0) > 0 && s1900 === 0)
        const sumMismatch = (s1100 + s1240 + s1640 + s1900) !== picked

        if (missingActiveSlot || sumMismatch) {
          pickedIntervals = distributePickedByIntervals(picked, iv)
        } else {
          pickedIntervals = { slot1100: s1100, slot1240: s1240, slot1640: s1640, slot1900: s1900 }
        }
      } else {
        pickedIntervals = distributePickedByIntervals(picked, iv)
      }

      return {
        ...r,
        pickedCheckpoints: cp,
        pickedIntervals,
      }
    })
  const salepoint = {
    date: spData.date || date,
    timezone: spData.timezone || 'Asia/Kolkata (IST)',
    checkpoints: spData.checkpoints || [],
    totals: spData.totals || {},
    rows: spRows,
  }

  const repData = reportsRes ? (reportsRes.data || {}) : (existing?.reports || {})
  const repRows = (repData.rows || []).filter(r => isRealWorkbookEmail(r.user?.email))
  const reports = {
    period: repData.period || 'day',
    date: repData.date || date,
    summary: repData.summary || {},
    rows: repRows,
  }

  const orgSync = await syncWorkbookDirectoryToOrg(realUsers, realTeams)
  const taskSync = await syncWorkbookTasksToOrg(realTasks)

  const salepointAnswered = spRows.reduce((sum, r) => {
    const att = Number(r.totalAttempted ?? r.cumulative?.totalSinceMorning ?? 0)
    const picked = r.pickedCount ?? Math.max(0, att - Number(r.notPicked ?? 0))
    return sum + Number(picked || 0)
  }, 0)

  const counts = {
    provider: 'external',
    usersCount: realUsers.length,
    totalWorkbookUsers: rawUsers.length,
    teamsCount: realTeams.length,
    workbooksCount: realWorkbooks.length,
    totalWorkbooks: rawWorkbooks.length,
    tasksCount: realTasks.length,
    eodCount: realEod.length,
    reportsSubmitted: repRows.filter(r => r.status && r.status !== 'NOT_SUBMITTED').length,
    salepointTotalCalls: salepoint.totals?.totalAttempted ?? salepoint.totals?.totalSinceMorning ?? 0,
    salepointAttempted: salepoint.totals?.totalAttempted ?? salepoint.totals?.totalSinceMorning ?? 0,
    salepointAnswered,
    salepointConverted: salepoint.totals?.convertedCount ?? 0,
    salepointActiveUsers: spRows.filter(r => (r.totalAttempted || 0) > 0 || (r.cumulative?.totalSinceMorning || 0) > 0).length,
    ...orgSync,
    ...taskSync,
  }

  const snapshot = await prisma.workbookSyncSnapshot.upsert({
    where: { syncDate: date },
    update: {
      users: realUsers,
      teams: realTeams,
      workbooks: realWorkbooks,
      salepoint,
      reports,
      eod: realEod,
      tasks: realTasks,
      counts,
      syncedBy,
      syncedAt: new Date(),
    },
    create: {
      syncDate: date,
      users: realUsers,
      teams: realTeams,
      workbooks: realWorkbooks,
      salepoint,
      reports,
      eod: realEod,
      tasks: realTasks,
      counts,
      syncedBy,
    },
  })

  await prisma.workbookConnection.update({
    where: { id: conn.id },
    data: { provider: 'external', endpointUrl: process.env.WORKBOOK_API_URL || null, healthStatus: 'healthy', lastSyncedAt: new Date() },
  })

  if (io) {
    io.emit('workbook:synced', { date, counts, at: new Date().toISOString() })
  }

  return { snapshot, orgSync }
}

async function processPendingOutbox(io = null) {
  const conn = await ensureWorkbookConnectionSynced()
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
          data: {
            outboxId: item.id,
            status: 'SYNCED',
            message: res.note ? `${res.note} (${res.externalRecordId})` : `Synced to ${conn.provider} (${res.externalRecordId})`,
          },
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

module.exports = {
  isRealWorkbookEmail,
  getEffectiveProvider,
  getWorkbookAdapter,
  ensureWorkbookConnectionSynced,
  syncAllFromWorkbook,
  processPendingOutbox,
  MockWorkbookAdapter,
  ExternalWorkbookAdapter,
}
