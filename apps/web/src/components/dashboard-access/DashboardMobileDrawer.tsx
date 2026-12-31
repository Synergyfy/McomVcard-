import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { DashboardAudience } from '@mcom/dashboard-access-catalog'
import { useDashboardAccess } from '../../contexts/DashboardAccessContext'
import DashboardAccessNav from './DashboardAccessNav'

interface DashboardMobileDrawerProps {
  open: boolean
  onClose: () => void
  surface: DashboardAudience
  onLogout?: () => void
}

export default function DashboardMobileDrawer({ open, onClose, surface, onLogout }: DashboardMobileDrawerProps) {
  const { sections } = useDashboardAccess()
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 lg:hidden" data-testid="dashboard-mobile-drawer">
      <button
        type="button"
        aria-label="Close navigation menu"
        onClick={onClose}
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`${surface} navigation menu`}
        className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col overflow-y-auto bg-white p-4 shadow-2xl dark:bg-gray-900"
      >
        <div className="mb-3 flex items-center justify-between">
          <span className="text-sm font-bold text-gray-900 dark:text-white">Navigation</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <DashboardAccessNav
          surface={surface}
          sections={sections}
          activePath={location.pathname}
          variant="mobile-drawer"
          ariaLabel={`${surface} mobile navigation`}
          onNavigate={(href) => {
            onClose()
            navigate(href)
          }}
        />
        {onLogout && (
          <button
            type="button"
            onClick={() => {
              onClose()
              onLogout()
            }}
            className="mt-auto w-full rounded-xl bg-red-50 px-3 py-3 text-sm font-semibold text-red-600 dark:bg-red-500/10 dark:text-red-400"
          >
            Logout
          </button>
        )}
      </aside>
    </div>
  )
}
