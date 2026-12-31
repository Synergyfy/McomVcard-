import type { User } from '../types'

const ADMIN_USER_KEY = 'admin_auth_user'

// Kept strictly in memory (matching tokenStore.ts) so the admin bearer token
// cannot be exfiltrated via XSS or Web Storage. Sessions survive reloads via
// the HttpOnly admin refresh cookie (`POST /admin/auth/refresh`).
let adminAccessToken: string | null = null

export const adminSession = {
  getToken(): string | null {
    return adminAccessToken
  },
  setToken(token: string): void {
    adminAccessToken = token
  },
  getUser(): User | null {
    try {
      const raw = sessionStorage.getItem(ADMIN_USER_KEY)
      return raw ? (JSON.parse(raw) as User) : null
    } catch {
      return null
    }
  },
  setUser(user: User): void {
    try { sessionStorage.setItem(ADMIN_USER_KEY, JSON.stringify(user)) } catch { /* ignore */ }
  },
  hasSession(): boolean {
    return Boolean(this.getUser())
  },
  clear(): void {
    adminAccessToken = null
    try {
      sessionStorage.removeItem(ADMIN_USER_KEY)
    } catch { /* ignore */ }
  },
}
