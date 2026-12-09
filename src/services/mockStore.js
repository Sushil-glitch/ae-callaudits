// Simulated Enterprise Mock Service Layer (API-ready)
// NOTE: Authentication, invitations, and automation rules are simulated client-side.
// No real passwords or secrets are stored in localStorage.

const STORE_KEY = 'af_enterprise_v1'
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
  return d.toISOString().slice(0, 10)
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
  const today = getDateOffset(0)
  const yesterday = getDateOffset(-1)
  const twoDaysAgo = getDateOffset(-2)

  const defaultSlots = [
    { id: 's1', label: '11:00 AM', deadline: '11:15 AM' },
    { id: 's2', label: '2:00 PM', deadline: '2:15 PM' },
    { id: 's3', label: '4:45 PM', deadline: '5:00 PM' },
    { id: 's4', label: '7:30 PM', deadline: '7:45 PM' },
  ]

  return {
    teams: [
      { id: 'team_alpha', name: 'Alpha Sales & Audit', managerId: 'usr_tejas', targetCalls: 160, targetConversion: 30 },
      { id: 'team_beta', name: 'Enterprise Support', managerId: 'usr_tejas', targetCalls: 120, targetConversion: 25 },
    ],
    users: [
      { id: 'usr_tejas', username: 'tejas', name: 'Tejas', email: 'tejas@auditflow.io', role: 'manager', teamId: 'team_alpha', avatarColor: '#7c3aed', status: 'active', title: 'Audit Manager' },
      { id: 'usr_sushil', username: 'sushil', name: 'Sushil', email: 'sushil@auditflow.io', role: 'employee', teamId: 'team_alpha', avatarColor: '#2563eb', status: 'active', title: 'Senior Call Auditor' },
      { id: 'usr_teja', username: 'teja', name: 'Teja', email: 'teja@auditflow.io', role: 'employee', teamId: 'team_alpha', avatarColor: '#ea580c', status: 'active', title: 'Call Auditor' },
      { id: 'usr_admin', username: 'admin', name: 'Admin', email: 'admin@auditflow.io', role: 'admin', teamId: 'team_alpha', avatarColor: '#0891b2', status: 'active', title: 'Super Admin' },
    ],
    invites: [
      { code: 'INV-EMP-2026', email: 'new.auditor@auditflow.io', role: 'employee', teamId: 'team_alpha', used: false, createdAt: today },
      { code: 'INV-MGR-2026', email: 'lead.audit@auditflow.io', role: 'manager', teamId: 'team_beta', used: false, createdAt: today },
    ],
    config: {
      companyName: 'AuditFlow Corp',
      dailyCallTarget: 160,
      minPickRate: 65,
      minConversionRate: 25,
      graceMinutes: 15,
      slots: defaultSlots,
      autoEscalateMissedSlots: 2,
    },
    audits: {
      [`usr_sushil_${today}`]: {
        userId: 'usr_sushil',
        date: today,
        slots: {
          s1: { status: 'submitted', data: { totalCalls: '45', answered: '32', converted: '12', unanswered: '8', ignored: '5', salesPoints: '6' }, missReason: '', missApproved: null, at: '11:12 AM' },
          s2: { status: 'submitted', data: { totalCalls: '38', answered: '28', converted: '9', unanswered: '6', ignored: '4', salesPoints: '4' }, missReason: '', missApproved: null, at: '2:10 PM' },
          s3: { status: 'pending', data: {}, missReason: '', missApproved: null, at: null },
          s4: { status: 'pending', data: {}, missReason: '', missApproved: null, at: null },
        },
      },
      [`usr_teja_${today}`]: {
        userId: 'usr_teja',
        date: today,
        slots: {
          s1: { status: 'submitted', data: { totalCalls: '52', answered: '40', converted: '15', unanswered: '7', ignored: '5', salesPoints: '8' }, missReason: '', missApproved: null, at: '11:08 AM' },
          s2: { status: 'missed', data: {}, missReason: 'Client meeting ran over schedule, could not complete audit in time.', missApproved: null, at: '2:20 PM' },
          s3: { status: 'pending', data: {}, missReason: '', missApproved: null, at: null },
          s4: { status: 'pending', data: {}, missReason: '', missApproved: null, at: null },
        },
      },
      [`usr_sushil_${yesterday}`]: {
        userId: 'usr_sushil',
        date: yesterday,
        slots: {
          s1: { status: 'submitted', data: { totalCalls: '42', answered: '30', converted: '10', unanswered: '8', ignored: '4', salesPoints: '5' }, missReason: '', missApproved: null, at: '11:10 AM' },
          s2: { status: 'submitted', data: { totalCalls: '40', answered: '29', converted: '11', unanswered: '7', ignored: '4', salesPoints: '6' }, missReason: '', missApproved: null, at: '2:09 PM' },
          s3: { status: 'submitted', data: { totalCalls: '44', answered: '33', converted: '12', unanswered: '6', ignored: '5', salesPoints: '7' }, missReason: '', missApproved: null, at: '4:55 PM' },
          s4: { status: 'submitted', data: { totalCalls: '36', answered: '26', converted: '8', unanswered: '6', ignored: '4', salesPoints: '4' }, missReason: '', missApproved: null, at: '7:40 PM' },
        },
      },
      [`usr_teja_${yesterday}`]: {
        userId: 'usr_teja',
        date: yesterday,
        slots: {
          s1: { status: 'submitted', data: { totalCalls: '48', answered: '36', converted: '14', unanswered: '8', ignored: '4', salesPoints: '7' }, missReason: '', missApproved: null, at: '11:05 AM' },
          s2: { status: 'submitted', data: { totalCalls: '41', answered: '31', converted: '10', unanswered: '6', ignored: '4', salesPoints: '5' }, missReason: '', missApproved: null, at: '2:12 PM' },
          s3: { status: 'submitted', data: { totalCalls: '39', answered: '28', converted: '9', unanswered: '7', ignored: '4', salesPoints: '5' }, missReason: '', missApproved: null, at: '4:50 PM' },
          s4: { status: 'missed', data: {}, missReason: 'System VPN outage at 7:20 PM', missApproved: true, at: '7:50 PM' },
        },
      },
      [`usr_sushil_${twoDaysAgo}`]: {
        userId: 'usr_sushil',
        date: twoDaysAgo,
        slots: {
          s1: { status: 'submitted', data: { totalCalls: '39', answered: '27', converted: '8', unanswered: '8', ignored: '4', salesPoints: '4' }, missReason: '', missApproved: null, at: '11:14 AM' },
          s2: { status: 'submitted', data: { totalCalls: '41', answered: '31', converted: '10', unanswered: '6', ignored: '4', salesPoints: '5' }, missReason: '', missApproved: null, at: '2:08 PM' },
          s3: { status: 'submitted', data: { totalCalls: '37', answered: '26', converted: '9', unanswered: '7', ignored: '4', salesPoints: '5' }, missReason: '', missApproved: null, at: '4:52 PM' },
          s4: { status: 'submitted', data: { totalCalls: '35', answered: '25', converted: '7', unanswered: '6', ignored: '4', salesPoints: '3' }, missReason: '', missApproved: null, at: '7:39 PM' },
        },
      },
    },
    followups: [
      { id: 'fu_1', userId: 'usr_sushil', date: today, contact: 'Ramesh Kumar', phone: '+91 98201 44102', notes: 'Interested in premium plan, call back at 5 PM', status: 'Pending', at: '11:30 AM' },
      { id: 'fu_2', userId: 'usr_sushil', date: today, contact: 'Priya Sharma', phone: '+91 98112 33091', notes: 'Requested brochure via email', status: 'Completed', at: '2:15 PM' },
      { id: 'fu_3', userId: 'usr_sushil', date: today, contact: 'Vikram Singh', phone: '+91 97650 11822', notes: 'Will discuss with partner, follow up tomorrow', status: 'Pending', at: '2:40 PM' },
      { id: 'fu_4', userId: 'usr_teja', date: today, contact: 'Anil Mehta', phone: '+91 99204 88120', notes: 'Wants demo next week', status: 'Pending', at: '11:20 AM' },
      { id: 'fu_5', userId: 'usr_teja', date: today, contact: 'Sunita Reddy', phone: '+91 98490 55210', notes: 'Signed up for trial', status: 'Completed', at: '11:45 AM' },
    ],
    tasks: [
      { id: 'tsk_1', assigneeId: 'usr_sushil', assignedBy: 'usr_tejas', title: 'Re-audit 5 unanswered enterprise leads', priority: 'High', dueDate: today, status: 'Pending', createdAt: '10:30 AM' },
      { id: 'tsk_2', assigneeId: 'usr_teja', assignedBy: 'usr_tejas', title: 'Update Q4 conversion script notes', priority: 'Medium', dueDate: today, status: 'In Progress', createdAt: '11:00 AM' },
    ],
    correctionRequests: [
      { id: 'cor_1', userId: 'usr_teja', date: today, slotId: 's2', reason: 'Updated call count after CRM sync delay', proposedCalls: 34, status: 'Pending', createdAt: '2:30 PM', reviewedBy: null },
    ],
    escalations: [],
    announcements: [
      { id: 'ann_1', authorId: 'usr_tejas', title: 'Daily 4:45 PM Slot Reminder', body: 'Please ensure all CRM notes are logged before submitting the 4:45 PM audit slot.', audience: 'all', createdAt: `${today} 10:00 AM` },
    ],
    notifications: [
      { id: 'ntf_1', userId: 'usr_sushil', title: 'New Task Assigned', message: 'Tejas assigned: Re-audit 5 unanswered enterprise leads', type: 'info', read: false, at: '10:30 AM' },
      { id: 'ntf_2', userId: 'usr_tejas', title: 'Missed Slot Approval Needed', message: 'Teja submitted a missed slot reason for 2:00 PM.', type: 'warning', read: false, at: '2:20 PM' },
    ],
    automations: [
      { id: 'aut_1', name: 'Auto-Remind Pending Slots', trigger: '10 mins before slot deadline', action: 'Send in-app notification to employee', enabled: true },
      { id: 'aut_2', name: 'Escalate Repeated Misses', trigger: '2+ unapproved missed slots in a day', action: 'Flag employee for Manager & Admin review', enabled: true },
      { id: 'aut_3', name: 'Daily EOD Digest', trigger: '8:00 PM Daily', action: 'Generate simulated summary report for Managers', enabled: false },
    ],
    activityLogs: [
      { id: 'log_1', actorName: 'System', role: 'admin', action: 'Initialized AuditFlow Enterprise Demo Workspace', timestamp: `${today} 09:00 AM` },
      { id: 'log_2', actorName: 'Teja', role: 'employee', action: 'Submitted 11:00 AM audit slot (52 calls)', timestamp: `${today} 11:08 AM` },
      { id: 'log_3', actorName: 'Sushil', role: 'employee', action: 'Submitted 11:00 AM audit slot (45 calls)', timestamp: `${today} 11:12 AM` },
    ],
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
