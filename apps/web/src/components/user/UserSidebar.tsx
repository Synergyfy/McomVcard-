import { Link, useLocation, useNavigate } from 'react-router-dom'
import Logo from '../common/Logo'
import { useDashboardAccess } from '../../contexts/DashboardAccessContext'
import DashboardAccessNav from '../dashboard-access/DashboardAccessNav'

export default function UserSidebar() {
  const { sections, status, snapshot } = useDashboardAccess()
  const navigate = useNavigate()
  const location = useLocation()
  const surface = snapshot?.surface ?? 'business'

  return (
    <aside className="hidden lg:flex w-64 bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white flex-col shrink-0 h-screen sticky top-0 overflow-y-auto">
      <div className="px-6 py-5 border-b border-gray-200 dark:border-gray-800">
        <Link to={surface === 'customer' ? '/c/dashboard' : '/b/dashboard'}>
          <Logo />
        </Link>
      </div>

      {status === 'loading' || status === 'idle' ? (
        <div className="flex-1 space-y-2 p-4" aria-label="Loading navigation">
          {Array.from({ length: 7 }).map((_, index) => (
            <div key={index} className="h-9 animate-pulse rounded-lg bg-gray-100 motion-reduce:animate-none dark:bg-gray-800" />
          ))}
        </div>
      ) : (
        <DashboardAccessNav
          surface={surface}
          sections={sections}
          activePath={location.pathname}
          variant="sidebar"
          ariaLabel="Dashboard navigation"
          onNavigate={navigate}
          className="flex-1 py-4 px-3"
        />
      )}
    </aside>
  )
}
