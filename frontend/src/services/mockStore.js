// Simulated Enterprise Mock Service Layer (API-ready)
// NOTE: Authentication, invitations, and automation rules are simulated client-side.
// No real passwords or secrets are stored in localStorage.

const STORE_KEY = 'af_enterprise_clean_v1'
const SESSION_KEY = 'af_session_v1'

// In-memory simulated credential store (never persisted to localStorage)
const SIMULATED_PASSWORDS = {
  tejas: 'manager123',
  sushil: 'emp123',
  teja: 'emp123',
  admin: 'admin123',
}

export function getDateOffset(daysOffset = 0) {
  const d = new Date()
  d.setDate(d.getDate() + daysOffset)
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
}

export function getNowTime() {
  return new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
}

export function normalizeRole(role) {
  if (role === 'superadmin') return 'admin'
  return role
}

function createEmptySlots(slotsConfig) {
  const slots = {}
  slotsConfig.forEach(s => {
    slots[s.id] = { status: 'pending', data: {}, missReason: '', missApproved: null, at: null }
  })
  return slots
}

function buildInitialState() {
  const defaultSlots = [
    { id: 's1', label: '11:00 AM', deadline: '11:15 AM' },
    { id: 's2', label: '2:00 PM', deadline: '2:15 PM' },
    { id: 's3', label: '4:45 PM', deadline: '5:00 PM' },
    { id: 's4', label: '7:30 PM', deadline: '7:45 PM' },
  ]

  return {
    teams: [],
    users: [
      { id: 'usr_tejas', username: 'tejas', name: 'Tejas', email: 'tejas@auditflow.io', role: 'manager', teamId: '', avatarColor: '#7c3aed', status: 'active', title: 'Audit Manager' },
      { id: 'usr_sushil', username: 'sushil', name: 'Sushil', email: 'sushil@auditflow.io', role: 'employee', teamId: '', avatarColor: '#2563eb', status: 'active', title: 'Call Auditor' },
      { id: 'usr_teja', username: 'teja', name: 'Teja', email: 'teja@auditflow.io', role: 'employee', teamId: '', avatarColor: '#ea580c', status: 'active', title: 'Call Auditor' },
      { id: 'usr_admin', username: 'admin', name: 'Admin', email: 'admin@auditflow.io', role: 'admin', teamId: '', avatarColor: '#0891b2', status: 'active', title: 'Super Admin' },
    ],
    invites: [],
    config: {
      companyName: 'AuditFlow Corp',
      dailyCallTarget: 160,
      minPickRate: 65,
      minConversionRate: 25,
      graceMinutes: 15,
      slots: defaultSlots,
      autoEscalateMissedSlots: 2,
    },
    audits: {},
    followups: [],
    tasks: [],
    correctionRequests: [],
    escalations: [],
    announcements: [],
    notifications: [],
    automations: [],
    activityLogs: [],
  }
}

export function readStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    if (!raw) {
      const init = buildInitialState()
      localStorage.setItem(STORE_KEY, JSON.stringify(init))
      return init
    }
    return JSON.parse(raw)
  } catch {
    const init = buildInitialState()
    localStorage.setItem(STORE_KEY, JSON.stringify(init))
    return init
  }
}

export function writeStore(next) {
  localStorage.setItem(STORE_KEY, JSON.stringify(next))
}

export function resetDemoStore() {
  const init = buildInitialState()
  writeStore(init)
  return init
}

export function readSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function writeSession(sessionUser) {
  if (!sessionUser) {
    localStorage.removeItem(SESSION_KEY)
    return
  }
  // Never store passwords or secrets in localStorage
  const safeSession = {
    id: sessionUser.id,
    username: sessionUser.username,
    name: sessionUser.name,
    email: sessionUser.email,
    role: normalizeRole(sessionUser.role),
    teamId: sessionUser.teamId,
    avatarColor: sessionUser.avatarColor,
    title: sessionUser.title,
  }
  localStorage.setItem(SESSION_KEY, JSON.stringify(safeSession))
}

export function authenticateMockUser(username, password) {
  const store = readStore()
  const uname = (username || '').trim().toLowerCase()
  const user = store.users.find(u => u.username.toLowerCase() === uname || u.email.toLowerCase() === uname)
  if (!user) return { success: false, error: 'Account not found.' }
  if (user.status !== 'active') return { success: false, error: 'Account is deactivated. Contact your Super Admin.' }
  const expected = SIMULATED_PASSWORDS[user.username.toLowerCase()]
  if (!expected || expected !== password) {
    return { success: false, error: 'Invalid username or password.' }
  }
  return { success: true, user: { ...user, role: normalizeRole(user.role) } }
}

export function registerWithInviteMock({ inviteCode, name, username, email, password }) {
  const store = readStore()
  const invite = store.invites.find(i => i.code.trim().toUpperCase() === (inviteCode || '').trim().toUpperCase() && !i.used)
  if (!invite) {
    return { success: false, error: 'Invalid or already used invitation code.' }
  }
  const uname = (username || '').trim().toLowerCase()
  if (store.users.some(u => u.username.toLowerCase() === uname)) {
    return { success: false, error: 'Username is already taken.' }
  }
  if (!password || password.length < 6) {
    return { success: false, error: 'Password must be at least 6 characters.' }
  }
  // Security: Role comes strictly from the invite (never self-assigned admin)
  const assignedRole = invite.role === 'manager' ? 'manager' : 'employee'
  const newUser = {
    id: `usr_${Date.now()}`,
    username: uname,
    name: name.trim(),
    email: (email || invite.email).trim(),
    role: assignedRole,
    teamId: invite.teamId || 'team_alpha',
    avatarColor: assignedRole === 'manager' ? '#7c3aed' : '#2563eb',
    status: 'active',
    title: assignedRole === 'manager' ? 'Audit Manager' : 'Call Auditor',
  }
  SIMULATED_PASSWORDS[uname] = password
  invite.used = true
  store.users.push(newUser)
  store.activityLogs.unshift({
    id: `log_${Date.now()}`,
    actorName: newUser.name,
    role: assignedRole,
    action: `Registered via invitation (${invite.code})`,
    timestamp: `${getDateOffset(0)} ${getNowTime()}`,
  })
  writeStore(store)
  return { success: true, user: newUser }
}

export function simulatePasswordReset(identifier, newPassword) {
  const store = readStore()
  const ident = (identifier || '').trim().toLowerCase()
  const user = store.users.find(u => u.username.toLowerCase() === ident || u.email.toLowerCase() === ident)
  if (!user) return { success: false, error: 'No matching account found.' }
  if (!newPassword || newPassword.length < 6) return { success: false, error: 'Password must be at least 6 characters.' }
  SIMULATED_PASSWORDS[user.username.toLowerCase()] = newPassword
  store.activityLogs.unshift({
    id: `log_${Date.now()}`,
    actorName: user.name,
    role: user.role,
    action: 'Completed simulated password reset',
    timestamp: `${getDateOffset(0)} ${getNowTime()}`,
  })
  writeStore(store)
  return { success: true }
}

export function ensureAuditRecord(store, userId, date = getDateOffset(0)) {
  const key = `${userId}_${date}`
  if (!store.audits[key]) {
    store.audits[key] = {
      userId,
      date,
      slots: createEmptySlots(store.config.slots),
    }
  }
  return store.audits[key]
}

export function exportCsv(filename, rows) {
  if (!rows || !rows.length) return
  const headers = Object.keys(rows[0])
  const csv = [
    headers.join(','),
    ...rows.map(row =>
      headers.map(h => `"${String(row[h] ?? '').replace(/"/g, '""')}"`).join(',')
    ),
  ].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', filename)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
