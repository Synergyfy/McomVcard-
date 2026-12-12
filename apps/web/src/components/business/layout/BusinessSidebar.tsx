import { useState, useEffect } from 'react'
import { NavLink, Link } from 'react-router-dom'
import Logo from '../../common/Logo'
import { businessService, type Business, type Membership } from '../../../services/businessApi'
import { useCapabilities } from '../../../hooks/useCapabilities'

interface NavItem {
    to: string
    label: string
    icon: string
    end?: boolean
    /** Plan capability required to show this item. Undefined = always visible. */
    capability?: string
}

const mainNav: NavItem[] = [
    { to: '/b/dashboard', label: 'Dashboard', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6', end: true },
    { to: '/b/vcards', label: 'My VCard', icon: 'M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0' },
    { to: '/b/cards', label: 'My Card', icon: 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z' },
    { to: '/b/appointments', label: 'Appointments', icon: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z', capability: 'appointments' },
    { to: '/b/wallet', label: 'My Wallet', icon: 'M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z', capability: 'wallet' },
    { to: '/b/notifications', label: 'Notices & Updates', icon: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9', capability: 'notifications' },
    { to: '/b/settings', label: 'Settings', icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z' },
]

export default function BusinessSidebar() {
    const [business, setBusiness] = useState<Business | null>(null)
    const [membership, setMembership] = useState<Membership | null>(null)
    const { can, capabilities } = useCapabilities()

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

    const displayName = business?.name || 'Your Business'
    const categoryName = business?.category?.name || 'Business'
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
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">{categoryName}</p>
                    </div>
                </div>
            </div>

            <nav className="flex-1 py-4 px-3 space-y-0.5">
                {mainNav.filter((item) => !item.capability || can(item.capability)).map((item) => (
                    <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        className={({ isActive }) =>
                            `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${isActive
                                ? 'bg-gradient-to-r from-orange-500/10 to-orange-600/5 dark:from-orange-500/20 dark:to-orange-600/10 text-orange-600 dark:text-orange-400'
                                : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-700 dark:hover:text-gray-200'
                            }`
                        }
                    >
                        <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={item.icon} />
                        </svg>
                        <span>{item.label}</span>
                    </NavLink>
                ))}
            </nav>

            {/* Membership badge — membership details live inside My VCard. */}
            <Link
                to="/b/vcards"
                className="mx-4 mb-3 rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 text-white p-4"
            >
                <p className="text-[11px] text-white/80">{tierName}</p>
                <p className="text-lg font-bold">
                    {membership
                        ? membership.expires_at
                            ? `${Math.max(0, Math.ceil((new Date(membership.expires_at).getTime() - Date.now()) / 86400000))} days left`
                            : 'Active'
                        : 'Assigned by Admin'}
                </p>
            </Link>

            <div className="px-4 py-4 border-t border-gray-200 dark:border-gray-800">
                <p className="text-[11px] text-gray-400 dark:text-gray-500 leading-relaxed">
                    Managed by MCOM Solutions · Templates assigned by Admin
                </p>
            </div>
        </aside>
    )
}
