import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { getDeniedCopy, getDashboardLandingPath, type DashboardAudience } from '@mcom/dashboard-access-catalog'
import { getAccountManagerUrl } from '../../services/accountManager'

interface AccessDeniedProps {
  pageLabel: string
  pageKey?: string
  surface?: DashboardAudience
  /** Preview overrides navigation without requiring a router navigation. */
  onBackToDashboard?: () => void
  className?: string
}

/**
 * Shared restricted screen for admin-disabled pages.
 *
 * Used by the real route gate and the isolated admin preview. The copy,
 * heading and primary CTA are intentionally identical in both.
 */
export default function AccessDenied({
  pageLabel,
  pageKey,
  surface = 'business',
  onBackToDashboard,
  className = '',
}: AccessDeniedProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const copy = getDeniedCopy(pageLabel)
  const accountManagerUrl = getAccountManagerUrl()
  const landingPath = getDashboardLandingPath(surface)

  useEffect(() => {
    // Move keyboard/screen-reader focus to the restricted heading so a denied
    // navigation is announced immediately. Respect reduced motion via CSS.
    const id = window.setTimeout(() => headingRef.current?.focus(), 0)
    return () => window.clearTimeout(id)
  }, [pageKey, pageLabel])

  const backClasses =
    'inline-flex min-h-[46px] items-center justify-center rounded-xl border border-gray-200 bg-white px-5 py-3 text-sm font-bold text-gray-700 transition-colors hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700'

  return (
    <section
      role="alert"
      aria-labelledby="dashboard-access-denied-heading"
      data-testid="dashboard-access-denied"
      data-page-key={pageKey}
      className={`dashboard-access-denied animate-access-denied-in mx-auto flex min-h-[420px] w-full max-w-xl items-center justify-center px-4 py-10 ${className}`}
    >
      <div className="w-full rounded-2xl border border-orange-100 bg-white p-8 text-center shadow-xl shadow-orange-100/40 dark:border-orange-500/25 dark:bg-gray-900 dark:shadow-none">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-orange-600 text-white shadow-lg shadow-orange-200 dark:shadow-none">
          <svg className="h-8 w-8" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M16.5 10.5V7.5a4.5 4.5 0 10-9 0v3m-1.5 0h12a1.5 1.5 0 011.5 1.5v6A1.5 1.5 0 0118 19.5H6a1.5 1.5 0 01-1.5-1.5v-6A1.5 1.5 0 016 10.5h12z" />
          </svg>
        </div>

        <h1
          ref={headingRef}
          id="dashboard-access-denied-heading"
          tabIndex={-1}
          className="mt-6 text-2xl font-extrabold tracking-tight text-gray-900 outline-none focus-visible:ring-2 focus-visible:ring-orange-500 dark:text-white"
        >
          {copy.heading}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{copy.message}</p>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <a
            href={accountManagerUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="contact-account-manager"
            className="inline-flex min-h-[46px] items-center justify-center rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-orange-200 transition-opacity hover:opacity-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 dark:shadow-none"
          >
            Contact Account Manager
          </a>
          {onBackToDashboard ? (
            <button type="button" onClick={onBackToDashboard} className={backClasses}>
              Back to Dashboard
            </button>
          ) : (
            <Link to={landingPath} className={backClasses}>
              Back to Dashboard
            </Link>
          )}
        </div>
      </div>
    </section>
  )
}
