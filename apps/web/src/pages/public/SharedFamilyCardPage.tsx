import { useState, useEffect } from 'react'
import { useParams, useLocation, Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import { familyService } from '../../services/familyCards'
import type { FamilyCardMember } from '../../services/familyCards'
import { cardProtectionService } from '../../services/cardProtection'
import type { CardProtectionState } from '../../services/cardProtection'
import { useAuth } from '../../contexts/AuthContext'
import SharedFamilyCardView from '../../components/public/SharedFamilyCardView'

export default function SharedFamilyCardPage() {
    const { id } = useParams()
    const location = useLocation()
    const { isAuthenticated, isLoading: authLoading } = useAuth()
    const memberId = id ?? ''
    const [member, setMember] = useState<FamilyCardMember | null>(null)
    const [protection, setProtection] = useState<CardProtectionState | null>(null)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        if (authLoading) return
        if (!isAuthenticated || !memberId) {
            setMember(null)
            setProtection(null)
            setLoading(false)
            return
        }

        let cancelled = false
        setLoading(true)
        familyService
            .getMember(memberId)
            .then(async (m) => {
                if (cancelled) return
                setMember(m || null)
                if (m) {
                    const state = await cardProtectionService.getState(m.cardId).catch(() => null)
                    if (!cancelled) setProtection(state)
                } else {
                    setProtection(null)
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setMember(null)
                    setProtection(null)
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false)
            })

        return () => {
            cancelled = true
        }
    }, [memberId, isAuthenticated, authLoading])

    if (authLoading || loading) {
        return <div className="min-h-screen bg-gray-50 dark:bg-gray-950 flex items-center justify-center"><div className="w-8 h-8 border-2 border-accent-500 border-t-transparent rounded-full animate-spin" /></div>
    }

    if (!member || !protection) {
        return (
            <div className="min-h-screen bg-gray-50 dark:bg-gray-950 flex items-center justify-center px-4 py-12">
                <Helmet>
                    <title>Family Card - MCOMVCard</title>
                </Helmet>
                <div className="max-w-md w-full rounded-3xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 shadow-sm p-8 text-center">
                    <div className="w-16 h-16 mx-auto rounded-2xl bg-accent-50 dark:bg-accent-500/10 flex items-center justify-center mb-4">
                        <svg className="w-8 h-8 text-accent-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                        </svg>
                    </div>
                    <h1 className="text-lg font-bold text-gray-900 dark:text-white">
                        Sign in or request family invite to view
                    </h1>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
                        {isAuthenticated
                            ? 'This family card could not be found or you do not have permission to view it.'
                            : 'Shared family cards are private. Sign in with your MCOM account or ask the card owner for a family invite link.'}
                    </p>
                    <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
                        {!isAuthenticated ? (
                            <Link
                                to={`/login?redirect=${encodeURIComponent(location.pathname)}`}
                                className="inline-flex items-center justify-center h-11 px-6 rounded-2xl bg-accent-500 text-white text-sm font-bold hover:bg-accent-600 transition-colors"
                            >
                                Sign in to view
                            </Link>
                        ) : (
                            <Link
                                to="/c/family"
                                className="inline-flex items-center justify-center h-11 px-6 rounded-2xl bg-accent-500 text-white text-sm font-bold hover:bg-accent-600 transition-colors"
                            >
                                My Family Cards
                            </Link>
                        )}
                        <Link
                            to="/"
                            className="inline-flex items-center justify-center h-11 px-6 rounded-2xl border border-gray-200 dark:border-gray-700 text-sm font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                        >
                            Back to home
                        </Link>
                    </div>
                </div>
            </div>
        )
    }

    const suspended = member.status === 'Suspended'

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-gray-950 transition-colors">
            <Helmet>
                <title>{member.name} - Family Card - MCOMVCard</title>
            </Helmet>

            <header className="sticky top-0 z-40 bg-white/80 dark:bg-gray-900/80 backdrop-blur-lg border-b border-gray-100 dark:border-gray-800">
                <div className="max-w-md lg:max-w-2xl mx-auto px-4 h-16 flex items-center justify-between">
                    <Link to="/" className="flex items-center gap-2.5">
                        <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-accent-500 to-accent-600 flex items-center justify-center">
                            <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                            </svg>
                        </span>
                        <span className="text-base font-extrabold tracking-tight text-gray-900 dark:text-white">MCOMVCard</span>
                    </Link>
                    <span className={`px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wide ${
                        suspended
                            ? 'bg-red-50 dark:bg-red-500/10 text-red-500'
                            : protection.expiresAt !== null && Date.now() > new Date(protection.expiresAt).getTime()
                                ? 'bg-red-50 dark:bg-red-500/10 text-red-500'
                                : 'bg-accent-50 dark:bg-accent-500/10 text-accent-600 dark:text-accent-400'
                    }`}>
                        {suspended ? 'Suspended' : protection.enabled ? 'Protected' : 'Family Card'}
                    </span>
                </div>
            </header>

            <div className="max-w-md lg:max-w-2xl mx-auto px-4 py-6 pb-16">
                {suspended ? (
                    <div className="text-center py-16">
                        <div className="w-16 h-16 mx-auto rounded-full bg-red-50 dark:bg-red-500/10 flex items-center justify-center mb-4">
                            <svg className="w-8 h-8 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                            </svg>
                        </div>
                        <h1 className="text-lg font-bold text-gray-900 dark:text-white">Card unavailable</h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">This family card has been suspended by the card owner.</p>
                    </div>
                ) : (
                    <SharedFamilyCardView member={member} protection={protection} />
                )}
            </div>

            <footer className="pb-8 text-center">
                <p className="text-xs text-gray-400 dark:text-gray-600">Powered by MCOM VCard</p>
            </footer>
        </div>
    )
}
