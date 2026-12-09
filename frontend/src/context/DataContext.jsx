import { createContext, useContext, useState, useCallback } from 'react'
import {
  readStore,
  writeStore,
  ensureAuditRecord,
  getDateOffset,
  getNowTime,
  resetDemoStore,
} from '../services/mockStore'

const DataContext = createContext()

export function DataProvider({ children }) {
  const [version, setVersion] = useState(0)
  const refresh = useCallback(() => setVersion(v => v + 1), [])

  const getStore = useCallback(() => readStore(), [version])

  const mutate = useCallback((fn) => {
    const store = readStore()
    const result = fn(store)
    writeStore(store)
    refresh()
    return result
  }, [refresh])

  const logActivity = (store, actorName, role, action) => {
    store.activityLogs.unshift({
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      actorName,
      role,
      action,
      timestamp: `${getDateOffset(0)} ${getNowTime()}`,
    })
    if (store.activityLogs.length > 200) store.activityLogs.length = 200
  }

  const pushNotification = (store, userId, title, message, type = 'info') => {
    store.notifications.unshift({
      id: `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userId,
      title,
      message,
      type,
      read: false,
      at: getNowTime(),
    })
  }

  // --- Audit Slots ---
  const getEmpAudit = useCallback((userId, date = getDateOffset(0)) => {
    const store = readStore()
    const rec = ensureAuditRecord(store, userId, date)
    return rec
  }, [version])

  const submitSlot = useCallback((userId, slotId, slotData, date = getDateOffset(0)) => {
    return mutate(store => {
      const rec = ensureAuditRecord(store, userId, date)
      if (rec.slots[slotId]?.status === 'submitted') {
        return { success: false, error: 'Slot already submitted. Submit a correction request instead.' }
      }
      rec.slots[slotId] = {
        status: 'submitted',
        data: slotData,
        missReason: '',
        missApproved: null,
        at: getNowTime(),
      }
      const user = store.users.find(u => u.id === userId)
      logActivity(store, user?.name || userId, user?.role || 'employee', `Submitted ${slotId.toUpperCase()} audit (${slotData.totalCalls} calls)`)
      return { success: true }
    })
  }, [mutate])

  const markMissed = useCallback((userId, slotId, reason, date = getDateOffset(0)) => {
    return mutate(store => {
      const rec = ensureAuditRecord(store, userId, date)
      if (rec.slots[slotId]?.status === 'submitted') {
        return { success: false, error: 'Cannot mark a submitted slot as missed.' }
      }
      rec.slots[slotId] = {
        status: 'missed',
        data: {},
        missReason: reason,
        missApproved: null,
        at: getNowTime(),
      }
      const user = store.users.find(u => u.id === userId)
      logActivity(store, user?.name || userId, user?.role || 'employee', `Reported missed slot (${slotId.toUpperCase()}): ${reason}`)
      store.users.filter(u => u.role === 'manager').forEach(m => {
        pushNotification(store, m.id, 'Missed Slot Approval', `${user?.name || 'Employee'} reported missed slot ${slotId.toUpperCase()}.`, 'warning')
      })
      return { success: true }
    })
  }, [mutate])

  const approveMiss = useCallback((userId, slotId, approved = true, date = getDateOffset(0), reviewerName = 'Manager') => {
    return mutate(store => {
      const rec = ensureAuditRecord(store, userId, date)
      if (rec.slots[slotId]) {
        rec.slots[slotId].missApproved = approved
      }
      const user = store.users.find(u => u.id === userId)
      logActivity(store, reviewerName, 'manager', `${approved ? 'Approved' : 'Rejected'} missed slot ${slotId.toUpperCase()} for ${user?.name || userId}`)
      pushNotification(
        store,
        userId,
        `Missed Slot ${approved ? 'Approved' : 'Rejected'}`,
        `Your missed slot (${slotId.toUpperCase()}) was ${approved ? 'approved' : 'rejected'} by ${reviewerName}.`,
        approved ? 'success' : 'error'
      )
    })
  }, [mutate])

  // --- Correction Requests ---
  const submitCorrection = useCallback((userId, date, slotId, reason, proposedCalls) => {
    return mutate(store => {
      const user = store.users.find(u => u.id === userId)
      store.correctionRequests.unshift({
        id: `cor_${Date.now()}`,
        userId,
        date,
        slotId,
        reason,
        proposedCalls: Number(proposedCalls) || 0,
        status: 'Pending',
        createdAt: getNowTime(),
        reviewedBy: null,
      })
      logActivity(store, user?.name || userId, 'employee', `Requested audit correction for ${date} (${slotId})`)
      store.users.filter(u => u.role === 'manager').forEach(m => {
        pushNotification(store, m.id, 'Correction Request', `${user?.name} requested a correction for ${slotId}.`, 'info')
      })
    })
  }, [mutate])

  const reviewCorrection = useCallback((correctionId, approved, reviewerName = 'Manager') => {
    return mutate(store => {
      const cor = store.correctionRequests.find(c => c.id === correctionId)
      if (!cor) return
      cor.status = approved ? 'Approved' : 'Rejected'
      cor.reviewedBy = reviewerName
      if (approved) {
        const rec = ensureAuditRecord(store, cor.userId, cor.date)
        if (rec.slots[cor.slotId]?.status === 'submitted') {
          rec.slots[cor.slotId].data.totalCalls = String(cor.proposedCalls)
        }
      }
      logActivity(store, reviewerName, 'manager', `${cor.status} correction request ${cor.id}`)
      pushNotification(store, cor.userId, `Correction ${cor.status}`, `Your correction request for ${cor.slotId} was ${cor.status.toLowerCase()}.`, approved ? 'success' : 'error')
    })
  }, [mutate])

  // --- Follow-ups ---
  const addFollowup = useCallback((userId, contact, notes, phone = '') => {
    return mutate(store => {
      const user = store.users.find(u => u.id === userId)
      store.followups.unshift({
        id: `fu_${Date.now()}`,
        userId,
        date: getDateOffset(0),
        contact,
        phone,
        notes,
        status: 'Pending',
        at: getNowTime(),
      })
      logActivity(store, user?.name || userId, user?.role || 'employee', `Added follow-up for ${contact}`)
    })
  }, [mutate])

  const completeFollowup = useCallback((followupId) => {
    return mutate(store => {
      const fu = store.followups.find(f => f.id === followupId)
      if (fu) {
        fu.status = 'Completed'
        const user = store.users.find(u => u.id === fu.userId)
        logActivity(store, user?.name || fu.userId, 'employee', `Completed follow-up for ${fu.contact}`)
      }
    })
  }, [mutate])

  const deleteFollowup = useCallback((followupId) => {
    return mutate(store => {
      store.followups = store.followups.filter(f => f.id !== followupId)
    })
  }, [mutate])

  // --- Tasks ---
  const assignTask = useCallback((assigneeId, assignedBy, title, priority = 'Medium', dueDate = getDateOffset(0)) => {
    return mutate(store => {
      const assigner = store.users.find(u => u.id === assignedBy)
      const assignee = store.users.find(u => u.id === assigneeId)
      store.tasks.unshift({
        id: `tsk_${Date.now()}`,
        assigneeId,
        assignedBy,
        title,
        priority,
        dueDate,
        status: 'Pending',
        createdAt: getNowTime(),
      })
      logActivity(store, assigner?.name || 'Manager', assigner?.role || 'manager', `Assigned task "${title}" to ${assignee?.name || assigneeId}`)
      pushNotification(store, assigneeId, 'New Task Assigned', `${assigner?.name || 'Manager'} assigned: ${title}`, 'info')
    })
  }, [mutate])

  const updateTaskStatus = useCallback((taskId, status) => {
    return mutate(store => {
      const t = store.tasks.find(x => x.id === taskId)
      if (t) t.status = status
    })
  }, [mutate])

  // --- Escalations & Alerts ---
  const escalateEmployee = useCallback((userId, managerName = 'Tejas', reason = 'Underperformance / Missed audit SLA') => {
    return mutate(store => {
      const emp = store.users.find(u => u.id === userId)
      const today = getDateOffset(0)
      const rec = ensureAuditRecord(store, userId, today)
      let slotsCompleted = 0, totalCalls = 0, slotsMissed = 0
      store.config.slots.forEach(s => {
        const sd = rec.slots[s.id]
        if (sd?.status === 'submitted') {
          slotsCompleted++
          totalCalls += Number(sd.data.totalCalls || 0)
        } else if (sd?.status === 'missed') {
          slotsMissed++
        }
      })
      const pendingFollowups = store.followups.filter(f => f.userId === userId && f.status !== 'Completed').length
      store.escalations.unshift({
        id: `esc_${Date.now()}`,
        userId,
        employeeName: emp?.name || userId,
        escalatedBy: managerName,
        reason,
        date: today,
        time: getNowTime(),
        status: 'Open',
        resolutionNote: '',
        slotsCompleted,
        totalCalls,
        slotsMissed,
        pendingFollowups,
      })
      logActivity(store, managerName, 'manager', `Escalated ${emp?.name || userId} to Super Admin`)
      store.users.filter(u => u.role === 'admin').forEach(a => {
        pushNotification(store, a.id, 'New Escalation', `${emp?.name} was escalated by ${managerName}.`, 'error')
      })
      pushNotification(store, userId, 'Performance Escalation', `Your audit performance was escalated by ${managerName}.`, 'error')
    })
  }, [mutate])

  const resolveEscalation = useCallback((escId, resolutionNote, adminName = 'Admin') => {
    return mutate(store => {
      const esc = store.escalations.find(e => e.id === escId)
      if (!esc) return
      esc.status = 'Resolved'
      esc.resolutionNote = resolutionNote
      esc.resolvedAt = getNowTime()
      esc.resolvedBy = adminName
      logActivity(store, adminName, 'admin', `Resolved escalation for ${esc.employeeName}`)
      pushNotification(store, esc.userId, 'Escalation Resolved', `Super Admin resolved your escalation: ${resolutionNote}`, 'success')
    })
  }, [mutate])

  const triggerAlert = useCallback((userId, senderName = 'Tejas') => {
    return mutate(store => {
      const emp = store.users.find(u => u.id === userId)
      pushNotification(store, userId, 'Manager Alert', `${senderName} sent a performance reminder. Please complete pending slots.`, 'warning')
      logActivity(store, senderName, 'manager', `Sent performance trigger alert to ${emp?.name || userId}`)
    })
  }, [mutate])

  // --- Notifications & Announcements ---
  const markNotificationRead = useCallback((ntfId) => {
    return mutate(store => {
      const n = store.notifications.find(x => x.id === ntfId)
      if (n) n.read = true
    })
  }, [mutate])

  const markAllNotificationsRead = useCallback((userId) => {
    return mutate(store => {
      store.notifications.forEach(n => {
        if (n.userId === userId) n.read = true
      })
    })
  }, [mutate])

  const postAnnouncement = useCallback((authorId, title, body, audience = 'all') => {
    return mutate(store => {
      const author = store.users.find(u => u.id === authorId)
      store.announcements.unshift({
        id: `ann_${Date.now()}`,
        authorId,
        title,
        body,
        audience,
        createdAt: `${getDateOffset(0)} ${getNowTime()}`,
      })
      logActivity(store, author?.name || 'Admin', author?.role || 'manager', `Posted announcement: ${title}`)
      store.users.forEach(u => {
        if (u.id !== authorId && (audience === 'all' || u.role === audience)) {
          pushNotification(store, u.id, `Announcement: ${title}`, body, 'info')
        }
      })
    })
  }, [mutate])

  // --- Super Admin: Users, Teams, Invites, Config, Automations ---
  const createUser = useCallback((payload, actorName = 'Admin') => {
    return mutate(store => {
      const uname = payload.username.trim().toLowerCase()
      if (store.users.some(u => u.username.toLowerCase() === uname)) {
        return { success: false, error: 'Username already exists.' }
      }
      const newUser = {
        id: `usr_${Date.now()}`,
        username: uname,
        name: payload.name.trim(),
        email: payload.email.trim(),
        role: payload.role,
        teamId: payload.teamId || 'team_alpha',
        avatarColor: payload.role === 'admin' ? '#0891b2' : payload.role === 'manager' ? '#7c3aed' : '#2563eb',
        status: 'active',
        title: payload.title || (payload.role === 'manager' ? 'Audit Manager' : payload.role === 'admin' ? 'Super Admin' : 'Call Auditor'),
      }
      store.users.push(newUser)
      logActivity(store, actorName, 'admin', `Created user ${newUser.name} (${newUser.role})`)
      return { success: true, user: newUser }
    })
  }, [mutate])

  const updateUser = useCallback((userId, updates, actorName = 'Admin') => {
    return mutate(store => {
      const idx = store.users.findIndex(u => u.id === userId)
      if (idx === -1) return
      store.users[idx] = { ...store.users[idx], ...updates }
      logActivity(store, actorName, 'admin', `Updated user ${store.users[idx].name}`)
    })
  }, [mutate])

  const createInvite = useCallback((email, role, teamId, actorName = 'Admin') => {
    return mutate(store => {
      const code = `INV-${role.slice(0, 3).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`
      const inv = { code, email: email.trim(), role, teamId, used: false, createdAt: getDateOffset(0) }
      store.invites.unshift(inv)
      logActivity(store, actorName, 'admin', `Generated invite ${code} for ${email} (${role})`)
      return inv
    })
  }, [mutate])

  const createTeam = useCallback((name, managerId, targetCalls, targetConversion, actorName = 'Admin') => {
    return mutate(store => {
      const team = {
        id: `team_${Date.now()}`,
        name: name.trim(),
        managerId,
        targetCalls: Number(targetCalls) || 150,
        targetConversion: Number(targetConversion) || 25,
      }
      store.teams.push(team)
      logActivity(store, actorName, 'admin', `Created team "${team.name}"`)
      return team
    })
  }, [mutate])

  const updateConfig = useCallback((newConfig, actorName = 'Admin') => {
    return mutate(store => {
      store.config = { ...store.config, ...newConfig }
      logActivity(store, actorName, 'admin', 'Updated organization KPI & timing configuration')
    })
  }, [mutate])

  const toggleAutomation = useCallback((autId, actorName = 'Admin') => {
    return mutate(store => {
      const a = store.automations.find(x => x.id === autId)
      if (a) {
        a.enabled = !a.enabled
        logActivity(store, actorName, 'admin', `${a.enabled ? 'Enabled' : 'Disabled'} automation "${a.name}"`)
      }
    })
  }, [mutate])

  const resetAllDemoData = useCallback(() => {
    resetDemoStore()
    refresh()
  }, [refresh])

  // --- Computed Team Summary ---
  const getTeamSummary = useCallback((date = getDateOffset(0), teamId = null) => {
    const store = readStore()
    const employees = store.users.filter(u => u.role === 'employee' && u.status === 'active' && (!teamId || u.teamId === teamId))
    return employees.map(emp => {
      const rec = ensureAuditRecord(store, emp.id, date)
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
      const escalations = store.escalations.filter(e => e.userId === emp.id && e.status === 'Open')
      return {
        userId: emp.id,
        name: emp.name,
        avatarColor: emp.avatarColor,
        teamId: emp.teamId,
        calls,
        answered,
        converted,
        unanswered,
        ignored,
        sales,
        done,
        slotsMissed,
        totalSlots: store.config.slots.length,
        data: rec,
        escalations,
      }
    })
  }, [version])

  const getPendingApprovals = useCallback((date = getDateOffset(0)) => {
    const store = readStore()
    const approvals = []
    store.users.filter(u => u.role === 'employee').forEach(emp => {
      const rec = ensureAuditRecord(store, emp.id, date)
      store.config.slots.forEach(s => {
        const sd = rec.slots[s.id]
        if (sd?.status === 'missed' && sd.missApproved === null) {
          approvals.push({
            userId: emp.id,
            empName: emp.name,
            avatarColor: emp.avatarColor,
            date,
            slotId: s.id,
            slotLabel: s.label,
            reason: sd.missReason,
          })
        }
      })
    })
    return approvals
  }, [version])

  return (
    <DataContext.Provider value={{
      version,
      getStore,
      getEmpAudit,
      submitSlot,
      markMissed,
      approveMiss,
      submitCorrection,
      reviewCorrection,
      addFollowup,
      completeFollowup,
      deleteFollowup,
      assignTask,
      updateTaskStatus,
      escalateEmployee,
      resolveEscalation,
      triggerAlert,
      markNotificationRead,
      markAllNotificationsRead,
      postAnnouncement,
      createUser,
      updateUser,
      createInvite,
      createTeam,
      updateConfig,
      toggleAutomation,
      resetAllDemoData,
      getTeamSummary,
      getPendingApprovals,
    }}>
      {children}
    </DataContext.Provider>
  )
}

export function useData() {
  return useContext(DataContext)
}
