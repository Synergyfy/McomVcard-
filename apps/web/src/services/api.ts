import axios from 'axios'
import { tokenStore } from './tokenStore'
import { attach401Retry } from './retry401'

const API_BASE = import.meta.env.VITE_API_URL || '/api'

const api = axios.create({
  baseURL: API_BASE,
  headers: {
    'Accept': 'application/json',
  },
  withCredentials: true,
})

api.interceptors.request.use((config) => {
  const token = tokenStore.get()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Auto-refresh on 401 — swap HttpOnly cookie for fresh JWT, retry once.
attach401Retry(api)

/**
 * Unwrap the standard API envelope { success, data, message }.
 * After this interceptor, `res.data` is the inner `data` payload directly.
 */
api.interceptors.response.use(
  (res) => {
    if (res.data && typeof res.data === 'object' && 'success' in res.data) {
      res.data = res.data.data
    }
    return res
  },
  (error) => {
    const status = error?.response?.status
    const body = error?.response?.data
    const code = body?.error ?? body?.code
    if (status === 403 && code === 'DASHBOARD_PAGE_DISABLED') {
      const pageKey = body?.details?.pageKey
      if (typeof window !== 'undefined' && typeof pageKey === 'string' && pageKey) {
        // Navigation-disabled 403s are expected UX, not auth failures: never
        // log out here. The runtime provider listens and only force-denies the
        // route if the rejected page matches the currently resolved page.
        window.dispatchEvent(
          new CustomEvent('dashboard-access:page-disabled', { detail: { pageKey } }),
        )
      }
    }
    return Promise.reject(error)
  },
)

export default api
