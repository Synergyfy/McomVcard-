import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import ConsumerMoreSheet from './ConsumerMoreSheet'
import { useDashboardAccess } from '../../../contexts/DashboardAccessContext'
import DashboardAccessNav from '../../dashboard-access/DashboardAccessNav'

export default function ConsumerBottomNav() {
    const [moreOpen, setMoreOpen] = useState(false)
    const { sections, status } = useDashboardAccess()
    const navigate = useNavigate()
    const location = useLocation()

    return (
        <>
            <nav className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-white/95 dark:bg-gray-900/95 backdrop-blur-lg border-t border-gray-200 dark:border-gray-800 pb-safe">
                {status === 'ready' ? (
                    <DashboardAccessNav
                        surface="customer"
                        sections={sections}
                        activePath={location.pathname}
                        variant="bottom"
                        ariaLabel="Customer bottom navigation"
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
            <ConsumerMoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} />
        </>
    )
}
