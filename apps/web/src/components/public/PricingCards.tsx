import { useState, useEffect } from 'react'
import type { Plan } from '../../services/plans'
import { plansService } from '../../services/plans'

/* ------------------------------------------------------------------ */
/*  Plan pricing primitives — backed by /api/plans/public.               */
/*                                                                     */
/*  Hierarchy used everywhere:                                         */
/*    Level   — Bronze / Silver / Gold / Platinum                      */
/*    Access  — Standard (Normal) / Pro / Pro+                         */
/*                                                                     */
/*  Pro+ is presented as the annual plan option, so its card          */
/*  always quotes the annual price regardless of the billing toggle.   */
/* ------------------------------------------------------------------ */

export type PlanTier = 'Normal' | 'Pro' | 'Pro+'
export type PlanLevel = 'Bronze' | 'Silver' | 'Gold' | 'Platinum'
export type BillingCycle = 'monthly' | 'quarterly' | 'semiannual' | 'annual'
export type RuleScope = 'All' | 'Admin setup' | 'Business usage' | 'Consumer usage' | 'Public page'

export const PLAN_TIERS: PlanTier[] = ['Normal', 'Pro', 'Pro+']
export const PLAN_LEVELS: PlanLevel[] = ['Bronze', 'Silver', 'Gold', 'Platinum']

export interface PlanTierPricing {
  monthly: number
  quarterly: number
  semiannual: number
  annual: number
  description: string
  scope: RuleScope
}

export interface PlanFeature {
  text: string
  description: string
  scope: RuleScope
}

export interface PlanRule {
  label: string
  values: Record<PlanTier, string>
  description: string
  scope: RuleScope
}

export interface PlanCard {
  id: string
  name: string
  tagline: string
  popular?: boolean
  features: PlanFeature[]
  rules: PlanRule[]
  tiers: Record<PlanTier, PlanTierPricing>
}

export interface MembershipPricingState {
  currency: string
  updatedAt: string
  plans: PlanCard[]
  sections: {
    price: { description: string }
    feature: { description: string }
    rule: { description: string }
  }
  annualDiscount: { type: 'months' | 'percent'; value: number }
}

export function formatPounds(value: number): string {
  return `£${Number(value || 0).toLocaleString('en-GB')}`
}

export function emptyMembershipPricingState(): MembershipPricingState {
  return {
    currency: 'GBP',
    updatedAt: '',
    plans: [],
    sections: {
      price: { description: '' },
      feature: { description: '' },
      rule: { description: '' },
    },
    annualDiscount: { type: 'months', value: 2 },
  }
}

/** Match a known level token anywhere in the plan's level/name (e.g. "Platinum Plan"). */
function matchPlanLevel(...values: Array<string | null | undefined>): PlanLevel | null {
  const haystack = values.filter(Boolean).join(' ').toLowerCase()
  if (!haystack) return null
  return PLAN_LEVELS.find((level) => haystack.includes(level.toLowerCase())) ?? null
}

export function plansToPricingState(rows: Plan[]): MembershipPricingState {
  const plans: PlanCard[] = rows.map((p) => {
    const variants = Array.isArray(p.variants) ? p.variants : []
    const byKey = (k: string) => variants.find((v) => v.key === k)
    const std = byKey('standard')
    const pro = byKey('pro')
    const pp = byKey('pro_plus')
    const toPricing = (v: typeof std): PlanTierPricing => {
      const price = Number(v?.price ?? 0)
      return {
        monthly: price,
        quarterly: price,
        semiannual: price,
        annual: price,
        description: v?.description ?? '',
        scope: 'All',
      }
    }
    const rawName = String(p.name ?? '').trim()
    const rawLevel = String(p.level ?? '').trim()
    const matchedLevel = matchPlanLevel(rawLevel, rawName)
    // Keep normalized level ids for the known Bronze/Silver/Gold/Platinum
    // plans so rule lookups work; fall back to the API id for custom names so
    // two unmatched plans can never collide as duplicate "Bronze" cards.
    const planId = matchedLevel ?? String(p.id ?? rawName ?? 'plan')
    const displayName = rawName || matchedLevel || planId
    const rawRules = Array.isArray(p.rules) ? p.rules : []
    const mappedRules: PlanRule[] = rawRules.map((r) => ({
      label: r.label,
      description: r.description ?? '',
      scope: (r.scope || 'All') as RuleScope,
      values: {
        Normal: r.values?.Normal ?? r.values?.standard ?? '—',
        Pro: r.values?.Pro ?? r.values?.pro ?? '—',
        'Pro+': r.values?.['Pro+'] ?? r.values?.pro_plus ?? '—',
      },
    }))
    return {
      id: planId,
      name: displayName,
      tagline: p.description ?? '',
      popular: Boolean(p.popular),
      features: Array.isArray(p.features) ? p.features : [],
      rules: mappedRules,
      tiers: {
        Normal: toPricing(std),
        Pro: toPricing(pro),
        'Pro+': toPricing(pp),
      },
    }
  })
  return {
    ...emptyMembershipPricingState(),
    updatedAt: new Date().toISOString(),
    plans,
  }
}

export function usePublicBusinessPlans() {
  const [state, setState] = useState<MembershipPricingState>(() => emptyMembershipPricingState())
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    plansService
      .listPublic('business')
      .then((rows) => {
        if (!cancelled) setState(plansToPricingState(rows))
      })
      .catch(() => {
        if (!cancelled) setState(emptyMembershipPricingState())
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return { state, loading }
}

export type PricingAudience = 'business' | 'consumer'

export const ACCESS_META: Record<PlanTier, { label: string; sub: string; annual?: boolean; blurb: string }> = {
  Normal: { label: 'Standard', sub: 'Access', blurb: 'The entry access plan for this level.' },
  Pro: { label: 'Pro', sub: 'Enhanced Access', blurb: 'Everything in Standard, plus additional Pro benefits.' },
  'Pro+': { label: 'Pro+', sub: 'Annual Plan', annual: true, blurb: 'The full Pro+ plan for the year — strongest value and highest access.' },
}

export const TIER_LABEL: Record<PlanTier, string> = {
  Normal: 'Standard',
  Pro: 'Pro',
  'Pro+': 'Pro+',
}

/**
 * Variant = duration. Standard is always 90 days (quarterly price), Pro is
 * always 180 days (semiannual) and Pro+ is always 1 year (annual). There is no
 * separate billing-cycle choice, so the old 90/180/Annual toggle is gone.
 */
export const BILLING_BY_TIER: Record<PlanTier, BillingCycle> = {
  Normal: 'quarterly',
  Pro: 'semiannual',
  'Pro+': 'annual',
}

export const VARIANT_DURATION: Record<PlanTier, string> = {
  Normal: '90 days',
  Pro: '180 days',
  'Pro+': '1 year',
}

const PLAN_STYLES: Record<string, { chip: string; ring: string; badge: string; gradient: string; selected: string }> = {
  Bronze: {
    chip: 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200',
    ring: 'ring-amber-200 dark:ring-amber-500/40',
    badge: 'from-amber-700 to-amber-800',
    gradient: 'from-amber-50 to-amber-100/60 dark:from-amber-500/10 dark:to-amber-500/5',
    selected: 'border-amber-500 ring-2 ring-amber-200',
  },
  Silver: {
    chip: 'bg-slate-200 dark:bg-slate-500/20 text-slate-800 dark:text-slate-200',
    ring: 'ring-slate-200 dark:ring-slate-500/40',
    badge: 'from-slate-600 to-slate-700',
    gradient: 'from-slate-50 to-slate-100/60 dark:from-slate-500/10 dark:to-slate-500/5',
    selected: 'border-slate-500 ring-2 ring-slate-200',
  },
  Gold: {
    chip: 'bg-yellow-100 dark:bg-yellow-500/20 text-yellow-800 dark:text-yellow-200',
    ring: 'ring-yellow-300 dark:ring-yellow-500/40',
    badge: 'from-amber-700 to-amber-800',
    gradient: 'from-yellow-50 to-amber-50/60 dark:from-yellow-500/10 dark:to-amber-500/5',
    selected: 'border-yellow-500 ring-2 ring-yellow-300',
  },
  Platinum: {
    chip: 'bg-blue-100 dark:bg-blue-500/20 text-blue-800 dark:text-blue-200',
    ring: 'ring-blue-200 dark:ring-blue-500/40',
    badge: 'from-blue-600 to-indigo-700',
    gradient: 'from-blue-50 to-indigo-50/60 dark:from-blue-500/10 dark:to-indigo-500/5',
    selected: 'border-blue-500 ring-2 ring-blue-300',
  },
}

export function planStyle(level: string) {
  return PLAN_STYLES[level] ?? PLAN_STYLES.Bronze
}

/* ── Business / Consumer switch ──────────────────────────────────── */

export function AudienceSwitch({ audience, onChange }: { audience: PricingAudience; onChange: (a: PricingAudience) => void }) {
  const options: { id: PricingAudience; label: string; note: string }[] = [
    { id: 'business', label: 'Business', note: 'I own or run a business' },
    { id: 'consumer', label: 'Consumer', note: 'Joining as an individual' },
  ]
  return (
    <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
      {options.map(o => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          className={`px-5 py-2 rounded-lg text-xs font-semibold transition-all duration-200 ${
            audience === o.id ? 'bg-orange-500 text-white shadow' : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-100'
          }`}
        >
          {o.label}
          <span className={`block text-xs font-medium ${audience === o.id ? 'text-white/80' : 'text-gray-400'}`}>{o.note}</span>
        </button>
      ))}
    </div>
  )
}


/* ── Access variant toggle (Standard / Pro / Pro+) ───────────────── */

export const TIER_ORDER: PlanTier[] = ['Normal', 'Pro', 'Pro+']

export function PlanTierToggle({ tier, onChange }: {
  tier: PlanTier
  onChange: (t: PlanTier) => void
}) {
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="inline-flex flex-wrap justify-center items-center gap-1 p-1 rounded-2xl bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
        {TIER_ORDER.map((t) => {
          const active = tier === t
          return (
            <button
              key={t}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(t)}
              className={`relative min-w-[108px] sm:min-w-[148px] px-4 py-2.5 rounded-xl text-sm font-bold transition-all duration-200 ${
                active
                  ? 'bg-white dark:bg-gray-900 text-orange-600 dark:text-orange-400 shadow-sm ring-1 ring-orange-200 dark:ring-orange-500/30'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
              }`}
            >
              <span className="flex items-center justify-center gap-1.5">
                {TIER_LABEL[t]}
                {t === 'Pro+' && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10px] font-extrabold uppercase tracking-wide">
                    Best value
                  </span>
                )}
              </span>
              <span className={`mt-0.5 block text-xs font-semibold ${active ? 'text-gray-500 dark:text-gray-400' : 'text-gray-400'}`}>
                {VARIANT_DURATION[t]}
              </span>
            </button>
          )
        })}
      </div>
      <p className="text-xs text-gray-500 dark:text-gray-400 max-w-xl text-center">
        {ACCESS_META[tier].blurb}
      </p>
    </div>
  )
}

function monthlyEquivalentFor(price: number, cycle: BillingCycle): number {
  if (cycle === 'annual') return Math.round(price / 12)
  if (cycle === 'quarterly') return Math.round(price / 3)
  if (cycle === 'semiannual') return Math.round(price / 6)
  return price
}

/* ── All plans for the selected access variant ───────────────────── */

export function PlanCards({ state, tier, onChoose, currentPlan }: {
  state: MembershipPricingState
  tier: PlanTier
  onChoose?: (level: string, tier: PlanTier) => void
  currentPlan?: string
}) {
  if (!state.plans.length) {
    return (
      <div className="rounded-2xl border border-dashed border-gray-200 dark:border-gray-700 p-8 text-center text-sm text-gray-500 dark:text-gray-400">
        Business plans will appear here once configured by Admin.
      </div>
    )
  }

  const meta = ACCESS_META[tier]
  const gridClass =
    state.plans.length <= 2
      ? 'grid-cols-1 md:grid-cols-2'
      : state.plans.length === 3
        ? 'grid-cols-1 md:grid-cols-3'
        : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'

  return (
    <div className={`grid ${gridClass} gap-5`}>
      {state.plans.map((plan) => {
        const st = planStyle(plan.id)
        const { price, periodLabel, annual, cycle } = accessPrice(plan, tier)
        const monthlyEquivalent = monthlyEquivalentFor(price, cycle)
        const rules = plan.rules.filter((r) => r.scope === 'All' || r.scope === 'Public page')
        const features = plan.features.filter((f) => f.scope === 'All' || f.scope === 'Public page')
        const isCurrent = Boolean(currentPlan && currentPlan === plan.id)

        return (
          <div
            key={plan.id}
            className={`relative flex flex-col rounded-2xl border bg-white dark:bg-gray-800 shadow-sm hover:shadow-lg transition-all duration-200 overflow-hidden ${
              isCurrent
                ? `border-transparent ring-2 ${st.ring}`
                : plan.popular
                  ? `border-transparent ring-2 ${st.ring}`
                  : 'border-gray-200 dark:border-gray-700'
            }`}
          >
            {(plan.popular || isCurrent) && (
              <span className={`absolute top-3 right-3 z-10 px-2.5 py-1 rounded-full bg-gradient-to-r ${st.badge} text-white text-[10px] font-bold uppercase tracking-wider shadow`}>
                {isCurrent ? 'Current plan' : 'Most popular'}
              </span>
            )}

            <div className={`p-5 bg-gradient-to-br ${st.gradient}`}>
              <div className="flex items-center justify-between gap-2 pr-20">
                <span className={`px-2.5 py-1 rounded-full text-xs font-extrabold ${st.chip}`}>
                  {plan.name}
                </span>
              </div>
              <p className="mt-2 text-xs text-gray-500 dark:text-gray-400 leading-relaxed min-h-[32px]">
                {plan.tagline}
              </p>

              <div className="mt-3 flex items-end gap-1">
                <span className="text-3xl font-extrabold text-gray-900 dark:text-white">
                  {formatPounds(price)}
                </span>
                <span className="text-xs text-gray-400 mb-1">{periodLabel}</span>
              </div>
              <p className="text-xs text-emerald-600 mt-0.5">
                {annual ? '12 months access · ' : ''}
                {formatPounds(monthlyEquivalent)}/mo equivalent
              </p>
            </div>

            <div className="p-5 pt-4 flex-1 flex flex-col">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">
                {meta.label} · {VARIANT_DURATION[tier]}
              </p>

              {rules.length > 0 ? (
                <ul className="space-y-2 flex-1">
                  {rules.map((r) => (
                    <li key={r.label} className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-gray-600 dark:text-gray-300">{r.label}</span>
                      <span className="font-bold text-gray-800 dark:text-white">{r.values[tier]}</span>
                    </li>
                  ))}
                </ul>
              ) : features.length > 0 ? (
                <ul className="space-y-2 flex-1">
                  {features.map((f, i) => (
                    <li key={`${f.text}-${i}`} className="flex items-start gap-2 text-xs text-gray-600 dark:text-gray-300">
                      <svg className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                      </svg>
                      <span>{f.text}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-gray-400 flex-1">Plan details are configured by MCOM Admin.</p>
              )}

              <button
                type="button"
                onClick={() => onChoose?.(plan.id, tier)}
                className={`mt-5 w-full py-2.5 rounded-xl text-xs font-bold transition-all duration-200 ${
                  annual || plan.popular || isCurrent
                    ? `bg-gradient-to-r ${st.badge} text-white hover:opacity-90 shadow-md`
                    : 'border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700'
                }`}
              >
                {annual
                  ? `Get ${plan.name} ${meta.label} — Annual`
                  : `Choose ${plan.name} ${meta.label}`}
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}

/* ── Compare all plans for the selected access variant ───────────── */

export function PlanComparison({ state, tier }: { state: MembershipPricingState; tier: PlanTier }) {
  if (!state.plans.length) {
    return <p className="text-xs text-gray-500 dark:text-gray-400">Plan comparison details are loaded from the public plan catalogue.</p>
  }

  const labelSet: string[] = []
  for (const plan of state.plans) {
    for (const rule of plan.rules) {
      if ((rule.scope === 'All' || rule.scope === 'Public page') && !labelSet.includes(rule.label)) {
        labelSet.push(rule.label)
      }
    }
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs min-w-[640px]">
        <thead>
          <tr className="text-left border-b border-gray-200 dark:border-gray-700">
            <th className="py-2.5 pr-4 font-semibold text-gray-700 dark:text-gray-200">
              {ACCESS_META[tier].label} · {VARIANT_DURATION[tier]}
            </th>
            {state.plans.map((plan) => {
              const st = planStyle(plan.id)
              const { price } = accessPrice(plan, tier)
              return (
                <th key={plan.id} className="py-2.5 pr-4 font-semibold text-gray-700 dark:text-gray-200">
                  <span className={`inline-flex items-center gap-2`}>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-extrabold ${st.chip}`}>{plan.name}</span>
                    <span className="font-bold text-gray-900 dark:text-white">{formatPounds(price)}</span>
                  </span>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {labelSet.map((label) => (
            <tr key={label} className="border-b border-gray-100 dark:border-gray-700/50 last:border-0">
              <td className="py-2.5 pr-4 text-gray-500 dark:text-gray-400">{label}</td>
              {state.plans.map((plan) => {
                const rule = plan.rules.find(
                  (r) => r.label === label && (r.scope === 'All' || r.scope === 'Public page'),
                )
                return (
                  <td key={plan.id} className="py-2.5 pr-4 font-medium text-gray-800 dark:text-gray-200">
                    {rule?.values[tier] ?? '—'}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* ── Selected variant pricing helper ─────────────────────────────── */

function accessPrice(plan: MembershipPricingState['plans'][number], tier: PlanTier): { price: number; periodLabel: string; annual: boolean; cycle: BillingCycle } {
  // Duration is fixed by the variant — Standard 90d, Pro 180d, Pro+ 1 year.
  const cycle = BILLING_BY_TIER[tier]
  const price = plan.tiers[tier][cycle]
  const periodLabel = cycle === 'quarterly' ? '/90 days' : cycle === 'semiannual' ? '/180 days' : cycle === 'annual' ? '/year' : '/month'
  return { price, periodLabel, annual: tier === 'Pro+', cycle }
}

/* ── Billing toggle (Standard / Pro only) ────────────────────────── */

export function BillingToggle({ billing, onChange }: { billing: BillingCycle; onChange: (b: BillingCycle) => void }) {
  const options: { id: BillingCycle; label: string; note?: string }[] = [
    { id: 'quarterly', label: '90 days', note: 'Access' },
    { id: 'semiannual', label: '180 days', note: 'Access' },
    { id: 'annual', label: 'Annual', note: '12 months' },
  ]
  return (
    <div className="flex items-center gap-1 p-1 rounded-xl bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
      {options.map(o => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${billing === o.id ? 'bg-gray-900 dark:bg-white text-white dark:text-gray-900 shadow' : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-100'}`}
        >
          {o.label}
          {o.note && <span className={`block text-xs font-medium ${billing === o.id ? 'text-white/70 dark:text-gray-500' : 'text-gray-400'}`}>{o.note}</span>}
        </button>
      ))}
    </div>
  )
}

/* ── Legacy tier tabs (kept for admin preview + subscription page) ── */

const VARIANT_DURATION_LABEL: Record<PlanTier, string> = {
  Normal: '90 days',
  Pro: '180 days',
  'Pro+': '1 year',
}

export function PricingTierTabs({ tier, onChange }: { tier: PlanTier; onChange: (t: PlanTier) => void }) {
  const tiers: PlanTier[] = ['Normal', 'Pro', 'Pro+']
  return (
    <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
      {tiers.map(t => (
        <button
          key={t}
          onClick={() => onChange(t)}
          className={`px-5 py-2 rounded-lg text-xs font-semibold transition-all duration-200 ${tier === t ? 'bg-orange-500 text-white shadow' : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-100'}`}
        >
          {TIER_LABEL[t]}
          <span className={`block text-xs font-medium ${tier === t ? 'text-white/80' : 'text-gray-400'}`}>{VARIANT_DURATION_LABEL[t]}</span>
        </button>
      ))}
    </div>
  )
}

/* ── Legacy 4-level cards (kept for admin preview + subscription) ── */

export function PricingCard({ state, tier, billing, onChoose, currentPlan }: {
  state: MembershipPricingState
  tier: PlanTier
  billing: BillingCycle
  onChoose?: (name: string) => void
  currentPlan?: string
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
      {state.plans.map(plan => {
        const st = PLAN_STYLES[plan.id] ?? PLAN_STYLES.Bronze
        const p = plan.tiers[tier]
        const price = p[billing]
        const periodLabel = billing === 'quarterly' ? '/90 days' : billing === 'semiannual' ? '/180 days' : billing === 'annual' ? '/year' : '/month'
        const monthlyEquivalent = billing === 'annual' ? Math.round(price / 12) : billing === 'quarterly' ? Math.round(price / 3) : billing === 'semiannual' ? Math.round(price / 6) : price
        const isCurrent = !!currentPlan && plan.name === currentPlan
        return (
          <div
            key={plan.id}
            className={`relative flex flex-col rounded-2xl border bg-white dark:bg-gray-800 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 p-6 ${
              plan.popular ? `border-transparent ring-2 ${st.ring}` : 'border-gray-200 dark:border-gray-700'
            }`}
          >
            {plan.popular && (
              <span className={`absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-gradient-to-r ${st.badge} text-white text-xs font-bold shadow`}>
                Most Popular
              </span>
            )}
            {isCurrent && (
              <span className="absolute -bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-bold shadow whitespace-nowrap">
                Current Plan
              </span>
            )}
            <div className="flex items-center justify-between mb-3">
              <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${st.chip}`}>{plan.name}</span>
              <span className="text-xs uppercase tracking-wider text-gray-400">{TIER_LABEL[tier]}</span>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed min-h-[48px]">{plan.tagline}</p>
            <div className="mt-4 mb-1 flex items-end gap-1">
              <span className="text-3xl font-extrabold text-gray-900 dark:text-white">{formatPounds(price)}</span>
              <span className="text-xs text-gray-400 mb-1">{periodLabel}</span>
            </div>
            {billing === 'quarterly' && (
              <p className="text-xs text-emerald-600 mb-2">90 days access · £{monthlyEquivalent}/mo</p>
            )}
            {billing === 'semiannual' && (
              <p className="text-xs text-emerald-600 mb-2">180 days access · £{monthlyEquivalent}/mo</p>
            )}
            <ul className="mt-3 mb-6 space-y-2 flex-1">
              {plan.features.map((f, i) => (
                <li key={i} className="flex items-start gap-2 text-xs text-gray-600 dark:text-gray-300">
                  <svg className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>
                  <span>{f.text}</span>
                </li>
              ))}
            </ul>
            <button
              onClick={() => onChoose?.(plan.name)}
              className={`w-full py-2.5 rounded-xl text-xs font-semibold transition-all duration-200 ${
                plan.popular
                  ? `bg-gradient-to-r ${st.badge} text-white hover:opacity-90 shadow-md`
                  : 'border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700'
              }`}
            >
              Choose {plan.name}
            </button>
          </div>
        )
      })}
    </div>
  )
}
