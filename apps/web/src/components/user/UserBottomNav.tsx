import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import UserMoreSheet from './UserMoreSheet'
import { useDashboardAccess } from '../../contexts/DashboardAccessContext'
import DashboardAccessNav from '../dashboard-access/DashboardAccessNav'

export default function UserBottomNav() {
    const [moreOpen, setMoreOpen] = useState(false)
    const { sections, status, snapshot } = useDashboardAccess()
    const navigate = useNavigate()
    const location = useLocation()
    const surface = snapshot?.surface ?? 'business'

    return (
        <>
            <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 pb-safe">
                {status === 'ready' ? (
                    <DashboardAccessNav
                        surface={surface}
                        sections={sections}
                        activePath={location.pathname}
                        variant="bottom"
                        ariaLabel="Bottom navigation"
                        onNavigate={navigate}
                        onMore={() => setMoreOpen(true)}
                    />
                ) : (
                    <div className="flex h-16 items-center justify-around px-2" aria-label="Loading navigation">
                        {Array.from({ length: 5 }).map((_, index) => (
                            <div key={index} className="h-8 w-12 animate-pulse rounded-lg bg-gray-100 motion-reduce:animate-none dark:bg-gray-800" />
                        ))}
                    </div>
                )}
            </nav>
            <UserMoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} />
        </>
    )
}
