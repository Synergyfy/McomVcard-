import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import {
    consumerService,
    type ConsumerMembershipInfo,
    type ConsumerProfile,
    type ConsumerProgressionSummary,
} from '../../services/consumer'
import { businessService, type Season } from '../../services/businessApi'
import ErrorState from '../../components/common/ErrorState'

function getMembershipGradient(membership: string): string {
    const m = membership.toLowerCase()
    if (m.includes('platinum')) return 'from-slate-600 via-slate-800 to-slate-950'
    if (m.includes('gold')) return 'from-amber-400 via-yellow-500 to-amber-700'
    if (m.includes('silver')) return 'from-slate-300 via-slate-400 to-slate-600'
    if (m.includes('bronze')) return 'from-amber-500 via-orange-600 to-amber-800'
    return 'from-accent-600 via-accent-700 to-accent-900'
}

function getLevelBadgeClass(level: string): string {
    const lower = level.toLowerCase()
    if (lower.includes('platinum')) return 'bg-gradient-to-br from-slate-600 via-slate-800 to-slate-950'
    if (lower.includes('gold')) return 'bg-gradient-to-br from-amber-400 via-yellow-500 to-amber-700'
    if (lower.includes('silver')) return 'bg-gradient-to-br from-slate-300 via-slate-400 to-slate-600'
    if (lower.includes('bronze')) return 'bg-gradient-to-br from-amber-500 via-orange-600 to-amber-800'
    return 'bg-gradient-to-br from-accent-500 to-accent-700'
}

interface FeatureItem {
    text: string
    note: string
}

function formatJoined(value: string): string {
    const parsed = new Date(value)
    return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function ConsumerMembershipPage() {
    const [profile, setProfile] = useState<ConsumerProfile | null>(null)
    const [progression, setProgression] = useState<ConsumerProgressionSummary | null>(null)
    const [membershipInfo, setMembershipInfo] = useState<ConsumerMembershipInfo | null>(null)
    const [activeSeason, setActiveSeason] = useState<Season | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(false)

    const loadProfile = () => {
        setLoading(true)
        setError(false)
        Promise.all([
            consumerService.getProfile(),
            consumerService.getProgression().catch(() => null),
            consumerService.getMembership().catch(() => null),
            businessService.getSeasons().catch(() => []),
        ])
            .then(([p, prog, mem, seasons]) => {
                setProfile(p)
                setProgression(prog)
                setMembershipInfo(mem)
                setActiveSeason(seasons.find((s) => s.status === 'active') ?? seasons[0] ?? null)
            })
            .catch(() => setError(true))
            .finally(() => setLoading(false))
    }

    useEffect(() => {
        loadProfile()
    }, [])

    if (loading) {
        return <div className="flex justify-center py-20"><div className="w-8 h-8 border-2 border-accent-500 border-t-transparent rounded-full animate-spin" /></div>
    }

    if (error || !profile) {
        return (
            <div>
                <Helmet><title>Membership - Consumer - MCOM VCard</title></Helmet>
                <h1 className="text-2xl font-extrabold text-gray-900 dark:text-white tracking-tight mb-6">My Membership</h1>
                <div className="lg:max-w-2xl">
                    <ErrorState title="We couldn't load your membership" message="Please try again in a moment." onRetry={loadProfile} />
                </div>
            </div>
        )
    }

    const currentTier = progression?.current_tier ?? null
    const level = currentTier?.name || profile.membership || 'Member'
    const seasonName = activeSeason?.name || 'Current Period'
    const seasonEnd = activeSeason?.ends_at ? formatJoined(activeSeason.ends_at) : (profile.expiresAt ? formatJoined(profile.expiresAt) : 'Ongoing')

    const features: FeatureItem[] = []
    if (currentTier) {
        features.push({
            text: `${currentTier.family_card_limit} Family subcard${currentTier.family_card_limit === 1 ? '' : 's'}`,
            note: 'Allocate shared wallet funds and eligible eCards to family members',
        })
        features.push({
            text: `${currentTier.friend_card_limit} Friend subcard${currentTier.friend_card_limit === 1 ? '' : 's'}`,
            note: 'Share gift eCards and offers with friends',
        })
        features.push(
            currentTier.e_card_allowed
                ? {
                    text: `Up to ${currentTier.max_e_cards} active eCard${currentTier.max_e_cards === 1 ? '' : 's'}`,
                    note: currentTier.e_card_max_value != null
                        ? `Up to £${Number(currentTier.e_card_max_value).toFixed(2)} max per eCard`
                        : 'No per-eCard value cap on this tier',
                }
                : {
                    text: 'eCards not included on this tier',
                    note: 'Progress to the next tier to unlock eCard benefits',
                },
        )
    } else {
        features.push({
            text: `${profile.familyCardLimit} Family subcard${profile.familyCardLimit === 1 ? '' : 's'}`,
            note: 'Allocate shared wallet funds and eligible eCards to family members',
        })
        features.push({
            text: `${profile.friendCardLimit} Friend subcard${profile.friendCardLimit === 1 ? '' : 's'}`,
            note: 'Share gift eCards and offers with friends',
        })
        if (profile.eCardFaceValue && profile.eCardFaceValue !== '—') {
            features.push({
                text: `eCard value: ${profile.eCardFaceValue}`,
                note: `Status: ${profile.eCardStatus || 'Active'}`,
            })
        }
    }

    if (membershipInfo?.tier?.discount_value && Number(membershipInfo.tier.discount_value) > 0) {
        const val = membershipInfo.tier.discount_type === 'percentage'
            ? `${membershipInfo.tier.discount_value}%`
            : `£${Number(membershipInfo.tier.discount_value).toFixed(2)}`
        features.push({
            text: `${val} member tier discount`,
            note: `Configured on ${membershipInfo.tier.name}`,
        })
    }

    const planFeatures = Array.from(
        new Set([
            ...(profile.plan?.features ?? []),
            ...(membershipInfo?.active?.features ?? []),
        ].filter(Boolean)),
    )
    for (const pf of planFeatures) {
        features.push({ text: pf, note: 'Included in your active plan' })
    }

    const totalAllowance = currentTier
        ? currentTier.family_card_limit + currentTier.friend_card_limit
        : profile.additionalEntitlements
    const familyLimit = currentTier ? currentTier.family_card_limit : profile.familyCardLimit
    const friendLimit = currentTier ? currentTier.friend_card_limit : profile.friendCardLimit

    const benefits = [
        { label: 'Family & Friend Cards', value: `${profile.allocatedAdditionalCards} of ${totalAllowance} used`, icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z' },
        { label: 'Cashback Rewards', value: `£${profile.wallet.cashback.toFixed(2)} earned`, icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
        { label: 'Points Balance', value: `${profile.wallet.points.toLocaleString()} pts`, icon: 'M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z' },
    ]

    return (
        <div className="space-y-4 pb-2">
            <Helmet><title>My Membership - Consumer - MCOM VCard</title></Helmet>

            <div>
                <h1 className="text-xl font-bold text-gray-900 dark:text-white">My Membership</h1>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">Your membership status, benefits and allowances</p>
            </div>

            {/* Current membership hero */}
            <div className={`relative overflow-hidden rounded-[28px] p-6 bg-gradient-to-br ${getMembershipGradient(level)} shadow-xl shadow-black/20`}>
                <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-white/10" />
                <div className="absolute -bottom-20 -left-10 w-52 h-52 rounded-full bg-black/10" />
                <div className="relative">
                    <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold uppercase tracking-wider text-white/70">Current Membership</p>
                        <span className="px-3 py-1 rounded-full bg-white/20 text-white text-xs font-bold border border-white/25">
                            {profile.membershipStatus}
                        </span>
                    </div>
                    <p className="text-3xl font-extrabold text-white mt-1">{level}</p>

                    <div className="mt-4 grid grid-cols-3 gap-2">
                        <div className="rounded-2xl bg-white/10 border border-white/15 p-3">
                            <p className="text-xs font-semibold uppercase tracking-wider text-white/60">Start date</p>
                            <p className="text-sm font-bold text-white mt-0.5">{formatJoined(profile.joined)}</p>
                        </div>
                        <div className="rounded-2xl bg-white/10 border border-white/15 p-3">
                            <p className="text-xs font-semibold uppercase tracking-wider text-white/60">Season</p>
                            <p className="text-sm font-bold text-white mt-0.5">{seasonName}</p>
                        </div>
                        <div className="rounded-2xl bg-white/10 border border-white/15 p-3">
                            <p className="text-xs font-semibold uppercase tracking-wider text-white/60">Ends</p>
                            <p className="text-sm font-bold text-white mt-0.5">{seasonEnd}</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Benefits */}
            <section className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm p-5">
                <h2 className="text-base font-bold text-gray-900 dark:text-white mb-4">Your Benefits</h2>
                <div className="space-y-4 sm:grid sm:grid-cols-3 sm:gap-4 sm:space-y-0">
                    {benefits.map((b) => (
                        <div key={b.label} className="flex items-center gap-4 sm:flex-col sm:items-start sm:p-4 sm:rounded-2xl sm:bg-gray-50 sm:dark:bg-gray-800/60">
                            <div className="w-10 h-10 rounded-xl bg-accent-50 dark:bg-accent-500/10 text-accent-600 dark:text-accent-400 flex items-center justify-center shrink-0">
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={b.icon} />
                                </svg>
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-semibold text-gray-900 dark:text-white">{b.label}</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400">{b.value}</p>
                            </div>
                        </div>
                    ))}
                </div>
            </section>

            {/* Available features (live from MembershipTierConfig & plan) */}
            <section className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm p-5">
                <div className="flex items-center justify-between mb-1">
                    <h2 className="text-base font-bold text-gray-900 dark:text-white">Tier Allowances &amp; Features</h2>
                    <span className={`px-2.5 py-1 rounded-full text-xs font-bold text-white ${getLevelBadgeClass(level)}`}>{level}</span>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">Live entitlements and benefits unlocked on your {level} membership</p>
                <div className="space-y-3">
                    {features.map((f) => (
                        <div key={f.text} className="flex items-center gap-3">
                            <span className="w-6 h-6 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                </svg>
                            </span>
                            <div className="min-w-0">
                                <p className="text-sm font-semibold text-gray-900 dark:text-white">{f.text}</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400">{f.note}</p>
                            </div>
                        </div>
                    ))}
                </div>
            </section>

            {/* Live Progression Rules & Tier Roadmap */}
            {progression && (
                <section className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                        <div>
                            <h2 className="text-base font-bold text-gray-900 dark:text-white">Level Progression</h2>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                {progression.next_tier
                                    ? `Next tier: ${progression.next_tier.name}`
                                    : 'You have reached the highest active tier'}
                            </p>
                        </div>
                        <Link to="/c/progress" className="text-xs font-bold text-accent-600 dark:text-accent-400 hover:underline">
                            Full Progress →
                        </Link>
                    </div>

                    {progression.rules.length > 0 && (
                        <div className="space-y-3">
                            {progression.rules.map((rule) => (
                                <div key={rule.id} className="rounded-2xl border border-gray-100 dark:border-gray-800 p-3.5 space-y-1.5">
                                    <div className="flex items-center justify-between gap-2 text-xs">
                                        <span className="font-semibold text-gray-800 dark:text-gray-200 capitalize">
                                            {rule.metric.replace(/_/g, ' ')}
                                            {rule.target_tier_name ? ` → ${rule.target_tier_name}` : ''}
                                            {rule.auto_upgrade ? ' (Auto-upgrade)' : ''}
                                        </span>
                                        <span className={`font-bold ${rule.met ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-600 dark:text-gray-300'}`}>
                                            {rule.current_value} / {rule.threshold}
                                        </span>
                                    </div>
                                    <div className="h-2 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                                        <div
                                            className={`h-full rounded-full ${rule.met ? 'bg-emerald-500' : 'bg-accent-500'}`}
                                            style={{ width: `${Math.min(100, Math.max(0, rule.progress_percent))}%` }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {progression.tiers.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                            {progression.tiers.map((tier) => {
                                const isCurrent = progression.current_tier?.id === tier.id
                                return (
                                    <div
                                        key={tier.id}
                                        className={`rounded-2xl border p-3 ${
                                            isCurrent
                                                ? 'border-accent-500 bg-accent-50/40 dark:bg-accent-950/20'
                                                : 'border-gray-100 dark:border-gray-800'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-bold text-gray-900 dark:text-white">{tier.name}</span>
                                            {isCurrent && (
                                                <span className="px-2 py-0.5 rounded-full bg-accent-600 text-white text-xs font-bold">
                                                    Current
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                            {tier.family_card_limit} family · {tier.friend_card_limit} friend ·{' '}
                                            {tier.e_card_allowed
                                                ? `up to ${tier.max_e_cards} eCards${tier.e_card_max_value != null ? ` (max £${Number(tier.e_card_max_value).toFixed(2)})` : ''}`
                                                : 'no eCards'}
                                        </p>
                                    </div>
                                )
                            })}
                        </div>
                    )}
                </section>
            )}

            {/* Friends & Family allowance */}
            <section className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm p-5">
                <div className="flex items-center justify-between mb-2">
                    <h2 className="text-base font-bold text-gray-900 dark:text-white">Friends &amp; Family Allowance</h2>
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        {Math.max(0, totalAllowance - profile.allocatedAdditionalCards)} remaining
                    </span>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
                    You can allocate up to {familyLimit} family and {friendLimit} friend cards with your {level} membership
                </p>
                <div className="h-2.5 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden mb-4">
                    <div
                        className="h-full rounded-full bg-gradient-to-r from-accent-400 to-accent-600 transition-all duration-500"
                        style={{ width: `${totalAllowance > 0 ? Math.min(100, (profile.allocatedAdditionalCards / totalAllowance) * 100) : 0}%` }}
                    />
                </div>
                <Link
                    to="/c/family"
                    className="flex items-center justify-center gap-2 py-3 rounded-2xl bg-gray-50 dark:bg-gray-800/60 text-gray-700 dark:text-gray-200 text-sm font-semibold hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                >
                    Manage Friends &amp; Family
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                </Link>
            </section>

            {/* Card allowances */}
            <section className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm p-5">
                <h2 className="text-base font-bold text-gray-900 dark:text-white mb-4">Card Allowances &amp; Entitlements</h2>
                <div className="grid grid-cols-3 gap-2.5">
                    <div className="rounded-2xl bg-gray-50 dark:bg-gray-800/60 p-3 text-center">
                        <p className="text-lg font-extrabold text-gray-900 dark:text-white">{totalAllowance}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 font-medium mt-0.5">Card entitlement</p>
                    </div>
                    <div className="rounded-2xl bg-gray-50 dark:bg-gray-800/60 p-3 text-center">
                        <p className="text-lg font-extrabold text-gray-900 dark:text-white">{profile.allocatedAdditionalCards}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 font-medium mt-0.5">Cards allocated</p>
                    </div>
                    <div className="rounded-2xl bg-gray-50 dark:bg-gray-800/60 p-3 text-center">
                        <p className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">{Math.max(0, totalAllowance - profile.allocatedAdditionalCards)}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 font-medium mt-0.5">Remaining</p>
                    </div>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-3">
                    {familyLimit} family and {friendLimit} friend allocations configured on your {level} membership.
                </p>
            </section>

            {/* Card & VCard access */}
            <section className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm p-5">
                <h2 className="text-base font-bold text-gray-900 dark:text-white mb-4">Card &amp; VCard Access</h2>
                <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-2xl bg-gray-50 dark:bg-gray-800/60 p-3">
                        <p className="text-xs text-gray-500 dark:text-gray-400 font-medium uppercase tracking-wide">VCard</p>
                        <p className="text-sm font-extrabold text-gray-900 dark:text-white mt-1">{profile.vcardStatus}</p>
                        <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">Your shared business profile</p>
                    </div>
                    <div className="rounded-2xl bg-gray-50 dark:bg-gray-800/60 p-3">
                        <p className="text-xs text-gray-500 dark:text-gray-400 font-medium uppercase tracking-wide">Card</p>
                        <p className="text-sm font-extrabold text-gray-900 dark:text-white mt-1">{profile.cardStatus}</p>
                        <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{profile.cardTemplate}</p>
                    </div>
                    <div className="rounded-2xl bg-gray-50 dark:bg-gray-800/60 p-3">
                        <p className="text-xs text-gray-500 dark:text-gray-400 font-medium uppercase tracking-wide">E-Card value</p>
                        <p className="text-sm font-extrabold text-gray-900 dark:text-white mt-1">{profile.eCardFaceValue}</p>
                        <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{profile.eCardStatus}</p>
                    </div>
                    <div className="rounded-2xl bg-gray-50 dark:bg-gray-800/60 p-3">
                        <p className="text-xs text-gray-500 dark:text-gray-400 font-medium uppercase tracking-wide">Connected businesses</p>
                        <p className="text-sm font-extrabold text-gray-900 dark:text-white mt-1">{profile.businessCount}</p>
                        <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{profile.primaryIssuingBusiness}</p>
                    </div>
                </div>
            </section>

            {/* Membership history */}
            {profile.membershipHistory && profile.membershipHistory.length > 0 && (
                <section className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm p-5">
                    <h2 className="text-base font-bold text-gray-900 dark:text-white mb-1">Membership History</h2>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">How your membership has changed over time</p>
                    <div className="space-y-0">
                        {[...profile.membershipHistory].reverse().map((h, i, arr) => (
                            <div key={h.date + h.state} className="flex items-start gap-3 relative pb-5 last:pb-0">
                                {i < arr.length - 1 && <span className="absolute left-[11px] top-6 bottom-0 w-px bg-gray-200 dark:bg-gray-700" />}
                                <span className={`w-[22px] h-[22px] rounded-full border-2 flex items-center justify-center shrink-0 z-10 ${i === arr.length - 1 ? 'bg-accent-500 border-accent-500' : 'bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600'}`}>
                                    <svg className={`w-2.5 h-2.5 ${i === arr.length - 1 ? 'text-white' : 'text-gray-400'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                    </svg>
                                </span>
                                <div className="min-w-0 pt-0.5">
                                    <p className={`text-sm font-bold ${i === arr.length - 1 ? 'text-accent-700 dark:text-accent-300' : 'text-gray-900 dark:text-white'}`}>{h.state}</p>
                                    <p className="text-xs text-gray-400 dark:text-gray-500">{h.date}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-3">
                        Current membership: <strong className="text-gray-600 dark:text-gray-300">{profile.membership}</strong> · Status: {profile.membershipStatus} · Since {formatJoined(profile.joined)}
                    </p>
                </section>
            )}

            {/* Membership notes */}
            <p className="text-center text-xs text-gray-400 dark:text-gray-500 px-6">
                Memberships are assigned by the businesses you connect with on MCOMVCard. Customers never buy a membership.
            </p>

        </div>
    )
}
