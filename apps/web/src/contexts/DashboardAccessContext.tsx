import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useLocation } from 'react-router-dom'
import {
  buildNavigationTree,
  resolveAudienceFromRoles,
  resolveEffectiveDecision,
  resolveRoute,
  type DashboardAudience,
  type EffectiveDecision,
  type ResolvedNavSection,
  type RouteMatch,
} from '@mcom/dashboard-access-catalog'
import { useAuth } from './AuthContext'
import {
  fetchMyDashboardAccess,
  type MemberDashboardAccessSnapshot,
} from '../services/dashboardAccess'

export type DashboardAccessStatus = 'idle' | 'loading' | 'ready' | 'error'

export type RouteGateStatus =
  | 'loading'
  | 'error'
  | 'role-mismatch'
  | 'unmapped'
  | 'denied'
  | 'allowed'

export interface RouteGateResult {
  status: RouteGateStatus
  allowed: boolean
  surface: DashboardAudience | null
  expectedAudience: DashboardAudience | null
  match?: RouteMatch
  decision?: EffectiveDecision
  forced?: boolean
}

interface DashboardAccessContextValue {
  status: DashboardAccessStatus
  surface: DashboardAudience | null
  expectedAudience: DashboardAudience | null
  snapshot: MemberDashboardAccessSnapshot | null
  sections: ResolvedNavSection[]
  error: string | null
  lastFetchedAt: number | null
  refresh: () => Promise<void>
  canAccessPage: (pageKey: string) => boolean
  getPageDecision: (pageKey: string) => EffectiveDecision | null
  getRouteGate: (pathname: string, expectedSurface?: DashboardAudience) => RouteGateResult
}

const DashboardAccessContext = createContext<DashboardAccessContextValue | null>(null)

const POLL_INTERVAL_MS = 30_000
const STALE_ROUTE_REFRESH_MS = 5_000

function rolesOf(user: any): string[] {
  if (!user) return []
  if (Array.isArray(user.roles) && user.roles.length > 0) return user.roles
  if (user.role) return [user.role]
  return []
}

export function DashboardAccessProvider({ children }: { children: ReactNode }) {
  const { user, isLoading: authLoading } = useAuth()
  const location = useLocation()
  const pathname = location.pathname

  const resolution = useMemo(() => resolveAudienceFromRoles(rolesOf(user)), [user])
  const expectedAudience = resolution.audience
  const userId = user?.id ?? null
  const isExcludedPath = pathname.startsWith('/admin') || pathname.startsWith('/preview')

  const [status, setStatus] = useState<DashboardAccessStatus>('idle')
  const [snapshot, setSnapshot] = useState<MemberDashboardAccessSnapshot | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [lastFetchedAt, setLastFetchedAt] = useState<number | null>(null)
  const [forceDeniedPageKey, setForceDeniedPageKey] = useState<string | null>(null)

  const snapshotRef = useRef<MemberDashboardAccessSnapshot | null>(null)
  const pathnameRef = useRef(pathname)
  const inFlightRef = useRef<Promise<void> | null>(null)
  const mountedRef = useRef(true)
  const forceDeniedRef = useRef<string | null>(null)
  const fetchKeyRef = useRef<string>('')
  const lastFetchedAtRef = useRef<number | null>(null)

  useEffect(() => {
    pathnameRef.current = pathname
  }, [pathname])

  useEffect(() => {
    snapshotRef.current = snapshot
  }, [snapshot])

  useEffect(() => {
    forceDeniedRef.current = forceDeniedPageKey
  }, [forceDeniedPageKey])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const refresh = useCallback(async () => {
    if (!userId || !expectedAudience || isExcludedPath || authLoading) return
    if (inFlightRef.current) return inFlightRef.current

    const key = `${userId}:${expectedAudience}`
    const promise = (async () => {
      try {
        const next = await fetchMyDashboardAccess()
        if (!mountedRef.current || fetchKeyRef.current !== key) return
        snapshotRef.current = next
        setSnapshot(next)
        setStatus('ready')
        setError(null)
        setLastFetchedAt(Date.now())
        // Forced denial clears on the next successful snapshot refresh; if the
        // page is still disabled the resolver will keep showing the screen.
        setForceDeniedPageKey(null)
        forceDeniedRef.current = null
      } catch (err: any) {
        if (!mountedRef.current || fetchKeyRef.current !== key) return
        if (!snapshotRef.current) {
          setStatus('error')
        }
        setError(err?.response?.data?.message || err?.message || 'Could not load dashboard access')
      }
    })()

    inFlightRef.current = promise
    void promise.then(() => {
      if (inFlightRef.current === promise) inFlightRef.current = null
    })
    return promise
  }, [userId, expectedAudience, isExcludedPath, authLoading])

  // Fetch/reset when identity or audience changes. Clear on logout/user change.
  useEffect(() => {
    const key = userId && expectedAudience ? `${userId}:${expectedAudience}` : ''
    if (fetchKeyRef.current !== key) {
      fetchKeyRef.current = key
      inFlightRef.current = null
      snapshotRef.current = null
      forceDeniedRef.current = null
      setSnapshot(null)
      setForceDeniedPageKey(null)
      setLastFetchedAt(null)
      setError(null)
      setStatus(key ? 'loading' : 'idle')
    }

    if (!userId || !expectedAudience || isExcludedPath || authLoading) {
      if (!userId && status !== 'idle') setStatus('idle')
      return
    }

    if (!snapshotRef.current) setStatus((prev) => (prev === 'ready' ? prev : 'loading'))
    void refresh()
  }, [userId, expectedAudience, isExcludedPath, authLoading, refresh])

  // Background poll (~30s) while authenticated.
  useEffect(() => {
    if (!userId || !expectedAudience || isExcludedPath || authLoading) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh()
    }, POLL_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [userId, expectedAudience, isExcludedPath, authLoading, refresh])

  // Focus / reconnect / visibility / bfcache refresh.
  useEffect(() => {
    if (!userId || !expectedAudience || isExcludedPath || authLoading) return
    const onFocus = () => void refresh()
    const onOnline = () => void refresh()
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    const onPageShow = () => void refresh()
    window.addEventListener('focus', onFocus)
    window.addEventListener('online', onOnline)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('online', onOnline)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [userId, expectedAudience, isExcludedPath, authLoading, refresh])

  // Navigation: clear forced denial; refresh if snapshot is stale (>5s).
  useEffect(() => {
    forceDeniedRef.current = null
    setForceDeniedPageKey(null)
    if (!userId || !expectedAudience || isExcludedPath || authLoading) return
    if (!snapshotRef.current) return
    const last = lastFetchedAtRef.current
    if (!last || Date.now() - last > STALE_ROUTE_REFRESH_MS) {
      void refresh()
    }
  }, [pathname, userId, expectedAudience, isExcludedPath, authLoading, refresh])

  useEffect(() => {
    lastFetchedAtRef.current = lastFetchedAt
  }, [lastFetchedAt])

  // Handle typed page-disabled 403s from page APIs.
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ pageKey?: string }>).detail
      const pageKey = detail?.pageKey
      if (!pageKey) return
      const currentSnapshot = snapshotRef.current
      const currentPath = pathnameRef.current
      const currentPageKey = currentSnapshot
        ? resolveRoute(currentSnapshot.surface, currentPath)?.page.key ?? null
        : null
      if (currentPageKey === pageKey) {
        forceDeniedRef.current = pageKey
        setForceDeniedPageKey(pageKey)
      }
      // Invalidate/refresh even for background requests; the current page is
      // only force-denied above when the rejected page matches this route.
      void refresh()
    }
    window.addEventListener('dashboard-access:page-disabled', handler as EventListener)
    return () => window.removeEventListener('dashboard-access:page-disabled', handler as EventListener)
  }, [refresh])

  const sections = useMemo(() => {
    if (!snapshot) return []
    return buildNavigationTree(snapshot.surface, snapshot.states)
  }, [snapshot])

  const canAccessPage = useCallback(
    (pageKey: string) => {
      if (!snapshot) return false
      if (forceDeniedPageKey === pageKey) return false
      return resolveEffectiveDecision(snapshot.surface, snapshot.states, pageKey)?.allowed === true
    },
    [snapshot, forceDeniedPageKey],
  )

  const getPageDecision = useCallback(
    (pageKey: string) => {
      if (!snapshot) return null
      return resolveEffectiveDecision(snapshot.surface, snapshot.states, pageKey)
    },
    [snapshot],
  )

  const getRouteGate = useCallback(
    (path: string, expectedSurface?: DashboardAudience): RouteGateResult => {
      if (status === 'loading' || status === 'idle') {
        return {
          status: 'loading',
          allowed: false,
          surface: snapshot?.surface ?? expectedSurface ?? expectedAudience,
          expectedAudience: expectedSurface ?? expectedAudience,
        }
      }
      if (status === 'error' || !snapshot) {
        return {
          status: 'error',
          allowed: false,
          surface: snapshot?.surface ?? expectedSurface ?? expectedAudience,
          expectedAudience: expectedSurface ?? expectedAudience,
        }
      }
      const surface = snapshot.surface
      if (expectedSurface && surface !== expectedSurface) {
        return {
          status: 'role-mismatch',
          allowed: false,
          surface,
          expectedAudience: expectedSurface,
        }
      }
      const match = resolveRoute(surface, path)
      if (!match) {
        return {
          status: 'unmapped',
          allowed: false,
          surface,
          expectedAudience: expectedSurface ?? expectedAudience,
        }
      }
      const decision = resolveEffectiveDecision(surface, snapshot.states, match.page.key)
      if (!decision) {
        return {
          status: 'unmapped',
          allowed: false,
          surface,
          expectedAudience: expectedSurface ?? expectedAudience,
          match,
        }
      }
      const forced = forceDeniedPageKey === match.page.key
      const allowed = decision.allowed && !forced
      return {
        status: allowed ? 'allowed' : 'denied',
        allowed,
        surface,
        expectedAudience: expectedSurface ?? expectedAudience,
        match,
        decision,
        forced,
      }
    },
    [status, snapshot, expectedAudience, forceDeniedPageKey],
  )

  const value: DashboardAccessContextValue = {
    status,
    surface: snapshot?.surface ?? null,
    expectedAudience,
    snapshot,
    sections,
    error,
    lastFetchedAt,
    refresh,
    canAccessPage,
    getPageDecision,
    getRouteGate,
  }

  return <DashboardAccessContext.Provider value={value}>{children}</DashboardAccessContext.Provider>
}

export function useDashboardAccess(): DashboardAccessContextValue {
  const ctx = useContext(DashboardAccessContext)
  if (!ctx) throw new Error('useDashboardAccess must be used within DashboardAccessProvider')
  return ctx
}
