import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../../contexts/AuthContext'
import { useDashboardAccess } from '../../../contexts/DashboardAccessContext'
import BottomSheet from '../../business/primitives/BottomSheet'
import DashboardAccessNav from '../../dashboard-access/DashboardAccessNav'

interface ConsumerMoreSheetProps {
    open: boolean
    onClose: () => void
}

export default function ConsumerMoreSheet({ open, onClose }: ConsumerMoreSheetProps) {
    const navigate = useNavigate()
    const location = useLocation()
    const { logout } = useAuth()
    const { sections } = useDashboardAccess()

    const handleNavigate = (to: string) => {
        onClose()
        navigate(to)
    }

    const handleLogout = async () => {
        onClose()
        await logout()
        navigate('/login', { replace: true })
    }

    return (
        <BottomSheet open={open} onClose={onClose} title="More">
            <div data-testid="consumer-more-sheet">
                <DashboardAccessNav
                    surface="customer"
                    sections={sections}
                    activePath={location.pathname}
                    variant="more"
                    ariaLabel="Customer more navigation"
                    onNavigate={handleNavigate}
                    onLogout={handleLogout}
                />
            </div>
        </BottomSheet>
    )
}
