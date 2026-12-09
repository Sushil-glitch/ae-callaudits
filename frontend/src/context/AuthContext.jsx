import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import {
  readSession,
  writeSession,
  authenticateMockUser,
  registerWithInviteMock,
  simulatePasswordReset,
  readStore,
  writeStore,
  getDateOffset,
  getNowTime,
} from '../services/mockStore'

const AuthContext = createContext()

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => readSession())

  useEffect(() => {
    writeSession(user)
  }, [user])

  const login = useCallback((username, password) => {
    const res = authenticateMockUser(username, password)
    if (res.success) {
      setUser(res.user)
    }
    return res
  }, [])

  const registerWithInvite = useCallback((payload) => {
    const res = registerWithInviteMock(payload)
    if (res.success) {
      setUser(res.user)
    }
    return res
  }, [])

  const resetPassword = useCallback((identifier, newPassword) => {
    return simulatePasswordReset(identifier, newPassword)
  }, [])

  const updateProfile = useCallback((updates) => {
    if (!user) return
    const store = readStore()
    const idx = store.users.findIndex(u => u.id === user.id)
    if (idx !== -1) {
      // Never allow self-updating role or status from profile
      const { role, status, id, ...safeUpdates } = updates
      store.users[idx] = { ...store.users[idx], ...safeUpdates }
      store.activityLogs.unshift({
        id: `log_${Date.now()}`,
        actorName: store.users[idx].name,
        role: store.users[idx].role,
        action: 'Updated profile details',
        timestamp: `${getDateOffset(0)} ${getNowTime()}`,
      })
      writeStore(store)
      setUser(store.users[idx])
    }
  }, [user])

  const logout = useCallback(() => {
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider value={{
      user,
      login,
      logout,
      registerWithInvite,
      resetPassword,
      updateProfile,
      isLoggedIn: !!user,
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
