import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import {
  LevelDropdown,
  AccessCards,
  AccessComparison,
  BILLING_BY_TIER,
  formatPounds,
  usePublicBusinessPlans,
  type PlanLevel,
  type PlanTier,
} from '../../../components/public/PricingCards'
import { MembershipLimitCard } from '../../../components/membership/MembershipLimitCard'
import { rulesForContext, getPlanLevelFromName } from '../../../services/membershipEnforcement'
import { useAuth } from '../../../contexts/AuthContext'
import { businessService, type Membership } from '../../../services/businessApi'
import { userService } from '../../../services/user'
import type { VCard } from '../../../types'

export default function SubscriptionPage() {
  const { user } = useAuth()
  const [tier, setTier] = useState<PlanTier>('Normal')
  const billing = BILLING_BY_TIER[tier]
  const { state: pricingState } = usePublicBusinessPlans()
  const [membership, setMembership] = useState<Membership | null>(null)
  const planName = membership?.tier?.name || user?.membership_level || 'Bronze'
  const planLevel = getPlanLevelFromName(planName)
  const [level, setLevel] = useState<PlanLevel>(planLevel)
  const businessRules = rulesForContext(pricingState, planLevel, 'business')
  const currentPlan = pricingState.plans.find((p) => p.id === planLevel)
  const [myVcards, setMyVcards] = useState<VCard[]>([])

  useEffect(() => {
    userService.getVcards().then(setMyVcards).catch(console.error)
    businessService.getMyMemberships().then((list) => setMembership(list.find((m) => m.status === 'active') ?? list[0] ?? null)).catch(() => {})
  }, [])

  const currentPrice = currentPlan?.tiers[tier]?.[billing]
  const renewal = membership?.expires_at ? new Date(membership.expires_at).toLocaleDateString('en-GB') : '—'
  const businessDisplayName = user?.company_name || user?.name || 'Your Business'
  const tierDisplay = tier === 'Normal' ? 'Standard' : tier

  const choose = (lvl: PlanLevel, t: PlanTier) =>
    toast.success(`${lvl} ${t === 'Normal' ? 'Standard' : t} selected — our team will contact you to confirm`)

  return (
    <div>
      <Helmet><title>Subscription - MCOM VCard Social Bio</title></Helmet>

      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-400 to-orange-600 flex items-center justify-center shadow-sm">
          <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Subscription</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">Manage your subscription plan</p>
        </div>
      </div>

      {/* Current Plan */}
      <div className="bg-gradient-to-br from-orange-500 to-orange-600 rounded-2xl p-6 text-white mb-8 shadow-lg">
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-sm text-white/70 mb-1">Current Plan</p>
            <h2 className="text-2xl font-bold">
              {planLevel} {tierDisplay}
            </h2>
          </div>
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-white/20 text-white">{membership?.status || 'Active'}</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
          <div className="bg-white/10 rounded-xl p-3">
            <p className="text-xs text-white/60">Tier</p>
            <p className="text-lg font-bold">{tierDisplay}</p>
          </div>
          <div className="bg-white/10 rounded-xl p-3">
            <p className="text-xs text-white/60">90-day Price</p>
            <p className="text-lg font-bold">{currentPrice ? formatPounds(currentPrice) : '—'}/90 days</p>
          </div>
          <div className="bg-white/10 rounded-xl p-3">
            <p className="text-xs text-white/60">Renewal</p>
            <p className="text-sm font-bold">{renewal}</p>
          </div>
          <div className="bg-white/10 rounded-xl p-3">
            <p className="text-xs text-white/60">Business</p>
            <p className="text-sm font-bold">{businessDisplayName}</p>
          </div>
        </div>
        <p className="text-xs text-white/50">Billed {billing === 'quarterly' ? 'every 90 days' : billing === 'semiannual' ? 'every 180 days' : billing === 'annual' ? 'annually' : 'monthly'} for minimum {billing === 'quarterly' ? '90 days' : billing === 'semiannual' ? '180 days' : billing === 'annual' ? '12 months' : '1 month'} of access.</p>
      </div>

      {/* Plan limits — driven by Pricing & Plans rules */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm p-6 mb-8">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Your {planLevel} {tierDisplay} plan limits</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">Live from Pricing &amp; Plans · updated {pricingState.updatedAt || '—'}</p>
          </div>
          <Link to="/membership" className="text-xs font-medium text-blue-600 hover:underline">See plans →</Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {businessRules.map((r) => (
            <div key={r.label} className="rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-900/20 p-3">
              <p className="text-xs text-gray-400 truncate">{r.label}</p>
              <p className="text-sm font-bold text-gray-900 dark:text-white mt-0.5">{r.values[tier]}</p>
              {r.description && <p className="text-xs text-gray-400 mt-0.5 truncate">{r.description}</p>}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
          <MembershipLimitCard label="Business VCards" used={myVcards.length} planLevel={planLevel} context="business" />
        </div>
      </div>

      {/* Available Plans — two-step flow, exactly what Admin set up */}
      <div className="mb-2">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Available Plans</h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
          Bronze, Silver, Gold and Platinum — each with Standard, Pro and Pro+ access. Managed by MCOM.
        </p>

        <div className="mb-8">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">Step 1 · Choose your membership level</p>
          <LevelDropdown state={pricingState} level={level} onChange={setLevel} />
        </div>

        <div className="mb-6">
          <div className="flex flex-col items-center gap-3 mb-6">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Step 2 · Choose your access</p>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 text-xs font-semibold">
              Standard 90 days · Pro 180 days · Pro+ 1 year
            </span>
          </div>
          <AccessCards state={pricingState} level={level} tier={tier} billing={billing} onSelect={setTier} onChoose={choose} />
        </div>

        <div className="rounded-2xl border border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 p-5">
          <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-1">Compare {level} access</h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
            Pro+ is an annual membership and provides the highest level of access and benefits.
          </p>
          <AccessComparison state={pricingState} level={level} />
        </div>
      </div>
    </div>
  )
}
