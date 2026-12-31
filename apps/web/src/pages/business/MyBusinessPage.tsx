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

function formatDate(value: string | null): string | null {
    if (!value) return null
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return null
    return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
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
    const [planOpen, setPlanOpen] = useState(false)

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
    const membershipExpired = Boolean(planExpiresAt && new Date(planExpiresAt).getTime() < Date.now())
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

    // Surface the details automatically when a renewal is close.
    useEffect(() => {
        if (!loading && membershipDaysLeft !== null && (membershipExpired || membershipDaysLeft <= 14)) {
            setPlanOpen(true)
        }
    }, [loading, membershipDaysLeft, membershipExpired])

    const businessName = business?.name || user?.company_name || 'Your Business'
    const categoryName = business?.sector || business?.category?.name || user?.company_industry || 'Business'

    const membershipName = activeMembership?.tier?.name ?? capabilities?.planName ?? 'No membership level'
    const planExpiryLabel = formatDate(planExpiresAt)
    const walletBalance = wallet?.balance ?? 0
    const walletCurrency = wallet?.currency ?? 'GBP'
    const symbol = walletCurrency === 'GBP' ? '\u00A3' : walletCurrency === 'USD' ? '$' : walletCurrency + ' '

    const mainCards = [
        { label: 'My VCard', subtitle: 'Digital profile, share, print & QR', value: vcardCount.toString(), icon: vcardIcon, gradient: 'from-orange-500 to-amber-500', to: '/b/vcards' },
        { label: 'My Card', subtitle: businessCardCount > 0 ? `${businessCardCount} active · ${businessCardName}` : 'No business card yet', value: businessCardCount.toString(), icon: cardIcon, gradient: 'from-slate-600 to-slate-800', to: '/b/cards' },
        { label: 'Appointments', subtitle: `${pendingAppointments} pending confirmation`, value: stats?.totalAppointments?.toString() ?? '--', icon: bookIcon, gradient: 'from-cyan-500 to-sky-600', to: '/b/appointments', capability: 'appointments' },
        { label: 'My Wallet', subtitle: wallet ? `${wallet.currency} balance` : 'Wallet not connected', value: wallet ? `${symbol}${walletBalance.toFixed(2)}` : '--', icon: walletIcon, gradient: 'from-emerald-500 to-teal-600', to: '/b/wallet', capability: 'wallet' },
    ]

    const quickLinks = [
        ...(can('customQrCodes') ? [{ to: '/b/qr', label: 'Dynamic QR Manager' }] : []),
        { to: '/b/ecards', label: 'Issue eCards' },
        { to: '/b/distribution', label: 'Consumer Distribution' },
        { to: '/b/catalog', label: 'Catalog & Shareable Content' },
    ]

    const visibleNotifications = notifications.slice(0, 5)
    const visibleActivity = activity.slice(0, 5)

    if (loading) {
        return (
            <div className="space-y-5 animate-pulse sm:space-y-6" aria-busy="true" aria-label="Loading dashboard">
                <div>
                    <div className="h-7 w-44 rounded-lg bg-gray-200 dark:bg-gray-800" />
                    <div className="mt-2.5 h-4 w-56 rounded bg-gray-100 dark:bg-gray-800/70" />
                </div>
                <div className="h-[68px] rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
                    <div className="flex items-center gap-3 p-4">
                        <div className="h-10 w-10 rounded-xl bg-gray-200 dark:bg-gray-700" />
                        <div className="flex-1 space-y-2">
                            <div className="h-3.5 w-32 rounded bg-gray-200 dark:bg-gray-700" />
                            <div className="h-3 w-24 rounded bg-gray-100 dark:bg-gray-700/60" />
                        </div>
                    </div>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                    {[0, 1, 2, 3].map((i) => (
                        <div key={i} className="h-32 rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800" />
                    ))}
                </div>
            </div>
        )
    }

    if (error) {
        return (
            <div className="flex min-h-[400px] items-center justify-center">
                <div className="text-center">
                    <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
                    <button onClick={() => window.location.reload()} className="mt-3 min-h-[44px] text-sm font-semibold text-orange-700 underline dark:text-orange-400">
                        Retry
                    </button>
                </div>
            </div>
        )
    }

    return (
        <div className="space-y-5 animate-fadeIn sm:space-y-6">
            <Helmet><title>Home - Business Dashboard - MCOMVCard</title></Helmet>

            <section className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                    <h1 className="text-xl font-bold tracking-tight text-gray-900 dark:text-white sm:text-2xl">{greeting()}</h1>
                    <p className="mt-1 truncate text-sm text-gray-500 dark:text-gray-400">
                        {business ? `${businessName} · ${categoryName}` : "Here's your business at a glance."}
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => setPlanOpen((open) => !open)}
                    aria-expanded={planOpen}
                    aria-controls="plan-details"
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 shadow-sm transition-colors hover:border-orange-300 hover:text-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:border-orange-500/50 dark:hover:text-orange-300"
                >
                    <svg className="h-4 w-4 text-orange-600 dark:text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={bookIcon} />
                    </svg>
                    Plan &amp; season
                    <svg className={`h-3.5 w-3.5 transition-transform duration-200 ${planOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                </button>
            </section>

            {planOpen && (
                <section id="plan-details" className="animate-slideDown rounded-2xl border border-gray-100 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-800">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-800 dark:bg-orange-500/10 dark:text-orange-300">
                            <span className="h-1.5 w-1.5 rounded-full bg-orange-500" />
                            {membershipName}
                        </span>
                        <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700 dark:bg-gray-700/60 dark:text-gray-200">
                            {seasonName}
                        </span>
                    </div>

                    <dl className="mt-3 grid grid-cols-2 gap-2 sm:gap-3">
                        <div className="rounded-xl bg-gray-50 px-3 py-2.5 dark:bg-gray-900/40">
                            <dt className="text-xs font-medium text-gray-500 dark:text-gray-400">Season ends in</dt>
                            <dd className="mt-0.5 text-base font-bold tabular-nums text-gray-900 dark:text-white">
                                {seasonDaysLeft === null ? '—' : `${seasonDaysLeft} days`}
                            </dd>
                        </div>
                        <div className="rounded-xl bg-gray-50 px-3 py-2.5 dark:bg-gray-900/40">
                            <dt className="text-xs font-medium text-gray-500 dark:text-gray-400">Plan expires</dt>
                            <dd className="mt-0.5 text-base font-bold tabular-nums text-gray-900 dark:text-white">
                                {membershipExpired ? 'Expired' : membershipDaysLeft === null ? 'N/A' : `${membershipDaysLeft} days`}
                            </dd>
                            {planExpiryLabel && (
                                <dd className="text-xs text-gray-500 dark:text-gray-400">{planExpiryLabel}</dd>
                            )}
                        </div>
                    </dl>

                    <div className="mt-3">
                        <div className="h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
                            <div
                                className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-400 transition-all duration-700"
                                style={{ width: `${membershipPct}%` }}
                            />
                        </div>
                        <div className="mt-1.5 flex items-center justify-between gap-3 text-xs">
                            <span className="tabular-nums text-gray-500 dark:text-gray-400">
                                {membershipExpired
                                    ? 'Plan has expired'
                                    : membershipDaysLeft === null || membershipTotalDays === null
                                        ? 'Plan dates unavailable'
                                        : `${membershipDaysLeft} of ${membershipTotalDays} days left`}
                            </span>
                            <Link to="/b/plans" className="shrink-0 font-semibold text-orange-700 hover:underline dark:text-orange-400">
                                View membership
                            </Link>
                        </div>
                    </div>
                </section>
            )}

            {!business && (
                <section className="rounded-2xl border border-orange-200 bg-orange-50 p-4 dark:border-orange-500/30 dark:bg-orange-500/10 sm:p-5">
                    <h2 className="text-base font-bold text-gray-900 dark:text-white">Set up your business profile</h2>
                    <p className="mt-1 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
                        Add your business name, contact details and location. Your VCard and business card use this information.
                    </p>
                    <Link
                        to="/b/settings"
                        className="mt-3 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-orange-700"
                    >
                        Set up business profile
                    </Link>
                </section>
            )}

            <section>
                <SectionTitle className="mb-3">{businessName}</SectionTitle>
                <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                    {mainCards.filter((c) => !c.capability || can(c.capability)).map((c) => (
                        <Link
                            key={c.label}
                            to={c.to}
                            className="group flex flex-col rounded-2xl border border-gray-100 bg-white p-3.5 shadow-sm transition-all hover:border-orange-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 dark:border-gray-700 dark:bg-gray-800 dark:hover:border-orange-500/40 sm:p-4"
                        >
                            <div className="mb-2.5 flex items-start justify-between gap-2">
                                <div className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${c.gradient} text-white shadow-sm transition-transform group-hover:scale-105 sm:h-10 sm:w-10`}>
                                    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={c.icon} /></svg>
                                </div>
                                <svg className="mt-1 h-4 w-4 shrink-0 text-gray-300 transition-all group-hover:translate-x-0.5 group-hover:text-orange-500 dark:text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                            </div>
                            <p className="text-xs font-medium text-gray-500 dark:text-gray-400">{c.label}</p>
                            <p className="mt-0.5 truncate text-lg font-bold tabular-nums leading-tight text-gray-900 dark:text-white">{c.value}</p>
                            <p className="mt-1 line-clamp-2 text-xs leading-snug text-gray-500 dark:text-gray-400">{c.subtitle}</p>
                        </Link>
                    ))}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                    {quickLinks.map((link) => (
                        <Link
                            key={link.to}
                            to={link.to}
                            className="inline-flex min-h-[36px] items-center rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 transition-colors hover:border-orange-300 hover:text-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:border-orange-500/50 dark:hover:text-orange-300"
                        >
                            {link.label}
                        </Link>
                    ))}
                </div>
            </section>

            <div className="grid grid-cols-1 gap-5 sm:gap-6 xl:grid-cols-2">
                <section>
                    <div className="mb-3 flex items-center justify-between gap-3">
                        <SectionTitle>For You</SectionTitle>
                        {notifications.length > visibleNotifications.length && can('notifications') && (
                            <Link to="/b/notifications" className="shrink-0 text-xs font-semibold text-orange-700 hover:underline dark:text-orange-400">
                                View all
                            </Link>
                        )}
                    </div>
                    {notifications.length === 0 ? (
                        <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-800">
                            <p className="text-sm text-gray-500 dark:text-gray-400">No notifications yet.</p>
                        </div>
                    ) : (
                        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
                            <div className="divide-y divide-gray-100 dark:divide-gray-700">
                                {visibleNotifications.map((n) => (
                                    <div key={n.id} className="flex items-start gap-3 p-3.5 sm:p-4">
                                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400">
                                            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-start justify-between gap-3">
                                                <p className="text-sm font-semibold leading-snug text-gray-900 dark:text-white">{n.title}</p>
                                                <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-gray-400 dark:text-gray-500">{timeAgo(n.created_at ?? n.createdAt)}</span>
                                            </div>
                                            {n.message && <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-gray-500 dark:text-gray-400">{n.message}</p>}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </section>

                <section>
                    <SectionTitle className="mb-3">Recent Activity</SectionTitle>
                    <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
                        {activity.length === 0 ? (
                            <p className="p-4 text-sm text-gray-500 dark:text-gray-400">No recent activity yet.</p>
                        ) : (
                            <div className="divide-y divide-gray-100 dark:divide-gray-700">
                                {visibleActivity.map((a) => (
                                    <div key={a.id} className="flex items-start gap-3 p-3.5 sm:p-4">
                                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-50 dark:bg-gray-900/60">
                                            <ActivityIcon type={a.type} />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-sm font-medium leading-snug text-gray-900 dark:text-white">{a.title}</p>
                                            <p className="mt-0.5 truncate text-xs text-gray-500 dark:text-gray-400">{a.description}</p>
                                        </div>
                                        <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-gray-400 dark:text-gray-500">{timeAgo(a.created_at ?? a.createdAt)}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </section>
            </div>
        </div>
    )
}

function SectionTitle({ children, className = '' }: { children: ReactNode; className?: string }) {
    return <h2 className={`text-base font-bold tracking-tight text-gray-900 dark:text-white sm:text-lg ${className}`}>{children}</h2>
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
        <svg className="h-4 w-4 text-gray-500 dark:text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={icons[type] || icons.system} />
        </svg>
    )
}
