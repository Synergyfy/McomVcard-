import { useState, useEffect, useCallback } from 'react'
import { Helmet } from 'react-helmet-async'
import { consumerService } from '../../services/consumer'
import type { ConsumerProfile, NearbyOffer } from '../../services/consumer'
import { Link } from 'react-router-dom'
import ConsumerVCard from '../../components/consumer/ConsumerVCard'
import VCardSection from '../../components/consumer/home/VCardSection'
import WalletSummary from '../../components/consumer/WalletSummary'
import FamilyPreview from '../../components/consumer/FamilyPreview'
import NearbyOffers from '../../components/consumer/NearbyOffers'

function formatDate(value: string): string {
    const parsed = new Date(value)
    return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })
}

function getGreeting(): string {
    const h = new Date().getHours()
    if (h < 12) return 'Good Morning'
    if (h < 17) return 'Good Afternoon'
    return 'Good Evening'
}


export default function ConsumerHomePage() {
    const [profile, setProfile] = useState<ConsumerProfile | null>(null)
    const [offers, setOffers] = useState<NearbyOffer[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(false)

    const loadDashboard = useCallback(() => {
        setLoading(true)
        setError(false)
        consumerService.getDashboard()
            .then((dashboard) => {
                setProfile(dashboard.profile)
                setOffers(dashboard.nearby_offers || [])
            })
            .catch(() => setError(true))
            .finally(() => setLoading(false))
    }, [])

    useEffect(() => {
        loadDashboard()
    }, [loadDashboard])

    // Exchange items fetch removed – not needed for dashboard

    if (loading) {
        return <div className="flex justify-center py-20"><div className="w-8 h-8 border-2 border-accent-500 border-t-transparent rounded-full animate-spin" /></div>
    }

    if (error || !profile) {
        return (
            <div className="rounded-3xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 p-10 text-center">
                <p className="text-sm font-semibold text-red-700 dark:text-red-300">We couldn't load your dashboard</p>
                <p className="text-xs text-red-700 dark:text-red-300 mt-1">Check your connection and try again.</p>
                <button
                    onClick={loadDashboard}
                    className="mt-5 inline-flex items-center justify-center px-6 h-11 rounded-2xl bg-accent-500 text-white text-sm font-bold active:scale-[0.98] transition-transform"
                >
                    Try again
                </button>
            </div>
        )
    }

    return (
        <div className="space-y-4 pb-2 lg:space-y-6">
            <Helmet><title>My MCOMVCard - MCOM VCard</title></Helmet>

            {/* Page header */}
            <div className="pt-1 lg:flex lg:items-end lg:justify-between">
                <div>
                    <p className="text-[13px] text-gray-500 dark:text-gray-400">{getGreeting()},</p>
                    <h1 className="text-xl font-bold text-gray-900 dark:text-white leading-tight">{profile.name.split(' ')[0]}</h1>
                    <p className="text-xs text-accent-700 dark:text-accent-400 font-semibold mt-0.5">
                        {profile.membership && profile.membership !== 'No membership' ? `Your ${profile.membership} Card` : 'Your MCOM VCard'}
                    </p>
                </div>
                <div className="hidden lg:block text-right text-xs text-gray-600 dark:text-gray-300">
                    <p>Member since {formatDate(profile.joined)}</p>
                    <p className="mt-0.5">{profile.primaryIssuingBusiness}</p>
                </div>
            </div>

            {/* Dashboard grid */}
            <div className="lg:grid lg:grid-cols-3 lg:gap-5 lg:items-start">
                <div className="space-y-4 lg:space-y-5 lg:col-span-2">
                    <ConsumerVCard profile={profile} />
                    <VCardSection />
                    <WalletSummary wallet={profile.wallet} />
                    <div className="mt-4">
                        <h3 className="text-base font-bold text-gray-900 dark:text-white mb-2">Membership Overview</h3>
                        <div className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm p-4">
                            <div className="flex items-center justify-between gap-3 mb-4">
                                <div className="flex items-center gap-2 min-w-0">
                                    <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200 border border-amber-200 dark:border-amber-500/30 text-xs font-bold whitespace-nowrap">{profile.membership}</span>
                                    <span className="text-sm font-medium text-gray-700 dark:text-gray-300 truncate">{profile.membershipStatus}</span>
                                </div>
                                <Link to="/c/progress" className="text-xs font-semibold text-accent-600 dark:text-accent-400 hover:underline shrink-0">View progress</Link>
                            </div>
                            <div className="grid grid-cols-2 gap-3 mb-3">
                                <div className="rounded-2xl bg-gray-50 dark:bg-gray-800/60 p-3">
                                    <p className="text-xs text-gray-600 dark:text-gray-300 font-medium">Family &amp; Friends</p>
                                    <p className="text-lg font-extrabold text-gray-900 dark:text-white mt-0.5">
                                        {profile.allocatedAdditionalCards} <span className="text-sm font-semibold text-gray-500 dark:text-gray-400">of {profile.additionalEntitlements}</span>
                                    </p>
                                </div>
                                <div className="rounded-2xl bg-gray-50 dark:bg-gray-800/60 p-3">
                                    <p className="text-xs text-gray-600 dark:text-gray-300 font-medium">Available Slots</p>
                                    <p className="text-lg font-extrabold text-gray-900 dark:text-white mt-0.5">
                                        {Math.max(profile.additionalEntitlements - profile.allocatedAdditionalCards, 0)}
                                    </p>
                                </div>
                            </div>
                            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-100 dark:border-gray-800">
                                <Link to="/c/ecards" className="text-center py-2 rounded-xl bg-gray-50 dark:bg-gray-800 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-orange-50 hover:text-orange-700 dark:hover:bg-orange-500/10 transition-colors">
                                    My eCards
                                </Link>
                                <Link to="/c/progress" className="text-center py-2 rounded-xl bg-gray-50 dark:bg-gray-800 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-orange-50 hover:text-orange-700 dark:hover:bg-orange-500/10 transition-colors">
                                    My Level
                                </Link>
                                <Link to="/c/actions" className="text-center py-2 rounded-xl bg-gray-50 dark:bg-gray-800 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-orange-50 hover:text-orange-700 dark:hover:bg-orange-500/10 transition-colors">
                                    Actions Hub
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>
                <div className="space-y-4 lg:space-y-5">
                    <FamilyPreview profile={profile} />
                    <NearbyOffers offers={offers} />
                </div>
            </div>
        </div>
    )
}
