const rawApiUrl = (import.meta.env.VITE_API_URL || '/api/v1').trim().replace(/\/+$/, '')
const API_BASE = rawApiUrl.startsWith('http') && !rawApiUrl.endsWith('/api/v1')
  ? `${rawApiUrl}/api/v1`
  : rawApiUrl

const REFRESH_STORAGE_KEY = 'af_rt'
let accessToken = null
let refreshPromise = null

export function setAccessToken(token) {
  accessToken = token || null
}

export function getAccessToken() {
  return accessToken
}

export function setRefreshToken(token) {
  try {
    if (token) localStorage.setItem(REFRESH_STORAGE_KEY, token)
    else localStorage.removeItem(REFRESH_STORAGE_KEY)
  } catch {
    // ignore storage errors
  }
}

export function getRefreshToken() {
  try {
    return localStorage.getItem(REFRESH_STORAGE_KEY)
  } catch {
    return null
  }
}

export function getApiBase() {
  return API_BASE
}

async function refreshAccessToken() {
  if (!refreshPromise) {
    const rt = getRefreshToken()
    refreshPromise = fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: rt ? { 'x-refresh-token': rt } : {},
    })
      .then(async res => {
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) setRefreshToken(null)
          return null
        }
        const data = await res.json()
        accessToken = data.accessToken || null
        if (data.refreshToken) setRefreshToken(data.refreshToken)
        return accessToken
      })
      .catch(() => null)
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}

export async function apiFetch(path, options = {}) {
  const url = `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`
  const headers = {
    ...(options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {}),
  }
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`
  }
  if (path === '/auth/session' || path === '/auth/logout') {
    const rt = getRefreshToken()
    if (rt) headers['x-refresh-token'] = rt
  }

  const attemptFetch = async () => {
    const controller = !options.signal ? new AbortController() : null
    const timer = controller ? setTimeout(() => controller.abort(), options.timeoutMs || 30000) : null
    try {
      let r = await fetch(url, {
        ...options,
        headers,
        credentials: 'include',
        signal: options.signal || controller?.signal,
      })
      if (r.status === 401 && !options._retried && !path.startsWith('/auth/login') && !path.startsWith('/auth/refresh')) {
        const newToken = await refreshAccessToken()
        if (newToken) {
          headers.Authorization = `Bearer ${newToken}`
          r = await fetch(url, { ...options, headers, credentials: 'include', signal: options.signal || controller?.signal })
        }
      }
      return r
    } finally {
      if (timer) clearTimeout(timer)
    }
  }

  let res
  try {
    res = await attemptFetch()
    if ((res.status === 502 || res.status === 503) && !options._noRetry) {
      await new Promise(r => setTimeout(r, 2500))
      res = await attemptFetch()
    }
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error('Request timed out. Please try again.')
    }
    if (!options._noRetry && !options.signal?.aborted) {
      try {
        await new Promise(r => setTimeout(r, 2500))
        res = await attemptFetch()
      } catch (retryErr) {
        if (retryErr.name === 'AbortError') throw new Error('Request timed out. Please try again.')
        throw new Error('Server is waking up or temporarily unreachable. Please retry in a few seconds.')
      }
    } else {
      throw new Error('Server is waking up or temporarily unreachable. Please retry in a few seconds.')
    }
  }

  const contentType = res.headers.get('content-type') || ''
  const data = contentType.includes('application/json') ? await res.json() : await res.text()

  if (!res.ok) {
    const rawErr = typeof data === 'object' ? (data?.error?.message || (typeof data?.error === 'string' ? data.error : data?.message)) : null
    const message = rawErr || `Request failed (${res.status})`
    const err = new Error(message)
    err.status = res.status
    err.details = data?.details
    throw err
  }

  return data
}
