/**
 * Environment-driven account-manager link and preview-origin helpers.
 *
 * Never hardcode localhost or production domains here: Vite inlines
 * VITE_ACCOUNT_MANAGER_URL at build time from the deployment env
 * (local http://localhost:3000, production https://www.centralhubsolution.com).
 */
export function getAccountManagerBaseUrl(): string {
  const env = import.meta.env as Record<string, string | undefined>
  const raw = String(env.VITE_ACCOUNT_MANAGER_URL ?? env.VITE_CENTRAL_HUB_URL ?? '').trim()
  return raw.replace(/\/+$/, '')
}

export function getAccountManagerUrl(): string {
  const base = getAccountManagerBaseUrl()
  return `${base}/dashboard/account-manager`
}

export function getCentralBusinessProfileUrl(): string {
  const base = getAccountManagerBaseUrl()
  return `${base}/dashboard/business-profile`
}

export function getCentralAccountSettingsUrl(): string {
  const base = getAccountManagerBaseUrl()
  return `${base}/dashboard/settings`
}

export function getPreviewAllowedOrigins(): string[] {
  const env = import.meta.env as Record<string, string | undefined>
  const configured = String(env.VITE_DASHBOARD_ACCESS_PREVIEW_ORIGINS ?? '')
    .split(',')
    .map((value) => value.trim().replace(/\/+$/, ''))
    .filter(Boolean)
    .filter((value) => {
      try {
        const parsed = new URL(value)
        return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      } catch {
        return false
      }
    })
  if (configured.length > 0) return configured
  if (typeof window !== 'undefined' && window.location?.origin) return [window.location.origin]
  return []
}

export function getPreviewAppBaseUrl(): string {
  const env = import.meta.env as Record<string, string | undefined>
  const configured = String(env.VITE_DASHBOARD_ACCESS_PREVIEW_URL ?? '').trim().replace(/\/+$/, '')
  if (configured) return configured
  if (typeof window !== 'undefined' && window.location?.origin) return window.location.origin
  return ''
}

export function getPreviewRouteUrl(): string {
  return `${getPreviewAppBaseUrl()}/preview/dashboard-access`
}
