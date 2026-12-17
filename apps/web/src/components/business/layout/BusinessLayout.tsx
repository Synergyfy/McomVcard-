import { useEffect, useState } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import BusinessSidebar from './BusinessSidebar'
import BusinessTopBar from './BusinessTopBar'
import BusinessBottomNav from './BusinessBottomNav'
import DashboardAccessGate from '../../dashboard-access/DashboardAccessGate'
import DashboardMobileDrawer from '../../dashboard-access/DashboardMobileDrawer'
import { useAuth } from '../../../contexts/AuthContext'

export default function BusinessLayout() {
    const { isAuthenticated, isLoading, logout } = useAuth()
    const navigate = useNavigate()
    const [drawerOpen, setDrawerOpen] = useState(false)

    useEffect(() => {
        if (!isLoading && !isAuthenticated) {
            navigate('/login', { replace: true })
        }
    }, [isAuthenticated, isLoading, navigate])

    if (isLoading) return null
    if (!isAuthenticated) return null

    const handleLogout = async () => {
        await logout()
        navigate('/login', { replace: true })
    }

    return (
        <div className="flex h-screen bg-gray-50 dark:bg-gray-950 transition-colors">
            <BusinessSidebar />
            <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
                <BusinessTopBar onOpenNav={() => setDrawerOpen(true)} />
                <main className="flex-1 overflow-y-auto overflow-x-hidden pb-20 md:pb-6">
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-6">
                        <DashboardAccessGate surface="business">
                            <Outlet />
                        </DashboardAccessGate>
                    </div>
                </main>
            </div>
            <BusinessBottomNav />
            <DashboardMobileDrawer
                open={drawerOpen}
                onClose={() => setDrawerOpen(false)}
                surface="business"
                onLogout={handleLogout}
            />
        </div>
    )
}
