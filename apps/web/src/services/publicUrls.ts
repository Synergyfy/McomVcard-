/**
 * Canonical public URLs for cards.
 *
 * One place decides what a shared card link or a printed QR points at, so the
 * dashboard, the public page and the API never disagree again.
 */

export function appBaseUrl(): string {
  const configured = String(import.meta.env.VITE_PUBLIC_APP_URL ?? '').trim().replace(/\/+$/, '')
  if (configured) return configured
  if (typeof window !== 'undefined' && window.location.origin) return window.location.origin
  return ''
}

export function publicCardPath(slug: string): string {
  return `/c/${encodeURIComponent(slug)}`
}

export function publicCardUrl(slug: string): string {
  return `${appBaseUrl()}${publicCardPath(slug)}`
}

export function qrResolvePath(id: string): string {
  return `/qr/${encodeURIComponent(id)}`
}

export function qrResolveUrl(id: string): string {
  return `${appBaseUrl()}${qrResolvePath(id)}`
}
