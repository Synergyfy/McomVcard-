import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../../contexts/AuthContext'
import BottomSheet from '../../business/primitives/BottomSheet'

interface ConsumerMoreSheetProps {
    open: boolean
    onClose: () => void
}

export default function ConsumerMoreSheet({ open, onClose }: ConsumerMoreSheetProps) {
    const navigate = useNavigate()
    const { logout } = useAuth()

    const items = [
        {
            label: 'My VCard',
            icon: 'M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0',
            to: '/c/vcard',
            color: 'text-accent-500 bg-accent-50 dark:bg-accent-500/10',
        },
        {
            label: 'Family & Friends',
            icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
            to: '/c/family',
            color: 'text-blue-600 bg-blue-50 dark:bg-blue-500/10',
        },
        {
            label: 'My Wallet',
            icon: 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z',
            to: '/c/wallet',
            color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10',
        },
        {
            label: 'My Appointments',
            icon: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
            to: '/c/bookings',
            color: 'text-cyan-600 bg-cyan-50 dark:bg-cyan-500/10',
        },
        {
            label: 'Notices & Updates',
            icon: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9',
            to: '/c/notifications',
            color: 'text-purple-600 bg-purple-50 dark:bg-purple-500/10',
        },
        {
            label: 'Settings',
            icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z',
            to: '/c/settings',
            color: 'text-gray-600 bg-gray-50 dark:bg-gray-800 dark:text-gray-300',
        },
    ]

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
            <div className="space-y-1">
                {items.map((item) => (
                    <button
                        key={item.to}
                        onClick={() => handleNavigate(item.to)}
                        className="w-full flex items-center gap-4 px-4 py-3.5 rounded-2xl hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors text-left"
                    >
                        <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${item.color}`}>
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={item.icon} />
                            </svg>
                        </span>
                        <span className="text-sm font-medium text-gray-900 dark:text-white">{item.label}</span>
                    </button>
                ))}

                <div className="border-t border-gray-100 dark:border-gray-800 my-2" />

                <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-4 px-4 py-3.5 rounded-2xl hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors text-left"
                >
                    <span className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                        </svg>
                    </span>
                    <span className="text-sm font-medium text-red-600 dark:text-red-400">Logout</span>
                </button>
            </div>
        </BottomSheet>
    )
}