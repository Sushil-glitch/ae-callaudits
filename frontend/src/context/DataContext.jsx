import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react'
import { io } from 'socket.io-client'
import { apiFetch, getAccessToken } from '../services/api'
import { useAuth } from './AuthContext'
import { useToast } from './ToastContext'

const DataContext = createContext()

const EMPTY_STORE = {
  teams: [],
  users: [],
  invites: [],
  config: {
    companyName: 'AuditFlow Corp',
    dailyCallTarget: 160,
    minPickRate: 65,
    minConversionRate: 25,
    graceMinutes: 15,
    slots: [],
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
  workbook: { connection: null, outbox: [], logs: [], snapshot: null },
  myWorkbook: { date: null, syncedAt: null, checkpoints: [], salepoint: null, report: null, tasks: [], history: [] },
}

function getTodayIst() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
}

export function DataProvider({ children }) {
  const { user } = useAuth()
  const { addToast } = useToast()
  const [store, setStore] = useState(EMPTY_STORE)
  const [loading, setLoading] = useState(false)
  const [version, setVersion] = useState(0)
  const syncInFlightRef = useRef(null)
  const hasLoadedRef = useRef(false)
  const lastSyncAtRef = useRef(0)

  const syncFromApi = useCallback(async () => {
    if (!user || !getAccessToken()) {
      hasLoadedRef.current = false
      lastSyncAtRef.current = 0
      setStore(EMPTY_STORE)
      return
    }
    if (syncInFlightRef.current) return syncInFlightRef.current
    if (!hasLoadedRef.current) setLoading(true)
    const run = (async () => {
      try {
      const today = getTodayIst()
      const [settingsRes, slotsRes, auditsRes, followupsRes, tasksRes, notifRes, annRes, teamsRes, approvalsRes, myWbRes] = await Promise.all([
        apiFetch('/settings'),
        apiFetch(`/audit-slots?date=${today}`),
        apiFetch('/audits?pageSize=100'),
        apiFetch('/followups'),
        apiFetch('/tasks'),
        apiFetch('/notifications'),
        apiFetch('/announcements'),
        apiFetch('/teams'),
        apiFetch('/approvals'),
        apiFetch(`/workbook/my?date=${today}`).catch(() => null),
      ])

      const extra = { approvals: approvalsRes.approvals || [] }
      if (user.role === 'manager' || user.role === 'admin') {
        const [usersRes, escRes, logsRes, wbRes] = await Promise.all([
          apiFetch('/users'),
          apiFetch('/escalations'),
          apiFetch('/activity-logs?limit=100'),
          apiFetch('/workbook'),
        ])
        extra.users = usersRes.users || []
        extra.escalations = escRes.escalations || []
        extra.activityLogs = logsRes.logs || []
        extra.workbook = wbRes
      }
      if (user.role === 'admin') {
        const [invRes, autoRes] = await Promise.all([
          apiFetch('/users/invitations'),
          apiFetch('/automation'),
        ])
        extra.invites = invRes.invitations || []
        extra.automations = autoRes.rules || []
      }

      const auditMap = {}
      ;(auditsRes.items || []).forEach(sub => {
        const key = `${sub.userId}_${sub.auditDate}`
        if (!auditMap[key]) auditMap[key] = { userId: sub.userId, date: sub.auditDate, slots: {} }
        const isMissedAudit = sub.status === 'MISSED' || (Boolean(sub.missReason) && (sub.status === 'APPROVED' || sub.status === 'REJECTED'))
        auditMap[key].slots[sub.slot.id] = {
          submissionId: sub.id,
          status: isMissedAudit ? 'missed' : ['SUBMITTED', 'LATE', 'APPROVED', 'UNDER_REVIEW'].includes(sub.status) ? 'submitted' : 'pending',
          rawStatus: sub.status,
          data: sub.metrics || {},
          missReason: sub.missReason || '',
          missApproved: sub.status === 'APPROVED' ? true : sub.status === 'REJECTED' ? false : null,
          at: sub.submittedAt ? new Date(sub.submittedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : null,
        }
      })

      setStore({
        teams: teamsRes.teams || [],
        users: extra.users || [{ id: user.id, name: user.name, username: user.username, email: user.email, role: user.role, avatarColor: user.avatarColor, status: 'active' }],
        invites: extra.invites || [],
        config: {
          companyName: settingsRes.settings?.companyName || 'AuditFlow Corp',
          dailyCallTarget: settingsRes.kpi?.dailyCallTarget || 160,
          minPickRate: settingsRes.kpi?.minPickRate || 65,
          minConversionRate: settingsRes.kpi?.minConversionRate || 25,
          graceMinutes: settingsRes.settings?.graceMinutes || 15,
          slots: (slotsRes.slots || []).map(s => ({ id: s.id, code: s.code, label: s.label, deadline: s.deadlineIst, availability: s.availability })),
        },
        audits: auditMap,
        followups: (followupsRes.followups || []).map(f => ({ ...f, date: f.followupDate, at: new Date(f.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) })),
        tasks: tasksRes.tasks || [],
        correctionRequests: (extra.approvals || [])
          .filter(a => a.type === 'AUDIT_CORRECTION')
          .map(a => ({
            ...a,
            userId: a.requesterId || a.userId,
            empName: a.requester?.name || a.empName || 'Employee',
            date: a.submission?.auditDate || a.date || '—',
            slotLabel: a.submission?.slot?.label || a.slotId || '—',
            proposedCalls: a.proposedMetrics?.totalCalls ?? a.proposedCalls ?? 0,
            statusLabel: a.status === 'APPROVED' ? 'Approved' : a.status === 'REJECTED' ? 'Rejected' : 'Pending',
            reviewedBy: a.reviewer?.name || null,
          })),
        approvals: (extra.approvals || []).filter(a => a.status === 'PENDING'),
        escalations: (extra.escalations || []).map(e => {
          const dt = e.createdAt ? new Date(e.createdAt) : null
          return {
            ...e,
            employeeName: e.user?.name || e.employeeName || 'Employee',
            escalatedByName: typeof e.escalatedBy === 'string' ? e.escalatedBy : (e.escalatedBy?.name || 'Manager'),
            date: e.date || (dt ? dt.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) : '—'),
            time: e.time || (dt ? dt.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }) : ''),
            slotsCompleted: e.slotsCompleted ?? 0,
            totalCalls: e.totalCalls ?? 0,
            slotsMissed: e.slotsMissed ?? 0,
            pendingFollowups: e.pendingFollowups ?? 0,
          }
        }),
        announcements: annRes.announcements || [],
        notifications: (notifRes.notifications || []).map(n => ({ ...n, read: Boolean(n.readAt), at: new Date(n.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) })),
        automations: (extra.automations || []).map(r => ({ ...r, enabled: r.isEnabled, trigger: r.cronExpr, action: r.jobKey })),
        activityLogs: extra.activityLogs || [],
        workbook: extra.workbook || { connection: null, outbox: [], logs: [], snapshot: null },
        myWorkbook: myWbRes || { date: today, syncedAt: null, checkpoints: [], salepoint: null, report: null, tasks: [], history: [] },
      })
      hasLoadedRef.current = true
      lastSyncAtRef.current = Date.now()
      setVersion(v => v + 1)
      } catch (err) {
        console.error('[DataContext sync]', err.message)
      } finally {
        setLoading(false)
        syncInFlightRef.current = null
      }
    })()
    syncInFlightRef.current = run
    return run
  }, [user])

  useEffect(() => {
    syncFromApi()
  }, [syncFromApi])

  useEffect(() => {
    const token = getAccessToken()
    if (!user || !token) return
    const apiUrl = import.meta.env.VITE_API_URL
    const socketUrl = apiUrl && apiUrl.startsWith('http') ? new URL(apiUrl).origin : '/'
    const socket = io(socketUrl, { auth: { token }, withCredentials: true })
    const refreshEvents = [
      'audit:submitted',
      'approval:reviewed',
      'task:assigned',
      'task:updated',
      'followup:updated',
      'escalation:updated',
      'workbook:synced',
      'announcement:new',
    ]
    refreshEvents.forEach(ev => socket.on(ev, () => syncFromApi()))
    socket.on('notification:new', payload => {
      if (payload?.title) {
        const nid = payload.id || `live_${Date.now()}`
        setStore(prev => {
          if (prev.notifications.some(n => n.id === nid)) return prev
          const item = {
            id: nid,
            userId: payload.userId || user.id,
            title: payload.title,
            message: payload.message || '',
            type: payload.type || 'info',
            read: false,
            readAt: null,
            at: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          }
          return { ...prev, notifications: [item, ...prev.notifications] }
        })
        addToast(`${payload.title}${payload.message ? ` — ${payload.message}` : ''}`, payload.type || 'info')
      }
      void syncFromApi()
    })
    const onFocus = () => {
      if (Date.now() - lastSyncAtRef.current > 15000) {
        void syncFromApi()
      }
    }
    window.addEventListener('focus', onFocus)
    return () => {
      window.removeEventListener('focus', onFocus)
      socket.disconnect()
    }
  }, [user, syncFromApi, addToast])

  const getStore = useCallback(() => store, [store])

  const getEmpAudit = useCallback((userId, date = getTodayIst()) => {
    return store.audits[`${userId}_${date}`] || { userId, date, slots: {} }
  }, [store])

  const submitSlot = useCallback(async (_userId, slotId, slotData, date = getTodayIst()) => {
    try {
      await apiFetch('/audits/submit', {
        method: 'POST',
        body: JSON.stringify({
          slotId,
          auditDate: date,
          totalCalls: Number(slotData.totalCalls || 0),
          answered: Number(slotData.answered || 0),
          converted: Number(slotData.converted || 0),
          unanswered: Number(slotData.unanswered || 0),
          ignored: Number(slotData.ignored || 0),
          salesPoints: Number(slotData.salesPoints || 0),
        }),
      })
      void syncFromApi()
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }, [syncFromApi])

  const markMissed = useCallback(async (_userId, slotId, reason, date = getTodayIst()) => {
    try {
      await apiFetch('/audits/miss', { method: 'POST', body: JSON.stringify({ slotId, auditDate: date, reason }) })
      void syncFromApi()
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }, [syncFromApi])

  const approveMiss = useCallback(async (approvalId, approved, reviewNote = '') => {
    await apiFetch(`/approvals/${approvalId}/review`, {
      method: 'POST',
      body: JSON.stringify({ approved, ...(reviewNote?.trim() ? { reviewNote: reviewNote.trim() } : {}) }),
    })
    setStore(prev => ({ ...prev, approvals: prev.approvals.filter(a => a.id !== approvalId) }))
    void syncFromApi()
  }, [syncFromApi])

  const addFollowup = useCallback(async (_userId, contact, notes, phone = '') => {
    const data = await apiFetch('/followups', { method: 'POST', body: JSON.stringify({ contact, notes, phone }) })
    if (data?.followup) {
      setStore(prev => ({
        ...prev,
        followups: [{ ...data.followup, date: data.followup.followupDate, at: 'Just now' }, ...prev.followups],
      }))
    }
    void syncFromApi()
  }, [syncFromApi])

  const completeFollowup = useCallback(async (id) => {
    setStore(prev => ({ ...prev, followups: prev.followups.map(f => f.id === id ? { ...f, status: 'Completed' } : f) }))
    await apiFetch(`/followups/${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'Completed' }) })
    syncFromApi()
  }, [syncFromApi])

  const deleteFollowup = useCallback(async (id) => {
    setStore(prev => ({ ...prev, followups: prev.followups.filter(f => f.id !== id) }))
    await apiFetch(`/followups/${id}`, { method: 'DELETE' })
    syncFromApi()
  }, [syncFromApi])

  const assignTask = useCallback(async (assigneeId, _assignedBy, title, priority, dueDate) => {
    const data = await apiFetch('/tasks', { method: 'POST', body: JSON.stringify({ assigneeId, title, priority, dueDate }) })
    if (data?.task) {
      setStore(prev => ({ ...prev, tasks: [data.task, ...prev.tasks] }))
    }
    void syncFromApi()
  }, [syncFromApi])

  const updateTaskStatus = useCallback(async (taskId, status, comment = '') => {
    setStore(prev => ({ ...prev, tasks: prev.tasks.map(t => t.id === taskId ? { ...t, status } : t) }))
    await apiFetch(`/tasks/${taskId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, ...(comment?.trim() ? { comment: comment.trim() } : {}) }),
    })
    void syncFromApi()
  }, [syncFromApi])

  const deleteTask = useCallback(async (taskId) => {
    await apiFetch(`/tasks/${taskId}`, { method: 'DELETE' })
    setStore(prev => ({ ...prev, tasks: prev.tasks.filter(t => t.id !== taskId) }))
    void syncFromApi()
  }, [syncFromApi])

  const escalateEmployee = useCallback(async (userId, _mgr, reason) => {
    const data = await apiFetch('/escalations', { method: 'POST', body: JSON.stringify({ userId, reason }) })
    if (data?.escalation) {
      const e = data.escalation
      setStore(prev => ({
        ...prev,
        escalations: [{
          ...e,
          employeeName: e.user?.name || 'Employee',
          escalatedByName: e.escalatedBy?.name || 'Manager',
          date: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
          time: new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }),
          slotsCompleted: 0, totalCalls: 0, slotsMissed: 0, pendingFollowups: 0,
        }, ...prev.escalations],
      }))
    }
    void syncFromApi()
  }, [syncFromApi])

  const triggerAlert = useCallback(async (userId, _mgr, message) => {
    await apiFetch('/notifications/trigger', { method: 'POST', body: JSON.stringify({ userId, ...(message ? { message } : {}) }) })
    void syncFromApi()
  }, [syncFromApi])

  const submitCorrection = useCallback(async (userId, date, slotId, reason, proposedCalls, overrides = {}) => {
    const slot = store.audits?.[`${userId}_${date}`]?.slots?.[slotId]
    if (!slot?.submissionId) {
      throw new Error('No submitted audit found for that date and slot.')
    }
    const existing = slot.data || {}
    const totalCalls = Math.max(1, Number(proposedCalls) || 0)
    await apiFetch('/audits/correction', {
      method: 'POST',
      body: JSON.stringify({
        submissionId: slot.submissionId,
        reason,
        proposedMetrics: {
          totalCalls,
          answered: Number(overrides.answered ?? existing.answered ?? 0),
          converted: Number(overrides.converted ?? existing.converted ?? 0),
          unanswered: Number(overrides.unanswered ?? existing.unanswered ?? 0),
          ignored: Number(overrides.ignored ?? existing.ignored ?? 0),
          salesPoints: Number(overrides.salesPoints ?? existing.salesPoints ?? 0),
        },
      }),
    })
    void syncFromApi()
  }, [store.audits, syncFromApi])

  const resolveEscalation = useCallback(async (escId, resolutionNote, _by, action = 'accept') => {
    const res = await apiFetch(`/escalations/${escId}/resolve`, { method: 'POST', body: JSON.stringify({ resolutionNote, action }) })
    if (res?.escalation) {
      setStore(prev => ({
        ...prev,
        escalations: prev.escalations.map(e => e.id === escId ? { ...e, status: res.escalation.status, resolutionNote: res.escalation.resolutionNote } : e),
      }))
    }
    void syncFromApi()
    return res
  }, [syncFromApi])

  const markNotificationRead = useCallback(async (id) => {
    setStore(prev => ({
      ...prev,
      notifications: prev.notifications.map(n => n.id === id ? { ...n, read: true, readAt: new Date().toISOString() } : n),
    }))
    await apiFetch(`/notifications/${id}/read`, { method: 'PATCH' })
  }, [])

  const markAllNotificationsRead = useCallback(async () => {
    const now = new Date().toISOString()
    setStore(prev => ({
      ...prev,
      notifications: prev.notifications.map(n => ({ ...n, read: true, readAt: n.readAt || now })),
    }))
    await apiFetch('/notifications/read-all', { method: 'POST' })
  }, [])

  const clearReadNotifications = useCallback(async () => {
    setStore(prev => ({
      ...prev,
      notifications: prev.notifications.filter(n => !n.read),
    }))
    await apiFetch('/notifications/clear-read', { method: 'DELETE' })
  }, [])

  const postAnnouncement = useCallback(async (_authorId, title, body, audience) => {
    const data = await apiFetch('/announcements', { method: 'POST', body: JSON.stringify({ title, body, audience: audience === 'employee' ? 'EMPLOYEE' : audience === 'manager' ? 'MANAGER' : 'all' }) })
    if (data?.announcement) {
      setStore(prev => ({ ...prev, announcements: [data.announcement, ...prev.announcements] }))
    }
    void syncFromApi()
  }, [syncFromApi])

  const deleteAnnouncement = useCallback(async (id) => {
    await apiFetch(`/announcements/${id}`, { method: 'DELETE' })
    setStore(prev => ({ ...prev, announcements: prev.announcements.filter(a => a.id !== id) }))
    void syncFromApi()
  }, [syncFromApi])

  const createUser = useCallback(async (payload) => {
    try {
      const roleMap = { employee: 'EMPLOYEE', manager: 'MANAGER', admin: 'SUPER_ADMIN' }
      const res = await apiFetch('/users', {
        method: 'POST',
        body: JSON.stringify({ ...payload, role: roleMap[payload.role] || 'EMPLOYEE' }),
      })
      await syncFromApi()
      return { success: true, user: res }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }, [syncFromApi])

  const updateUser = useCallback(async (userId, updates) => {
    const roleMap = { employee: 'EMPLOYEE', manager: 'MANAGER', admin: 'SUPER_ADMIN' }
    await apiFetch(`/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        ...(updates.role ? { role: roleMap[updates.role] || updates.role } : {}),
        ...(updates.status ? { isActive: updates.status === 'active' } : {}),
        ...(updates.teamId ? { teamId: updates.teamId } : {}),
      }),
    })
    await syncFromApi()
  }, [syncFromApi])

  const createInvite = useCallback(async (email, role, teamId) => {
    const data = await apiFetch('/users/invitations', {
      method: 'POST',
      body: JSON.stringify({ email, role: role === 'manager' ? 'MANAGER' : 'EMPLOYEE', ...(teamId ? { teamId } : {}) }),
    })
    await syncFromApi()
    return data.invitation
  }, [syncFromApi])

  const createTeam = useCallback(async (name, managerId, targetCalls, targetConversion) => {
    const data = await apiFetch('/teams', {
      method: 'POST',
      body: JSON.stringify({ name, ...(managerId ? { managerId } : {}), targetCalls: Number(targetCalls), targetConversion: Number(targetConversion) }),
    })
    await syncFromApi()
    return data.team
  }, [syncFromApi])

  const updateConfig = useCallback(async (newConfig) => {
    await apiFetch('/settings', { method: 'PUT', body: JSON.stringify(newConfig) })
    await syncFromApi()
  }, [syncFromApi])

  const toggleAutomation = useCallback(async (id) => {
    await apiFetch(`/automation/${id}/toggle`, { method: 'PATCH' })
    await syncFromApi()
  }, [syncFromApi])

  const resyncWorkbook = useCallback(async () => {
    const res = await apiFetch('/workbook/resync', { method: 'POST' })
    await syncFromApi()
    return res
  }, [syncFromApi])

  const syncWorkbookAll = useCallback(async (date = getTodayIst()) => {
    const res = await apiFetch('/workbook/sync', {
      method: 'POST',
      body: JSON.stringify({ date }),
    })
    if (res?.snapshot) {
      setStore(prev => ({ ...prev, workbook: { ...prev.workbook, snapshot: res.snapshot } }))
    }
    void syncFromApi()
    return res
  }, [syncFromApi])

  const getTeamSummary = useCallback((date = getTodayIst()) => {
    const employees = store.users.filter(u => u.role === 'EMPLOYEE' || u.role === 'employee')
    const spByEmail = new Map()
    const spByName = new Map()
    const snap = store.workbook?.snapshot
    if (snap?.syncDate === date && Array.isArray(snap?.salepoint?.rows)) {
      snap.salepoint.rows.forEach(r => {
        if (r.user?.email) spByEmail.set(r.user.email.toLowerCase(), r)
        if (r.user?.name) spByName.set(r.user.name.toLowerCase(), r)
      })
    }

    return employees.map(emp => {
      const rec = store.audits[`${emp.id}_${date}`] || { userId: emp.id, date, slots: {} }
      let calls = 0, answered = 0, converted = 0, unanswered = 0, ignored = 0, sales = 0, done = 0, slotsMissed = 0
      store.config.slots.forEach(s => {
        const sd = rec.slots[s.id]
        if (sd?.status === 'submitted') {
          done++
          calls += Number(sd.data.totalCalls || 0)
          answered += Number(sd.data.answered || 0)
          converted += Number(sd.data.converted || 0)
          unanswered += Number(sd.data.unanswered || 0)
          ignored += Number(sd.data.ignored || 0)
          sales += Number(sd.data.salesPoints || 0)
        } else if (sd?.status === 'missed') {
          slotsMissed++
        }
      })

      const sp = (emp.email && spByEmail.get(emp.email.toLowerCase())) || spByName.get((emp.name || '').toLowerCase())
      let fromSalepoint = false
      if (calls === 0 && sp && ((sp.totalAttempted || 0) > 0 || (sp.cumulative?.totalSinceMorning || 0) > 0)) {
        calls = Number(sp.totalAttempted || sp.cumulative?.totalSinceMorning || 0)
        unanswered = Number(sp.notPicked || 0)
        answered = Number(sp.pickedCount ?? Math.max(0, calls - unanswered))
        converted = Number(sp.convertedCount || 0)
        fromSalepoint = true
      }

      return {
        userId: emp.id,
        name: emp.name,
        email: emp.email,
        avatarColor: emp.avatarColor,
        teams: emp.teams || [],
        calls, answered, converted, unanswered, ignored, sales, done, slotsMissed,
        totalSlots: store.config.slots.length,
        fromSalepoint,
        salepoint: sp || null,
        data: rec,
        escalations: store.escalations.filter(e => e.userId === emp.id && e.status === 'Open'),
      }
    })
  }, [store])

  const getPendingApprovals = useCallback(() => {
    return (store.approvals || []).map(a => ({
      id: a.id,
      type: a.type,
      userId: a.requesterId,
      empName: a.requester?.name || 'Employee',
      avatarColor: a.requester?.avatarColor,
      date: a.submission?.auditDate,
      slotId: a.submission?.slotId,
      slotLabel: a.submission?.slot?.label || 'Slot',
      proposedCalls: a.proposedMetrics?.totalCalls ?? null,
      reason: a.reason,
    }))
  }, [store])

  return (
    <DataContext.Provider value={{
      version, loading, syncFromApi, getStore, getEmpAudit,
      submitSlot, markMissed, approveMiss, submitCorrection, reviewCorrection: approveMiss,
      addFollowup, completeFollowup, deleteFollowup,
      assignTask, updateTaskStatus, deleteTask,
      escalateEmployee, triggerAlert, resolveEscalation,
      markNotificationRead, markAllNotificationsRead, clearReadNotifications, postAnnouncement, deleteAnnouncement,
      createUser, updateUser, createInvite, createTeam, updateConfig, toggleAutomation, resyncWorkbook, syncWorkbookAll,
      getTeamSummary, getPendingApprovals,
    }}>
      {children}
    </DataContext.Provider>
  )
}

export function useData() {
  return useContext(DataContext)
}
