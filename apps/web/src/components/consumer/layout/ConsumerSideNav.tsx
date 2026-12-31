import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../../contexts/AuthContext'
import { useDashboardAccess } from '../../../contexts/DashboardAccessContext'
import { consumerService, type ConsumerProfile } from '../../../services/consumer'
import DashboardAccessNav from '../../dashboard-access/DashboardAccessNav'

export default function ConsumerSideNav() {
    const navigate = useNavigate()
    const location = useLocation()
    const { logout } = useAuth()
    const { sections, status } = useDashboardAccess()
    const [profile, setProfile] = useState<ConsumerProfile | null>(null)

    useEffect(() => {
        consumerService.getProfile().then(setProfile).catch(() => {})
    }, [])

    const handleLogout = async () => {
        await logout()
        navigate('/login', { replace: true })
    }

    return (
        <div className="flex flex-col h-full">
            <Link to="/c/dashboard" className="flex items-center gap-2.5 px-5 h-16 border-b border-gray-100 dark:border-gray-800 shrink-0">
                <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-accent-500 to-accent-600 flex items-center justify-center">
                    <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                    </svg>
                </span>
                <span className="text-base font-extrabold tracking-tight text-gray-900 dark:text-white">MCOMVCard</span>
            </Link>

            {status === 'loading' || status === 'idle' ? (
                <div className="flex-1 space-y-2 px-3 py-4" aria-label="Loading navigation">
                    {Array.from({ length: 7 }).map((_, index) => (
                        <div key={index} className="h-10 animate-pulse rounded-xl bg-gray-100 motion-reduce:animate-none dark:bg-gray-800" />
                    ))}
                </div>
            ) : (
                <DashboardAccessNav
                    surface="customer"
                    sections={sections}
                    activePath={location.pathname}
                    variant="sidebar"
                    ariaLabel="Customer dashboard navigation"
                    onNavigate={navigate}
                    className="flex-1 px-3 py-4"
                />
            )}

            <div className="p-3 border-t border-gray-100 dark:border-gray-800 shrink-0">
                <Link to="/c/settings" className="flex items-center gap-3 p-3 rounded-2xl hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-accent-400 to-accent-600 flex items-center justify-center text-white font-bold text-sm shrink-0">
                        {profile?.name?.charAt(0) || '?'}
                    </div>
                    <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{profile?.name || 'Loading…'}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{profile?.membership || ''}</p>
                    </div>
                </Link>
                <button
                    type="button"
                    onClick={handleLogout}
                    className="mt-1 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                    </svg>
                    Log out
                </button>
            </div>
        </div>
    )
}
