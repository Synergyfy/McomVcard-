import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../../contexts/AuthContext'
import { useDashboardAccess } from '../../../contexts/DashboardAccessContext'
import DashboardAccessNav from '../../dashboard-access/DashboardAccessNav'

interface BusinessMoreSheetProps {
    open: boolean
    onClose: () => void
}

export default function BusinessMoreSheet({ open, onClose }: BusinessMoreSheetProps) {
    const { sections } = useDashboardAccess()
    const { logout } = useAuth()
    const navigate = useNavigate()
    const location = useLocation()
    if (!open) return null

    const handleLogout = async () => {
        onClose()
        await logout()
        navigate('/login', { replace: true })
    }

    return (
        <div className="md:hidden fixed inset-0 z-50" data-testid="business-more-sheet">
            {/* Backdrop */}
            <button
                onClick={onClose}
                className="absolute inset-0 bg-black/40 backdrop-blur-sm animate-fadeIn"
                aria-label="Close menu"
            />
            {/* Sheet */}
            <div className="absolute bottom-0 inset-x-0 bg-white dark:bg-gray-900 rounded-t-3xl shadow-2xl pb-safe animate-slideDown max-h-[85vh] overflow-y-auto">
                <div className="flex justify-center pt-3 pb-1">
                    <div className="w-10 h-1 rounded-full bg-gray-300 dark:bg-gray-600" />
                </div>
                <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-800">
                    <h2 className="text-base font-semibold text-gray-900 dark:text-white">More</h2>
                </div>
                <div className="px-2 pt-2">
                    <DashboardAccessNav
                        surface="business"
                        sections={sections}
                        activePath={location.pathname}
                        variant="more"
                        ariaLabel="Business more navigation"
                        onNavigate={(href) => {
                            onClose()
                            navigate(href)
                        }}
                        onLogout={handleLogout}
                    />
                </div>
                <div className="p-2 pt-0">
                    <button
                        onClick={onClose}
                        className="w-full py-3.5 min-h-[48px] rounded-xl bg-gray-100 dark:bg-gray-800 text-sm font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                    >
                        Close
                    </button>
                </div>
            </div>
        </div>
    )
}
