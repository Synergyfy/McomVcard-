import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
    consumerService,
    type ConsumerProfile,
    type ConsumerProgressionSummary,
} from '../../services/consumer'
import type { ProgressionMetric } from '../../types'

const METRIC_META: Record<ProgressionMetric, { label: string; unit: string; icon: string; hint: string }> = {
    points: {
        label: 'Loyalty points',
        unit: 'pts',
        icon: 'M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z',
        hint: 'Earn points from every tap, purchase and offer you use.',
    },
    stamps: {
        label: 'Loyalty stamps',
        unit: 'stamps',
        icon: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
        hint: 'Collect stamps when visiting participating businesses.',
    },
    scans: {
        label: 'Card scans',
        unit: 'scans',
        icon: 'M12 11c0 3.517-1.009 6.799-2.753 9.571m-3.44-2.04l.054-.09A13.916 13.916 0 008 8a4 4 0 118 0c0 1.017-.07 2.019-.203 3m-2.118 6.844A21.88 21.88 0 0015.171 17h3.839a.75.75 0 00.53-.919c-.083-.322-.173-.657-.263-1.003m0 0a15.976 15.976 0 00-2.595-6.625',
        hint: 'Scan and tap cards across participating businesses.',
    },
    shares: {
        label: 'VCard shares',
        unit: 'shares',
        icon: 'M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z',
        hint: 'Share your VCard or featured business content.',
    },
    exchanges: {
        label: 'Contact exchanges',
        unit: 'exchanges',
        icon: 'M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4',
        hint: 'Complete contact exchanges via QR, link, or code.',
    },
    redeems: {
        label: 'Redemptions',
        unit: 'redeems',
        icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
        hint: 'Redeem eCards, vouchers, and offers.',
    },
    referrals: {
        label: 'Referrals',
        unit: 'friends',
        icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
        hint: 'Invite friends through your referral link.',
    },
    connected_businesses: {
        label: 'Connected businesses',
        unit: 'businesses',
        icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
        hint: 'Connect cards from different participating businesses.',
    },
}

interface MembershipProgressionModalProps {
    open: boolean
    onClose: () => void
    profile: ConsumerProfile
    progression?: ConsumerProgressionSummary | null
    current?: string
    target?: string
}

export default function MembershipProgressionModal({
    open,
    onClose,
    profile,
    progression: progressionProp,
    current,
    target,
}: MembershipProgressionModalProps) {
    const [fetchedProgression, setFetchedProgression] = useState<ConsumerProgressionSummary | null>(null)
    const [loadingProgression, setLoadingProgression] = useState(false)

    useEffect(() => {
        if (!open) return
        const handler = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose()
        }
        document.addEventListener('keydown', handler)
        return () => document.removeEventListener('keydown', handler)
    }, [open, onClose])

    useEffect(() => {
        if (!open || progressionProp !== undefined) return
        let cancelled = false
        setLoadingProgression(true)
        consumerService
            .getProgression()
            .then((data) => {
                if (!cancelled) setFetchedProgression(data)
            })
            .catch(() => {
                if (!cancelled) setFetchedProgression(null)
            })
            .finally(() => {
                if (!cancelled) setLoadingProgression(false)
            })
        return () => {
            cancelled = true
        }
    }, [open, progressionProp])

    if (!open) return null

    const progression = progressionProp !== undefined ? progressionProp : fetchedProgression
    const currentTierName = progression?.current_tier?.name || current || profile.membership || 'Member'
    const nextTierName = progression?.next_tier?.name || (progression ? null : target || null)
    const headerTitle = nextTierName || currentTierName

    const allRules = progression?.rules ?? []
    const nextTierRules = progression?.next_tier
        ? allRules.filter((r) => r.applicable && r.target_tier_id === progression.next_tier!.id)
        : []
    const displayRules = nextTierRules.length > 0
        ? nextTierRules
        : allRules.filter((r) => r.applicable).length > 0
            ? allRules.filter((r) => r.applicable)
            : allRules

    const tiers = progression?.tiers ?? []
    const allMet = displayRules.length > 0 && displayRules.every((r) => r.met)
    const isTopTier = Boolean(progression && !progression.next_tier && progression.current_tier)

    return (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
            <div className="relative w-full sm:max-w-md bg-white dark:bg-gray-900 rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
                {/* Header */}
                <div className="shrink-0 bg-gradient-to-br from-accent-500 to-accent-600 px-6 pt-6 pb-5 relative overflow-hidden">
                    <div className="absolute -top-10 -right-10 w-32 h-32 rounded-full bg-white/10" />
                    <div className="relative">
                        <div className="flex items-start justify-between">
                            <p className="text-xs font-bold uppercase tracking-wider text-white/70">
                                {isTopTier ? 'Current Tier' : 'Next Available Tier'}
                            </p>
                            <button onClick={onClose} className="p-1.5 -m-1.5 rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors" aria-label="Close">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>
                        <h2 className="text-2xl font-extrabold text-white mt-1">{headerTitle}</h2>
                        <p className="text-sm text-white/80 mt-1">
                            {isTopTier
                                ? `You are on ${currentTierName} — the highest active tier.`
                                : nextTierName
                                    ? `Progress from ${currentTierName} to ${nextTierName} by meeting the active rules below.`
                                    : `Live tier allowances and progression rules for ${currentTierName}.`}
                        </p>
                    </div>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
                    {loadingProgression ? (
                        <div className="flex justify-center py-8">
                            <div className="w-6 h-6 border-2 border-accent-500 border-t-transparent rounded-full animate-spin" />
                        </div>
                    ) : (
                        <>
                            <div className={`p-3 rounded-2xl border text-center text-sm font-semibold ${
                                allMet || isTopTier
                                    ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-800/40 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-700 text-gray-600 dark:text-gray-300'
                            }`}>
                                {isTopTier
                                    ? 'You have unlocked the highest configured consumer tier!'
                                    : allMet
                                        ? 'You have met every requirement — you are ready to progress!'
                                        : displayRules.length > 0
                                            ? 'Keep building your activity to unlock the next tier.'
                                            : 'No active progression rules configured yet.'}
                            </div>

                            {displayRules.map((rule) => {
                                const meta = METRIC_META[rule.metric] ?? {
                                    label: rule.metric.replace(/_/g, ' '),
                                    unit: '',
                                    icon: 'M13 10V3L4 14h7v7l9-11h-7z',
                                    hint: 'Complete this milestone to progress.',
                                }
                                const pct = Math.min(100, Math.max(0, rule.progress_percent))
                                const met = rule.met
                                return (
                                    <div key={rule.id} className="flex items-start gap-3">
                                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                            met
                                                ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                                : 'bg-accent-50 dark:bg-accent-500/10 text-accent-600 dark:text-accent-400'
                                        }`}>
                                            {met ? (
                                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                                </svg>
                                            ) : (
                                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={meta.icon} />
                                                </svg>
                                            )}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center justify-between gap-2">
                                                <p className="text-sm font-semibold text-gray-900 dark:text-white capitalize">
                                                    {meta.label}
                                                    {rule.target_tier_name ? ` → ${rule.target_tier_name}` : ''}
                                                </p>
                                                <p className={`text-xs font-bold whitespace-nowrap ${met ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-500 dark:text-gray-400'}`}>
                                                    {rule.current_value.toLocaleString()} / {rule.threshold.toLocaleString()}{meta.unit ? ` ${meta.unit}` : ''}
                                                </p>
                                            </div>
                                            <div className="h-2 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden mt-1.5">
                                                <div
                                                    className={`h-full rounded-full transition-all duration-500 ${met ? 'bg-emerald-500' : 'bg-gradient-to-r from-accent-400 to-accent-600'}`}
                                                    style={{ width: `${pct}%` }}
                                                />
                                            </div>
                                            <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                                                {meta.hint}{rule.auto_upgrade ? ' Auto-upgrades when met.' : ''}
                                            </p>
                                        </div>
                                    </div>
                                )
                            })}

                            {tiers.length > 0 && (
                                <div className="space-y-2 pt-1">
                                    <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                        Membership Tiers
                                    </p>
                                    {tiers.map((tier) => {
                                        const isCurrent = progression?.current_tier?.id === tier.id
                                        const isNext = progression?.next_tier?.id === tier.id
                                        return (
                                            <div
                                                key={tier.id}
                                                className={`rounded-2xl border p-3 ${
                                                    isCurrent
                                                        ? 'border-accent-500 bg-accent-50/40 dark:bg-accent-950/20'
                                                        : 'border-gray-100 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-800/40'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-xs font-bold text-gray-900 dark:text-white">{tier.name}</span>
                                                    {isCurrent ? (
                                                        <span className="px-2 py-0.5 rounded-full bg-accent-600 text-white text-xs font-bold">
                                                            Current
                                                        </span>
                                                    ) : isNext ? (
                                                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200 text-xs font-bold">
                                                            Next
                                                        </span>
                                                    ) : null}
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
                        </>
                    )}

                    <div className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-700">
                        <p className="text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1">How it works</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                            Your membership is earned through activity with businesses on MCOMVCard — there is nothing to buy.
                            {nextTierName ? (
                                <>
                                    {' '}Once you meet the active rules, you can progress to{' '}
                                    <strong className="text-gray-700 dark:text-gray-200">{nextTierName}</strong>.
                                </>
                            ) : null}
                        </p>
                    </div>
                </div>

                {/* Footer */}
                <div className="shrink-0 px-6 py-4 border-t border-gray-100 dark:border-gray-800 flex gap-2.5">
                    <Link
                        to="/c/progress"
                        onClick={onClose}
                        className="flex-1 py-3 rounded-2xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-sm font-bold text-center hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                    >
                        Full Progress
                    </Link>
                    <button
                        onClick={onClose}
                        className="flex-1 py-3 rounded-2xl bg-accent-500 text-white text-sm font-bold hover:bg-accent-600 transition-colors"
                    >
                        Got it
                    </button>
                </div>
            </div>
        </div>
    )
}
