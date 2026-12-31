import type { AxiosInstance } from 'axios'
import api from './api'
import { adminApi } from './adminAuth'
import { adminSession } from './adminSession'

/**
 * Admin screens keep their bearer token in the isolated AdminAuth session,
 * while customer/business screens use the shared `api` client. Stores that are
 * used by both (for example the template catalog) must talk to the API with the
 * token that actually matches the current screen.
 */
export function currentApi(): AxiosInstance {
  if (typeof window !== 'undefined') {
    if (window.location.pathname.startsWith('/admin') || adminSession.getToken()) {
      return adminApi
    }
  }
  return api
}
