import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'

interface GenericUnavailableProps {
  title?: string
  message?: string
  backTo?: string
  backLabel?: string
  onBack?: () => void
  className?: string
}

/**
 * Separate generic state for role-mismatched or unmapped dashboard routes.
 * Deliberately uses different wording from the admin-disabled restricted
 * screen (no Contact Account Manager CTA).
 */
export default function GenericUnavailable({
  title = "This page isn't available for your account",
  message = "You don't have access to this page with the account you're signed in with. Return to your dashboard to continue.",
  backTo = '/',
  backLabel = 'Back to Dashboard',
  onBack,
  className = '',
}: GenericUnavailableProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    const id = window.setTimeout(() => headingRef.current?.focus(), 0)
    return () => window.clearTimeout(id)
  }, [])

  const backClasses =
    'inline-flex min-h-[46px] items-center justify-center rounded-xl border border-gray-200 bg-white px-5 py-3 text-sm font-bold text-gray-700 transition-colors hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700'

  return (
    <section
      role="alert"
      aria-labelledby="dashboard-generic-unavailable-heading"
      data-testid="dashboard-generic-unavailable"
      className={`mx-auto flex min-h-[420px] w-full max-w-xl items-center justify-center px-4 py-10 ${className}`}
    >
      <div className="w-full rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-xl shadow-gray-200/50 dark:border-gray-700 dark:bg-gray-900 dark:shadow-none">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300">
          <svg className="h-8 w-8" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
          </svg>
        </div>
        <h1
          ref={headingRef}
          id="dashboard-generic-unavailable-heading"
          tabIndex={-1}
          className="mt-6 text-2xl font-extrabold tracking-tight text-gray-900 outline-none focus-visible:ring-2 focus-visible:ring-orange-500 dark:text-white"
        >
          {title}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{message}</p>
        <div className="mt-7 flex justify-center">
          {onBack ? (
            <button type="button" onClick={onBack} className={backClasses}>
              {backLabel}
            </button>
          ) : (
            <Link to={backTo} className={backClasses}>
              {backLabel}
            </Link>
          )}
        </div>
      </div>
    </section>
  )
}
