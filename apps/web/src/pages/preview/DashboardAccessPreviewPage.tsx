import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  buildNavigationTree,
  getAllPageKeys,
  getAllSectionKeys,
  getDashboardLandingPath,
  isDashboardAudience,
  resolveEffectiveDecision,
  resolveRoute,
  type DashboardAccessStateMap,
  type DashboardAudience,
} from '@mcom/dashboard-access-catalog'
import AccessDenied from '../../components/dashboard-access/AccessDenied'
import GenericUnavailable from '../../components/dashboard-access/GenericUnavailable'
import DashboardAccessNav, {
  type DashboardNavVariant,
} from '../../components/dashboard-access/DashboardAccessNav'
import { getPreviewAllowedOrigins } from '../../services/accountManager'
import { verifyDashboardAccessPreviewToken } from '../../services/dashboardAccess'

// Read the preview token once at module evaluation (before React StrictMode can
// re-run effects) and clear the fragment from browser history immediately.
const INITIAL_PREVIEW_TOKEN = (() => {
  if (typeof window === 'undefined') return ''
  const hash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : window.location.hash
  const token = new URLSearchParams(hash).get('token') || ''
  if (window.location.hash) {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
  }
  return token
})()

type PreviewViewport = 'desktop' | 'mobile'

interface PreviewMessage {
  type: 'dashboard-access:preview'
  surface: DashboardAudience
  states: DashboardAccessStateMap
  viewport: PreviewViewport
}

interface ParsedDraft {
  surface: DashboardAudience
  states: DashboardAccessStateMap
  viewport: PreviewViewport
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function validateBooleanMap(
  value: unknown,
  allowedKeys: Set<string>,
): value is Record<string, boolean> {
  if (!isPlainRecord(value)) return false
  const keys = Object.keys(value)
  if (keys.length > 1000) return false
  for (const key of keys) {
    if (!allowedKeys.has(key)) return false
    if (typeof value[key] !== 'boolean') return false
  }
  return true
}

function parsePreviewMessage(data: unknown): PreviewMessage | null {
  if (!isPlainRecord(data)) return null
  if (data.type !== 'dashboard-access:preview') return null
  const surface = data.surface
  if (!isDashboardAudience(surface)) return null
  if (data.viewport !== 'desktop' && data.viewport !== 'mobile') return null
  const states = data.states
  if (!isPlainRecord(states)) return null
  const allowedSections = new Set(getAllSectionKeys(surface))
  const allowedPages = new Set(getAllPageKeys(surface))
  if (!validateBooleanMap(states.sections, allowedSections)) return null
  if (!validateBooleanMap(states.pages, allowedPages)) return null
  return {
    type: 'dashboard-access:preview',
    surface,
    viewport: data.viewport,
    states: {
      sections: { ...states.sections },
      pages: { ...states.pages },
    } as DashboardAccessStateMap,
  }
}

function PlaceholderPage({
  label,
  pageKey,
  surface,
  pathname,
}: {
  label: string
  pageKey: string
  surface: DashboardAudience
  pathname: string
}) {
  return (
    <div data-testid="preview-page-placeholder" data-page-key={pageKey} className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-orange-600 dark:text-orange-400">
          {surface} preview · {pathname}
        </p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-gray-900 dark:text-white">{label}</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Data-free preview placeholder. No real account data is loaded.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="h-32 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-900">
          <div className="h-3 w-24 animate-pulse rounded bg-gray-200 motion-reduce:animate-none dark:bg-gray-700" />
          <div className="mt-4 h-8 w-32 animate-pulse rounded bg-gray-200 motion-reduce:animate-none dark:bg-gray-700" />
        </div>
        <div className="h-32 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-900">
          <div className="h-3 w-28 animate-pulse rounded bg-gray-200 motion-reduce:animate-none dark:bg-gray-700" />
          <div className="mt-4 h-8 w-24 animate-pulse rounded bg-gray-200 motion-reduce:animate-none dark:bg-gray-700" />
        </div>
      </div>
      <div className="h-56 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-900">
        <div className="h-3 w-40 animate-pulse rounded bg-gray-200 motion-reduce:animate-none dark:bg-gray-700" />
        <div className="mt-5 space-y-3">
          <div className="h-3 w-full animate-pulse rounded bg-gray-100 motion-reduce:animate-none dark:bg-gray-800" />
          <div className="h-3 w-11/12 animate-pulse rounded bg-gray-100 motion-reduce:animate-none dark:bg-gray-800" />
          <div className="h-3 w-9/12 animate-pulse rounded bg-gray-100 motion-reduce:animate-none dark:bg-gray-800" />
        </div>
      </div>
    </div>
  )
}

export default function DashboardAccessPreviewPage() {
  const [tokenState, setTokenState] = useState<'checking' | 'valid' | 'invalid'>('checking')
  const [tokenError, setTokenError] = useState('')
  const [draft, setDraft] = useState<ParsedDraft>({
    surface: 'business',
    states: { sections: {}, pages: {} },
    viewport: 'desktop',
  })
  const draftRef = useRef(draft)
  const [simulatedPath, setSimulatedPath] = useState('/b/dashboard')
  const [moreOpen, setMoreOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [directUrl, setDirectUrl] = useState('/b/dashboard')

  const setDraftSafe = useCallback((next: ParsedDraft) => {
    draftRef.current = next
    setDraft(next)
  }, [])

  useEffect(() => {
    setDraftSafe({
      surface: 'business',
      states: { sections: {}, pages: {} },
      viewport: 'desktop',
    })
  }, [setDraftSafe])

  // Lock down indexing while this isolated preview chunk is active.
  useEffect(() => {
    const previousTitle = document.title
    document.title = 'Dashboard Access Preview'
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow, noarchive'
    meta.setAttribute('data-dashboard-access-preview', 'robots')
    document.head.appendChild(meta)
    return () => {
      document.title = previousTitle
      meta.remove()
    }
  }, [])

  // Verify the short-lived preview-scoped token. The fragment was already
  // cleared from history at module evaluation time.
  useEffect(() => {
    let cancelled = false
    const token = INITIAL_PREVIEW_TOKEN
    if (!token) {
      setTokenState('invalid')
      setTokenError('Preview link is missing a token. Reopen the preview from Dashboard Access.')
      return
    }
    verifyDashboardAccessPreviewToken(token)
      .then(() => {
        if (!cancelled) setTokenState('valid')
      })
      .catch((err: any) => {
        if (cancelled) return
        setTokenState('invalid')
        setTokenError(err?.message || 'Preview link is invalid or has expired. Reopen it from Dashboard Access.')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const allowedOrigins = useMemo(() => getPreviewAllowedOrigins(), [])

  // Listen for validated draft updates from the admin parent and announce ready.
  useEffect(() => {
    if (tokenState !== 'valid') return
    const allowed = new Set(allowedOrigins)

    const handleMessage = (event: MessageEvent) => {
      if (event.source !== window.parent) return
      if (!allowed.has(event.origin)) return
      const message = parsePreviewMessage(event.data)
      if (!message) return
      const previous = draftRef.current
      const surfaceChanged = previous.surface !== message.surface
      setDraftSafe({
        surface: message.surface,
        states: message.states,
        viewport: message.viewport,
      })
      if (surfaceChanged) {
        const landing = getDashboardLandingPath(message.surface)
        setSimulatedPath(landing)
        setDirectUrl(landing)
      }
      setMoreOpen(false)
      setDrawerOpen(false)
    }

    window.addEventListener('message', handleMessage)

    let targetOrigin = window.location.origin
    try {
      if (document.referrer) {
        const referrerOrigin = new URL(document.referrer).origin
        if (allowed.has(referrerOrigin)) targetOrigin = referrerOrigin
      }
    } catch {
      // keep fallback
    }
    if (!allowed.has(targetOrigin) && allowedOrigins.length > 0) {
      targetOrigin = allowedOrigins[0]
    }
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'dashboard-access:preview-ready' }, targetOrigin)
    }

    return () => window.removeEventListener('message', handleMessage)
  }, [tokenState, allowedOrigins, setDraftSafe])

  const { surface, states, viewport } = draft
  const sections = useMemo(() => buildNavigationTree(surface, states), [surface, states])
  const resolved = useMemo(() => resolveRoute(surface, simulatedPath), [surface, simulatedPath])
  const decision = useMemo(
    () => (resolved ? resolveEffectiveDecision(surface, states, resolved.page.key) : null),
    [resolved, surface, states],
  )

  const navigateTo = useCallback((href: string) => {
    setSimulatedPath(href)
    setDirectUrl(href)
    setMoreOpen(false)
    setDrawerOpen(false)
  }, [])

  const handleDirectUrlSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = directUrl.trim()
    if (!trimmed) return
    const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
    navigateTo(normalized)
  }

  const goLanding = useCallback(() => {
    navigateTo(getDashboardLandingPath(surface))
  }, [navigateTo, surface])

  if (tokenState === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 p-6">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-orange-500 border-t-transparent motion-reduce:animate-none" />
          <p className="mt-3 text-sm font-medium text-gray-600">Verifying preview token…</p>
        </div>
      </div>
    )
  }

  if (tokenState === 'invalid') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 p-6" data-testid="preview-token-invalid">
        <div className="w-full max-w-md rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-extrabold text-gray-900">Preview unavailable</h1>
          <p className="mt-2 text-sm leading-relaxed text-gray-600">{tokenError}</p>
        </div>
      </div>
    )
  }

  const renderContent = () => {
    if (!resolved || !decision) {
      return (
        <GenericUnavailable
          title="This page isn't available"
          message="This preview path does not belong to any page in the current audience catalog."
          onBack={goLanding}
        />
      )
    }
    if (!decision.allowed) {
      return (
        <AccessDenied
          pageLabel={resolved.page.label}
          pageKey={resolved.page.key}
          surface={surface}
          onBackToDashboard={goLanding}
        />
      )
    }
    return (
      <PlaceholderPage
        label={resolved.page.label}
        pageKey={resolved.page.key}
        surface={surface}
        pathname={simulatedPath}
      />
    )
  }

  const navFor = (variant: DashboardNavVariant) => (
    <DashboardAccessNav
      surface={surface}
      sections={sections}
      activePath={simulatedPath}
      variant={variant}
      preview
      onNavigate={navigateTo}
      onMore={variant === 'bottom' ? () => setMoreOpen((value) => !value) : undefined}
    />
  )

  return (
    <div
      className="min-h-screen bg-gray-50 text-gray-900 transition-colors"
      data-testid="dashboard-access-preview"
      data-preview-surface={surface}
      data-preview-viewport={viewport}
      data-preview-path={simulatedPath}
    >
      <div className="border-b border-orange-200 bg-orange-50 px-4 py-2">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 text-xs font-medium text-orange-900">
          <span className="rounded-full bg-orange-500 px-2 py-0.5 font-bold text-white">Preview</span>
          <span>Data-free simulator · {surface} audience · {viewport} mode</span>
        </div>
      </div>

      <div className="border-b border-gray-200 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end gap-3">
          <form onSubmit={handleDirectUrlSubmit} className="flex min-w-0 flex-1 flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1 text-xs font-semibold text-gray-600">
              Simulate direct URL
              <input
                type="text"
                value={directUrl}
                onChange={(event) => setDirectUrl(event.target.value)}
                placeholder={surface === 'business' ? '/b/dashboard' : '/c/dashboard'}
                aria-label="Simulate direct URL"
                data-testid="preview-direct-url-input"
                className="mt-1 block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-normal text-gray-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </label>
            <button
              type="submit"
              data-testid="preview-direct-url-go"
              className="min-h-[38px] rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800"
            >
              Go
            </button>
          </form>
          <p className="text-xs text-gray-500">
            Current path: <code data-testid="preview-current-path">{simulatedPath}</code>
          </p>
        </div>
      </div>

      {viewport === 'desktop' ? (
        <div className="mx-auto flex max-w-6xl gap-0 px-4 py-6" data-testid="preview-desktop-shell">
          <aside className="w-60 shrink-0 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm">
            <p className="px-3 pb-2 text-xs font-bold uppercase tracking-wider text-gray-400">
              {surface === 'business' ? 'Business' : 'Customer'} dashboard
            </p>
            {navFor('sidebar')}
          </aside>
          <div className="min-w-0 flex-1 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            {renderContent()}
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-md px-0 pb-24" data-testid="preview-mobile-shell">
          <div className="flex items-center justify-between border-b border-gray-200 bg-white px-4 py-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              data-testid="preview-mobile-menu-button"
              onClick={() => setDrawerOpen(true)}
              className="rounded-lg p-2 text-gray-600 hover:bg-gray-100"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <span className="text-sm font-bold">
              {surface === 'business' ? 'Business' : 'Customer'} preview
            </span>
            <span className="w-9" />
          </div>
          <main className="px-4 py-4">{renderContent()}</main>
          <div className="fixed bottom-0 left-1/2 z-30 w-full max-w-md -translate-x-1/2 border-t border-gray-200 bg-white">
            {navFor('bottom')}
          </div>
          {moreOpen && (
            <div className="fixed inset-0 z-40" data-testid="preview-more-sheet">
              <button
                type="button"
                aria-label="Close more menu"
                onClick={() => setMoreOpen(false)}
                className="absolute inset-0 bg-black/40"
              />
              <div className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-3xl bg-white p-4 shadow-2xl">
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="text-base font-bold">More</h2>
                  <button
                    type="button"
                    onClick={() => setMoreOpen(false)}
                    className="rounded-lg px-2 py-1 text-sm font-semibold text-gray-500"
                  >
                    Close
                  </button>
                </div>
                {navFor('more')}
              </div>
            </div>
          )}
          {drawerOpen && (
            <div className="fixed inset-0 z-40" data-testid="preview-mobile-drawer">
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setDrawerOpen(false)}
                className="absolute inset-0 bg-black/40"
              />
              <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] overflow-y-auto bg-white p-4 shadow-2xl">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-sm font-bold">Navigation</span>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="rounded-lg px-2 py-1 text-sm font-semibold text-gray-500"
                  >
                    Close
                  </button>
                </div>
                {navFor('mobile-drawer')}
              </aside>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
