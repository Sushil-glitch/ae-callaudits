import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { apiFetch, getApiBase, getRefreshToken, setAccessToken, setRefreshToken } from '../services/api'

const AuthContext = createContext()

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

  useEffect(() => {
    let active = true
    apiFetch('/auth/session')
      .then(res => {
        if (active && res?.user) {
          if (res.accessToken) setAccessToken(res.accessToken)
          setUser(normalizeUser(res.user))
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

  const logout = useCallback(async () => {
    const rt = getRefreshToken()
    setAccessToken(null)
    setRefreshToken(null)
    setUser(null)
    fetch(`${getApiBase()}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: rt ? { 'x-refresh-token': rt } : {},
    }).catch(() => {})
  }, [])

  return (
    <AuthContext.Provider value={{
      user,
      authReady,
      login,
      logout,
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
