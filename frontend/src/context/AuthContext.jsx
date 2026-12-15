import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { apiFetch, getApiBase, getRefreshToken, setAccessToken, setRefreshToken } from '../services/api'

const AuthContext = createContext()
const ACCOUNTS_KEY = 'af_accounts'

function loadSavedAccounts() {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function persistSavedAccounts(list) {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list))
  } catch {
    // ignore storage errors
  }
}

function mapRoleToUi(role) {
  if (role === 'SUPER_ADMIN' || role === 'admin') return 'admin'
  if (role === 'MANAGER' || role === 'manager') return 'manager'
  return 'employee'
}

function normalizeUser(u) {
  if (!u) return null
  return { ...u, backendRole: u.role, role: mapRoleToUi(u.role) }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [savedAccounts, setSavedAccounts] = useState(loadSavedAccounts)

  const upsertSavedAccount = useCallback((normalizedUser, rt) => {
    if (!normalizedUser?.id || !rt) return
    setSavedAccounts(prev => {
      const next = [
        {
          id: normalizedUser.id,
          username: normalizedUser.username,
          name: normalizedUser.name,
          role: normalizedUser.role,
          avatarColor: normalizedUser.avatarColor,
          refreshToken: rt,
        },
        ...prev.filter(a => a.id !== normalizedUser.id),
      ].slice(0, 6)
      persistSavedAccounts(next)
      return next
    })
  }, [])

  useEffect(() => {
    let active = true
    apiFetch('/auth/session')
      .then(res => {
        if (active && res?.user) {
          if (res.accessToken) setAccessToken(res.accessToken)
          const normalized = normalizeUser(res.user)
          setUser(normalized)
          const rt = getRefreshToken()
          if (rt) upsertSavedAccount(normalized, rt)
        }
      })
      .catch(() => {
        if (active) setUser(null)
      })
      .finally(() => {
        if (active) setAuthReady(true)
      })
    return () => { active = false }
  }, [])

  const login = useCallback(async (username, password) => {
    try {
      const data = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      })
      setAccessToken(data.accessToken)
      if (data.refreshToken) setRefreshToken(data.refreshToken)
      const normalized = normalizeUser(data.user)
      setUser(normalized)
      if (data.refreshToken) upsertSavedAccount(normalized, data.refreshToken)
      return { success: true, user: normalized }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }, [])

  const registerWithInvite = useCallback(async (payload) => {
    try {
      const data = await apiFetch('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      return { success: true, user: normalizeUser(data.user) }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }, [])

  const requestPasswordReset = useCallback(async (identifier) => {
    try {
      await apiFetch('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ identifier }),
      })
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }, [])

  const resetPassword = useCallback(async (token, newPassword) => {
    try {
      await apiFetch('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword }),
      })
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }, [])

  const updateProfile = useCallback(async (updates) => {
    const data = await apiFetch('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    })
    setUser(normalizeUser(data.user))
  }, [])

  const switchAccount = useCallback(async (accountId) => {
    const acc = savedAccounts.find(a => a.id === accountId)
    if (!acc?.refreshToken) return { success: false, error: 'Saved session not found.' }
    try {
      const res = await fetch(`${getApiBase()}/auth/session`, {
        credentials: 'include',
        headers: { 'x-refresh-token': acc.refreshToken },
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.user || !data?.accessToken) {
        setSavedAccounts(prev => {
          const next = prev.filter(a => a.id !== accountId)
          persistSavedAccounts(next)
          return next
        })
        return { success: false, error: 'Session expired. Please sign in again.' }
      }
      setAccessToken(data.accessToken)
      setRefreshToken(acc.refreshToken)
      const normalized = normalizeUser(data.user)
      setUser(normalized)
      upsertSavedAccount(normalized, acc.refreshToken)
      return { success: true, user: normalized }
    } catch {
      return { success: false, error: 'Failed to switch account.' }
    }
  }, [savedAccounts, upsertSavedAccount])

  const prepareAddAccount = useCallback(() => {
    setAccessToken(null)
    setUser(null)
  }, [])

  const logout = useCallback(async () => {
    const rt = getRefreshToken()
    setSavedAccounts(prev => {
      const next = prev.filter(a => a.refreshToken !== rt && a.id !== user?.id)
      persistSavedAccounts(next)
      return next
    })
    setAccessToken(null)
    setRefreshToken(null)
    setUser(null)
    fetch(`${getApiBase()}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: rt ? { 'x-refresh-token': rt } : {},
    }).catch(() => {})
  }, [user])

  return (
    <AuthContext.Provider value={{
      user,
      authReady,
      savedAccounts,
      login,
      logout,
      switchAccount,
      prepareAddAccount,
      registerWithInvite,
      requestPasswordReset,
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
