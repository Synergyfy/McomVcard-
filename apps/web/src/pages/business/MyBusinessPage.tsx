import { useState, useEffect } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import {
    businessService,
    type Business,
    type Notification,
    type Wallet,
    type Membership,
    type DashboardStats,
    type ActivityItem,
    type Season,
    type VCard,
} from '../../services/businessApi'
import { useCapabilities } from '../../hooks/useCapabilities'
import { useAuth } from '../../contexts/AuthContext'

const greeting = () => {
    const h = new Date().getHours()
    if (h < 12) return 'Good Morning'
    if (h < 17) return 'Good Afternoon'
    return 'Good Evening'
}

const walletIcon = 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z'
const vcardIcon = 'M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0'
const cardIcon = 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z'
const bookIcon = 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z'

function timeAgo(dateStr: string | null | undefined): string {
    if (!dateStr) return ''
    const timestamp = new Date(dateStr).getTime()
    if (!Number.isFinite(timestamp)) return ''
    const seconds = Math.floor((Date.now() - timestamp) / 1000)
    if (seconds < 60) return 'Just now'
    const minutes = Math.floor(seconds / 60)
    if (minutes < 60) return `${minutes}m ago`
    const hours = Math.floor(minutes / 60)
    if (hours < 24) return `${hours}h ago`
    const days = Math.floor(hours / 24)
    return `${days}d ago`
}

export default function BusinessHomePage() {
    const { user } = useAuth()
    const { can, capabilities } = useCapabilities()
    const isMcomLinked = Boolean(
        (user as { mcom_user_id?: string | null } | null)?.mcom_user_id ||
        (user?.access && user.access.source && user.access.source !== 'none'),
    )
    const [business, setBusiness] = useState<Business | null>(null)
    const [notifications, setNotifications] = useState<Notification[]>([])
    const [wallet, setWallet] = useState<Wallet | null>(null)
    const [memberships, setMemberships] = useState<Membership[]>([])
    const [stats, setStats] = useState<DashboardStats | null>(null)
    const [activity, setActivity] = useState<ActivityItem[]>([])
    const [season, setSeason] = useState<Season | null>(null)
    const [cards, setCards] = useState<VCard[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        async function fetchDashboard() {
            try {
                const [businesses, notifs, walletData, memberData, dashStats, activityData, seasons] = await Promise.all([
                    businessService.getMyBusinesses(),
                    // Feature-gated modules return 403 when the active plan or
                    // access pass does not include them. Treat those as empty
                    // so the rest of the dashboard still renders.
                    businessService.getNotifications().catch(() => []),
                    isMcomLinked ? businessService.getWallet().catch(() => null) : Promise.resolve(null),
                    businessService.getMyMemberships(),
                    businessService.getDashboardStats(),
                    businessService.getActivity(10),
                    businessService.getSeasons(),
                ])

                if (businesses.length > 0) {
                    const detailed = await businessService.getBusiness(businesses[0].id)
                    setBusiness(detailed)
                    const businessCards = await businessService.getVCardsByBusiness(businesses[0].id)
                    setCards(businessCards)
                }

                setNotifications(notifs)
                setWallet(walletData)
                setMemberships(memberData)
                setStats(dashStats)
                setActivity(activityData.items)
                setSeason(seasons.find(s => s.status === 'active') ?? seasons[0] ?? null)
            } catch {
                setError('Failed to load dashboard data')
            } finally {
                setLoading(false)
            }
        }
        fetchDashboard()
    }, [isMcomLinked])

    const vcardCount = cards.filter(c => c.type === 'BUSINESS_VCARD').length
    const businessCardCount = cards.filter(c => c.type === 'BUSINESS_CARD').length
    const businessCardName = cards.find(c => c.type === 'BUSINESS_CARD')?.name ?? 'No business card yet'
    const pendingAppointments = stats?.pendingAppointments ?? 0
    const activeMembership = memberships.find(m => m.status === 'active')

    const planStartedAt = activeMembership?.started_at ?? capabilities?.startedAt ?? null
    const planExpiresAt = activeMembership?.expires_at ?? capabilities?.expiresAt ?? null

    const membershipPct = (() => {
        const started = planStartedAt ? new Date(planStartedAt).getTime() : null
        const expires = planExpiresAt ? new Date(planExpiresAt).getTime() : null
        if (!started || !expires || expires <= started) return 0
        return Math.min(100, Math.max(0, Math.round(((Date.now() - started) / (expires - started)) * 100)))
    })()
    const membershipDaysLeft = planExpiresAt
        ? Math.max(0, Math.ceil((new Date(planExpiresAt).getTime() - Date.now()) / 86400000))
        : null
    const membershipTotalDays = planStartedAt && planExpiresAt
        ? Math.max(1, Math.ceil((new Date(planExpiresAt).getTime() - new Date(planStartedAt).getTime()) / 86400000))
        : null
    const seasonName = season?.name || 'No active season'
    const seasonDaysLeft = season?.ends_at
        ? Math.max(0, Math.ceil((new Date(season.ends_at).getTime() - Date.now()) / 86400000))
        : null

    const businessName = business?.name ?? 'Your Business'
    const categoryName = business?.category?.name ?? 'Business'
    const locationStr = business?.locations?.length
        ? [business.locations[0].city, business.locations[0].country].filter(Boolean).join(', ')
        : ''

    const membershipName = activeMembership?.tier?.name ?? capabilities?.planName ?? 'No membership level'
    const walletBalance = wallet?.balance ?? 0
    const walletCurrency = wallet?.currency ?? 'GBP'
    const symbol = walletCurrency === 'GBP' ? '\u00A3' : walletCurrency === 'USD' ? '$' : walletCurrency + ' '

    const mainCards = [
        { label: 'My VCard', subtitle: 'Digital profile, share, print & QR', value: vcardCount.toString(), icon: vcardIcon, gradient: 'from-orange-500 to-amber-500', to: '/b/vcards' },
        { label: 'My Card', subtitle: businessCardCount > 0 ? `${businessCardCount} active · ${businessCardName}` : 'No business card yet', value: businessCardCount.toString(), icon: cardIcon, gradient: 'from-slate-600 to-slate-800', to: '/b/cards' },
        { label: 'Appointments', subtitle: `${pendingAppointments} pending confirmation`, value: stats?.totalAppointments?.toString() ?? '--', icon: bookIcon, gradient: 'from-cyan-500 to-sky-600', to: '/b/appointments', capability: 'appointments' },
        { label: 'My Wallet', subtitle: wallet ? `${wallet.currency} balance` : 'Wallet not connected', value: wallet ? `${symbol}${walletBalance.toFixed(2)}` : '--', icon: walletIcon, gradient: 'from-emerald-500 to-teal-600', to: '/b/wallet', capability: 'wallet' },
    ]


    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <div className="text-center">
                    <div className="w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full animate-spin mx-auto" />
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-3">Loading your dashboard...</p>
                </div>
            </div>
        )
    }

    if (error) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <div className="text-center">
                    <p className="text-sm text-red-500">{error}</p>
                    <button onClick={() => window.location.reload()} className="mt-3 text-sm text-orange-600 underline">Retry</button>
                </div>
            </div>
        )
    }

    return (
        <div className="space-y-6 animate-fadeIn">
            <Helmet><title>Home - Business Dashboard - MCOMVCard</title></Helmet>

            <section>
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{greeting()}</h1>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Here's your business at a glance.</p>
            </section>

            {!business && (
                <section className="rounded-2xl border border-orange-200 bg-orange-50 p-5 dark:border-orange-500/30 dark:bg-orange-500/10">
                    <h2 className="text-base font-bold text-gray-900 dark:text-white">Set up your business profile</h2>
                    <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
                        Add your business name, contact details and location. Your VCard and business card use this information.
                    </p>
                    <Link
                        to="/b/settings"
                        className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-600"
                    >
                        Set up business profile
                    </Link>
                </section>
            )}

            <section className="bg-gradient-to-br from-orange-500 to-orange-600 rounded-2xl p-5 text-white shadow-lg shadow-orange-200 dark:shadow-none">
                <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur flex items-center justify-center text-2xl font-bold shrink-0">
                        {businessName.charAt(0)}
                    </div>
                    <div className="flex-1 min-w-0">
                        <p className="text-lg font-bold truncate">{businessName}</p>
                        <p className="text-xs text-white/80">{categoryName}{locationStr ? ` . ${locationStr}` : ''}</p>
                        <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-xs font-semibold">
                                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                                {membershipName}
                            </span>
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-xs font-semibold">
                                {seasonName}
                            </span>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-3 mt-4 pt-3 border-t border-white/20">
                    <div>
                        <p className="text-xs text-white/70">Season ends in</p>
                        <p className="text-lg font-bold">{seasonDaysLeft === null ? '—' : `${seasonDaysLeft} days`}</p>
                    </div>
                    <div>
                        <p className="text-xs text-white/70">Plan expires</p>
                        <p className="text-lg font-bold">{membershipDaysLeft === null ? 'N/A' : `${membershipDaysLeft} days`}</p>
                        {planExpiresAt && (
                            <p className="text-xs text-white/70">{new Date(planExpiresAt).toLocaleDateString()}</p>
                        )}
                    </div>
                </div>
                <div className="mt-3">
                    <div className="h-1.5 rounded-full bg-white/20 overflow-hidden">
                        <div className="h-full rounded-full bg-white transition-all duration-700" style={{ width: `${membershipPct}%` }} />
                    </div>
                    <div className="flex items-center justify-between mt-1.5 text-xs text-white/80">
                        <span>{membershipDaysLeft === null || membershipTotalDays === null ? 'Plan dates unavailable' : `${membershipDaysLeft} of ${membershipTotalDays} days left`}</span>
                        <Link to="/b/vcards" className="underline font-semibold">View membership</Link>
                    </div>
                </div>
            </section>

            <section>
                <SectionTitle>Your Business</SectionTitle>
                <div className="grid grid-cols-2 gap-3">
                    {mainCards.filter((c) => !c.capability || can(c.capability)).map((c) => (
                        <Link key={c.label} to={c.to} className="group bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm p-4 hover:shadow-md transition-all">
                            <div className="flex items-center justify-between mb-2">
                                <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${c.gradient} flex items-center justify-center text-white shadow-sm group-hover:scale-105 transition-transform`}>
                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={c.icon} /></svg>
                                </div>
                                <svg className="w-4 h-4 text-gray-300 dark:text-gray-600 group-hover:text-orange-500 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                            </div>
                            <p className="text-lg font-bold text-gray-900 dark:text-white leading-tight">{c.value}</p>
                            <p className="text-sm font-semibold text-gray-900 dark:text-white mt-0.5">{c.label}</p>
                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{c.subtitle}</p>
                        </Link>
                    ))}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                    {can('customQrCodes') && (
                        <Link to="/b/qr" className="px-3 py-1.5 rounded-xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:border-orange-300">
                            Dynamic QR Manager
                        </Link>
                    )}
                    <Link to="/b/ecards" className="px-3 py-1.5 rounded-xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:border-orange-300">
                        Issue eCards
                    </Link>
                    <Link to="/b/distribution" className="px-3 py-1.5 rounded-xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:border-orange-300">
                        Consumer Distribution
                    </Link>
                    <Link to="/b/catalog" className="px-3 py-1.5 rounded-xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:border-orange-300">
                        Catalog &amp; Shareable Content
                    </Link>
                </div>
            </section>

            <section>
                <SectionTitle>For You</SectionTitle>
                <div className="space-y-3">
                    {notifications.length === 0 && (
                        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm p-4"><p className="text-sm text-gray-500 dark:text-gray-400">No notifications yet.</p></div>
                    )}
                    {notifications.slice(0, 10).map((n) => (
                        <div key={n.id} className="flex items-start gap-3 p-4 rounded-2xl border shadow-sm bg-blue-50/80 dark:bg-blue-900/10 border-blue-100 dark:border-blue-900/40">
                            <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400">
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                            </div>
                            <div className="min-w-0 flex-1">
                                <p className="text-sm font-semibold text-gray-900 dark:text-white">{n.title}</p>
                                {n.message && <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{n.message}</p>}
                            </div>
                            <span className="text-xs text-gray-400 shrink-0">{timeAgo(n.created_at ?? n.createdAt)}</span>
                        </div>
                    ))}
                </div>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section>
                    <div className="flex items-center justify-between mb-3">
                        <SectionTitle>Recent Activity</SectionTitle>
                    </div>
                    <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm divide-y divide-gray-100 dark:divide-gray-800">
                        {activity.length === 0 && <div className="p-4 text-center"><p className="text-sm text-gray-500 dark:text-gray-400">No recent activity yet.</p></div>}
                        {activity.slice(0, 5).map(a => (
                            <div key={a.id} className="flex items-start gap-3 p-3.5">
                                <div className="w-9 h-9 rounded-lg bg-gray-100 dark:bg-gray-800 flex items-center justify-center shrink-0"><ActivityIcon type={a.type} /></div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-medium text-gray-900 dark:text-white">{a.title}</p>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{a.description}</p>
                                </div>
                                <span className="text-xs text-gray-400 shrink-0">{timeAgo(a.created_at ?? a.createdAt)}</span>
                            </div>
                        ))}
                    </div>
                </section>

            </div>
        </div>
    )
}

function SectionTitle({ children }: { children: ReactNode }) {
    return <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-3">{children}</h2>
}

function ActivityIcon({ type }: { type: string }) {
    const icons: Record<string, string> = {
        scan: 'M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h.01M5 20H4m0-4h.01M6 4h.01M8 4h.01M4 8h.01M20 8h.01M20 4h.01M20 12h.01',
        share: 'M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z',
        redeem: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z',
        exchange: 'M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4',
        update: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
        view: 'M15 12a3 3 0 11-6 0 3 3 0 016 0zM2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z',
        system: 'M13 10V3L4 14h7v7l9-11h-7z',
    }
    return (
        <svg className="w-4 h-4 text-gray-500 dark:text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={icons[type] || icons.system} />
        </svg>
    )
}
