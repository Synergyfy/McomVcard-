import type { ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import {
  getDashboardLandingPath,
  type DashboardAudience,
} from '@mcom/dashboard-access-catalog'
import { useDashboardAccess } from '../../contexts/DashboardAccessContext'
import AccessDenied from './AccessDenied'
import GenericUnavailable from './GenericUnavailable'

function AccessShellSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="dashboard-access-loading"
      className="mx-auto w-full max-w-5xl space-y-4 p-2 motion-reduce:animate-none"
    >
      <span className="sr-only">Loading dashboard access…</span>
      <div className="h-8 w-56 animate-pulse rounded-lg bg-gray-200 motion-reduce:animate-none dark:bg-gray-800" />
      <div className="h-24 animate-pulse rounded-2xl bg-gray-200 motion-reduce:animate-none dark:bg-gray-800" />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="h-36 animate-pulse rounded-2xl bg-gray-200 motion-reduce:animate-none dark:bg-gray-800" />
        <div className="h-36 animate-pulse rounded-2xl bg-gray-200 motion-reduce:animate-none dark:bg-gray-800" />
      </div>
    </div>
  )
}

function AccessLoadError({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  return (
    <section
      role="alert"
      data-testid="dashboard-access-error"
      className="mx-auto flex min-h-[360px] w-full max-w-xl items-center justify-center px-4 py-10"
    >
      <div className="w-full rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-sm dark:border-amber-500/30 dark:bg-gray-900">
        <h1 className="text-xl font-extrabold text-gray-900 dark:text-white">
          We couldn't verify your dashboard access
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
          Your dashboard is locked until access settings can be loaded. Check your connection and try again.
        </p>
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-orange-200 disabled:opacity-60 dark:shadow-none"
        >
          {retrying ? 'Retrying…' : 'Retry'}
        </button>
      </div>
    </section>
  )
}

interface DashboardAccessGateProps {
  /** Audience expected by this layout; the server snapshot must agree. */
  surface?: DashboardAudience
  children: ReactNode
}

/**
 * Route-level gate rendered inside each dashboard layout.
 *
 * Never mounts the matched page (`children` / `<Outlet />`) until auth and the
 * access snapshot are ready and the current pathname resolves to an allowed
 * page node. Deep links and browser history stay on the denied URL.
 */
export default function DashboardAccessGate({ surface, children }: DashboardAccessGateProps) {
  const location = useLocation()
  const { status, refresh, getRouteGate, expectedAudience } = useDashboardAccess()

  if (status === 'idle' && !expectedAudience) {
    return <GenericUnavailable backTo="/" />
  }

  if (status === 'loading' || status === 'idle') {
    return <AccessShellSkeleton />
  }

  if (status === 'error') {
    return <AccessLoadError onRetry={() => void refresh()} retrying={false} />
  }

  const gate = getRouteGate(location.pathname, surface)

  if (gate.status === 'role-mismatch' || gate.status === 'unmapped') {
    const backTo =
      gate.expectedAudience ? getDashboardLandingPath(gate.expectedAudience) : expectedAudience ? getDashboardLandingPath(expectedAudience) : '/'
    return (
      <GenericUnavailable
        title={gate.status === 'unmapped' ? "This page isn't available" : undefined}
        backTo={backTo}
      />
    )
  }

  if (gate.status === 'denied' && gate.match) {
    return (
      <AccessDenied
        pageLabel={gate.match.page.label}
        pageKey={gate.match.page.key}
        surface={gate.surface ?? surface}
      />
    )
  }

  if (!gate.allowed || !gate.match) {
    return <GenericUnavailable backTo={expectedAudience ? getDashboardLandingPath(expectedAudience) : '/'} />
  }

  return <>{children}</>
}
