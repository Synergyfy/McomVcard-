import { useState } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import UserSidebar from './UserSidebar'
import UserHeader from './UserHeader'
import UserBottomNav from './UserBottomNav'
import DashboardAccessGate from '../dashboard-access/DashboardAccessGate'
import DashboardMobileDrawer from '../dashboard-access/DashboardMobileDrawer'
import { useAuth } from '../../contexts/AuthContext'
import { useDashboardAccess } from '../../contexts/DashboardAccessContext'

export default function UserLayout() {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const navigate = useNavigate()
  const { logout } = useAuth()
  const { snapshot } = useDashboardAccess()
  const surface = snapshot?.surface ?? 'business'

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="flex h-screen bg-gray-50 dark:bg-gray-950 transition-colors">
      <UserSidebar />
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <UserHeader onOpenNav={() => setDrawerOpen(true)} />
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 pb-24 lg:pb-6">
          <DashboardAccessGate>
            <Outlet />
          </DashboardAccessGate>
        </main>
        <UserBottomNav />
      </div>
      <DashboardMobileDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        surface={surface}
        onLogout={handleLogout}
      />
    </div>
  )
}
