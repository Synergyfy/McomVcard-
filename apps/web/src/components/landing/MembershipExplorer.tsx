/* ------------------------------------------------------------------ */
/*  Interactive membership explorer.                                   */
/*                                                                     */
/*  Reuses the existing PricingCards components — LevelDropdown,       */
/*  BillingToggle, AccessCards and AccessComparison — so the landing   */
/*  pages show exactly the same data as /membership. Driven by the     */
/*  admin's pricing stores: business pricing for the business page,    */
/*  consumer pricing for the consumer page. No prices are hard-coded.  */
/* ------------------------------------------------------------------ */

import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  LevelDropdown,
  AccessCards,
  AccessComparison,
  BILLING_BY_TIER,
  usePublicBusinessPlans,
  type PlanLevel,
  type PlanTier,
} from '../public/PricingCards'
import { SectionHeading } from './SectionHeading'

export default function MembershipExplorer({ tone = 'orange', audience = 'business', ctaTo, ctaLabel }: {
  tone?: 'orange' | 'blue' | 'purple'
  audience?: 'business' | 'consumer'
  ctaTo?: string
  ctaLabel?: string
}) {
  const navigate = useNavigate()
  const isConsumer = audience === 'consumer'
  const { state } = usePublicBusinessPlans()
  const [level, setLevel] = useState<PlanLevel>('Gold')
  const [tier, setTier] = useState<PlanTier>('Normal')
  const billing = BILLING_BY_TIER[tier]

  const finalCtaTo = ctaTo ?? (isConsumer ? '/find-a-business' : '/login')
  const finalCtaLabel = ctaLabel ?? (isConsumer ? 'Find a Business' : 'Start Your Business')

  const ctaBtn =
    tone === 'purple'
      ? 'bg-purple-600 hover:bg-purple-700 hover:shadow-purple-200'
      : tone === 'blue'
        ? 'bg-blue-600 hover:bg-blue-700 hover:shadow-blue-200'
        : 'bg-gradient-to-r from-orange-500 to-amber-500 hover:opacity-90 hover:shadow-orange-200'

  return (
    <section className="py-16 md:py-20 bg-gray-50 dark:bg-gray-900">
      <div className="max-w-7xl mx-auto px-4">
        <SectionHeading
          badge="Membership & access"
          title={isConsumer ? 'Issued by businesses you trust' : 'Compare your membership'}
          subtitle={isConsumer
            ? 'Consumers never purchase a VCard directly. Your Consumer VCard and level are issued through participating businesses, campaigns, loyalty milestones, or family & friend invitations.'
            : 'Pick a level, then choose Standard (90 days), Pro (180 days) or Pro+ (1 year) access.'}
          tone={tone}
        />

        {isConsumer ? (
          <div className="max-w-3xl mx-auto rounded-3xl border border-purple-100 dark:border-purple-500/20 bg-white dark:bg-gray-800 p-8 text-center shadow-sm">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">How Consumers Acquire an MCOM VCard</h3>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
              Every Consumer VCard is issued by a participating business, unlocked through a promotional campaign, earned via loyalty points or stamps, or shared through a Family &amp; Friends invitation.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to={finalCtaTo}
                className={`inline-flex items-center px-8 py-3 rounded-xl text-white text-sm font-bold shadow-md transition-all active:scale-[0.98] ${ctaBtn}`}
              >
                {finalCtaLabel}
                <svg className="w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" /></svg>
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center px-6 py-3 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-sm font-bold hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
              >
                Sign in with MCOM
              </Link>
            </div>
          </div>
        ) : (
          <div className="max-w-5xl mx-auto">
            {/* Step 1 — level */}
            <div className="mb-8">
              <p className="text-center text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-3">Step 1 · Choose your membership level</p>
              <LevelDropdown state={state} level={level} onChange={setLevel} />
            </div>

            {/* Step 2 — access */}
            <div className="mb-6">
              <div className="flex flex-col items-center gap-3 mb-6">
                <p className="text-center text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Step 2 · Choose your access</p>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 text-xs font-semibold">
                  Standard 90 days · Pro 180 days · Pro+ 1 year
                </span>
              </div>
              <AccessCards state={state} level={level} tier={tier} billing={billing} onSelect={setTier} onChoose={() => navigate(finalCtaTo)} />
            </div>

            {/* Comparison */}
            <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-6">
              <h3 className="text-base font-bold text-gray-900 dark:text-white mb-1">Compare {level} access</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
                Pro+ is an annual membership and provides the highest level of access and benefits.
              </p>
              <AccessComparison state={state} level={level} />
            </div>

            <div className="flex justify-center mt-8">
              <Link
                to={finalCtaTo}
                className={`inline-flex items-center px-8 py-3 rounded-xl text-white text-sm font-bold shadow-md transition-all active:scale-[0.98] ${ctaBtn}`}
              >
                {finalCtaLabel}
                <svg className="w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" /></svg>
              </Link>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 text-center mt-6">
              Standard gives access. Pro is the upgrade. Pro+ is the annual membership. Prices and durations come from the membership configuration and update automatically.
            </p>
          </div>
        )}
      </div>
    </section>
  )
}