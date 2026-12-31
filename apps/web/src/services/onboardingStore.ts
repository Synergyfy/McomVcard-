import type { BillingCycle, MembershipPricingState, PlanLevel, PlanTier } from '../types/business'
import { loadSeasons, seasonStatus, type Season } from './catalogStore'

export function formatPounds(value: number): string {
  return `£${Number(value || 0).toLocaleString('en-GB')}`
}

/* ------------------------------------------------------------------ */
/*  Onboarding store — captures the membership a business picks during */
/*  the Get Started → MCOM Solutions → Choose Membership flow.         */
/*  In-memory working state (zero localStorage, zero mock business).   */
/* ------------------------------------------------------------------ */

export interface OnboardingSelection {
  level: PlanLevel
  tier: PlanTier
  billing: BillingCycle
  planName: string
  price: number
  seasonName: string
  seasonColor: string
  startDate: string
  endDate: string
  status: string
  businessName: string
  businessOwner: string
}

let onboardingSelectionMemory: OnboardingSelection | null = null

export const BILLING_LABEL: Record<BillingCycle, string> = {
  monthly: 'Monthly (promo)',
  quarterly: '90 days Access',
  semiannual: '180 days Access',
  annual: 'Annual',
}

export const TIER_LABEL: Record<PlanTier, string> = {
  Normal: 'Standard',
  Pro: 'Pro',
  'Pro+': 'Pro+',
}

export function onboardingSeason(now = new Date()): Season | undefined {
  const all = loadSeasons()
  return all.find((s) => seasonStatus(s, now) === 'active') ?? all.find((s) => seasonStatus(s, now) === 'upcoming') ?? all[0]
}

export function buildSelection(
  state: MembershipPricingState,
  level: PlanLevel,
  tier: PlanTier,
  billing: BillingCycle,
  now = new Date(),
  businessMeta?: { businessName?: string; businessOwner?: string },
): OnboardingSelection {
  const plan = state.plans.find((p) => p.id === level) ?? state.plans[0]
  const season = onboardingSeason(now)
  const start = now
  const end = new Date(start)
  if (billing === 'monthly') end.setMonth(end.getMonth() + 1)
  else if (billing === 'quarterly') end.setMonth(end.getMonth() + 3)
  else if (billing === 'semiannual') end.setMonth(end.getMonth() + 6)
  else end.setFullYear(end.getFullYear() + 1)

  const fmt = (d: Date) => d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
  const tierName = tier === 'Normal' ? '' : `${TIER_LABEL[tier]} `
  const planLabel = plan?.name ?? level
  const price = plan?.tiers?.[tier]?.[billing] ?? 0

  return {
    level: plan?.id ?? level,
    tier,
    billing,
    planName: `${planLabel} ${tierName}membership`.trim(),
    price,
    seasonName: season?.name ?? '—',
    seasonColor: season?.color ?? '#F97316',
    startDate: fmt(start),
    endDate: fmt(end),
    status: 'Active',
    businessName: businessMeta?.businessName ?? '',
    businessOwner: businessMeta?.businessOwner ?? '',
  }
}

export function saveOnboardingSelection(sel: OnboardingSelection): OnboardingSelection {
  onboardingSelectionMemory = sel
  return sel
}

export function loadOnboardingSelection(): OnboardingSelection | null {
  return onboardingSelectionMemory
}

export function clearOnboardingSelection() {
  onboardingSelectionMemory = null
}
