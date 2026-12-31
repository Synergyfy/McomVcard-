import { useState, useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import Logo from '../../common/Logo'
import { businessService, type Business, type Membership } from '../../../services/businessApi'
import { useAuth } from '../../../contexts/AuthContext'
import { useCapabilities } from '../../../hooks/useCapabilities'
import { useDashboardAccess } from '../../../contexts/DashboardAccessContext'
import DashboardAccessNav from '../../dashboard-access/DashboardAccessNav'

export default function BusinessSidebar() {
    const { user } = useAuth()
    const [business, setBusiness] = useState<Business | null>(null)
    const [membership, setMembership] = useState<Membership | null>(null)
    const { capabilities } = useCapabilities()
    const { sections, status } = useDashboardAccess()
    const navigate = useNavigate()
    const location = useLocation()

    useEffect(() => {
        async function load() {
            try {
                const businesses = await businessService.getMyBusinesses()
                if (businesses.length > 0) {
                    const detailed = await businessService.getBusiness(businesses[0].id)
                    setBusiness(detailed)
                }
                const memberships = await businessService.getMyMemberships()
                const active = memberships.find(m => m.status === 'active')
                if (active) setMembership(active)
            } catch {
                // stay with null
            }
        }
        load()
    }, [])

    const displayName = business?.name || user?.company_name || 'Your Business'
    const categoryName = business?.sector || business?.category?.name || user?.company_industry || 'Business'
    const tierName = membership?.tier?.name || capabilities?.planName || 'No membership'

    return (
        <aside className="hidden md:flex w-64 bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white flex-col shrink-0 h-screen sticky top-0 overflow-y-auto">
            <div className="px-6 py-5 border-b border-gray-200 dark:border-gray-800">
                <Logo />
            </div>

            {/* Business identity mini-card */}
            <div className="px-4 py-4 border-b border-gray-200 dark:border-gray-800">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-400 to-orange-600 flex items-center justify-center text-white font-bold text-sm shrink-0">
                        {displayName.charAt(0)}
                    </div>
                    <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{displayName}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{categoryName}</p>
                    </div>
                </div>
            </div>

            {status === 'loading' || status === 'idle' ? (
                <div className="flex-1 space-y-2 p-4" aria-label="Loading navigation">
                    {Array.from({ length: 7 }).map((_, index) => (
                        <div key={index} className="h-9 animate-pulse rounded-lg bg-gray-100 motion-reduce:animate-none dark:bg-gray-800" />
                    ))}
                </div>
            ) : (
                <DashboardAccessNav
                    surface="business"
                    sections={sections}
                    activePath={location.pathname}
                    variant="sidebar"
                    ariaLabel="Business dashboard navigation"
                    onNavigate={navigate}
                    className="flex-1 py-4 px-3"
                />
            )}

            {/* Membership badge — membership details live inside My VCard. */}
            <Link
                to="/b/vcards"
                className="mx-4 mb-3 rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 text-white p-4"
            >
                <p className="text-xs text-white/80">{tierName}</p>
                <p className="text-lg font-bold">
                    {membership
                        ? membership.expires_at
                            ? `${Math.max(0, Math.ceil((new Date(membership.expires_at).getTime() - Date.now()) / 86400000))} days left`
                            : 'Active'
                        : 'Assigned by Admin'}
                </p>
            </Link>

            <div className="px-4 py-4 border-t border-gray-200 dark:border-gray-800">
                <p className="text-xs text-gray-400 dark:text-gray-500 leading-relaxed">
                    Managed by MCOM Solutions · Templates assigned by Admin
                </p>
            </div>
        </aside>
    )
}
