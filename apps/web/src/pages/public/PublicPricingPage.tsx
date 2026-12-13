import { useState, useEffect } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  LevelDropdown,
  AccessCards,
  AccessComparison,
  BILLING_BY_TIER,
  usePublicBusinessPlans,
  type PlanLevel,
  type PlanTier,
  type PricingAudience,
} from '../../components/public/PricingCards'

/* ------------------------------------------------------------------ */
/*  Public pricing page — /membership                                  */
/*  - Business tab loads live plans from GET /api/plans/public         */
/*    ?audience=business.                                              */
/*  - Consumer tab clarifies that consumers NEVER purchase a card or   */
/*    VCard directly — they acquire VCards through participating       */
/*    businesses, campaigns, loyalty milestones, or invitations.       */
/* ------------------------------------------------------------------ */

export default function PublicPricingPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const audienceParam = searchParams.get('audience') as PricingAudience | null
  const [audience, setAudience] = useState<PricingAudience>(audienceParam === 'consumer' ? 'consumer' : 'business')
  const { state, loading } = usePublicBusinessPlans()
  const [level, setLevel] = useState<PlanLevel>('Gold')
  const [tier, setTier] = useState<PlanTier>('Normal')
  const billing = BILLING_BY_TIER[tier]

  useEffect(() => {
    setSearchParams({ audience }, { replace: true })
  }, [audience, setSearchParams])

  const choose = (_lvl: PlanLevel, _t: PlanTier) => {
    navigate('/login')
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white dark:from-gray-900 dark:to-gray-950">
      <Helmet><title>Membership Pricing - MCOM VCard</title></Helmet>

      {/* Hero */}
      <div className="pt-14 pb-10 px-4 text-center">
        <div className="max-w-3xl mx-auto">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-50 dark:bg-orange-500/10 text-orange-600 text-xs font-semibold mb-4">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
            Membership &amp; Acquisition
          </span>
          <h1 className="text-3xl md:text-5xl font-extrabold text-gray-900 dark:text-white tracking-tight">
            {audience === 'business' ? 'Pricing that grows with your business' : 'How Consumers Get an MCOM VCard'}
          </h1>
          <p className="mt-4 text-sm md:text-base text-gray-500 dark:text-gray-400 max-w-2xl mx-auto">
            {audience === 'business'
              ? 'Business memberships across Bronze, Silver, Gold, and Platinum with Standard, Pro, and Pro+ access — configured by MCOM Admin.'
              : 'Consumers never purchase a VCard directly. Your Consumer VCard and membership level are issued through participating businesses, promotional campaigns, loyalty milestones, or Family & Friends invitations.'}
          </p>

          {/* Audience switch */}
          <div className="mt-6 inline-flex items-center gap-1 p-1 rounded-xl bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
            {(['business', 'consumer'] as const).map((a) => (
              <button
                key={a}
                onClick={() => setAudience(a)}
                className={`px-5 py-2 rounded-lg text-sm font-semibold transition-all ${
                  audience === a
                    ? 'bg-white dark:bg-gray-900 text-blue-600 dark:text-blue-400 shadow-sm'
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                }`}
              >
                {a === 'business' ? 'Business Plans' : 'For Consumers'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {audience === 'consumer' ? (
        <div className="px-4 pb-16">
          <div className="max-w-4xl mx-auto rounded-3xl border border-purple-200 dark:border-purple-500/30 bg-white dark:bg-gray-900 p-8 md:p-10 shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div>
                <span className="inline-block px-3 py-1 rounded-full bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300 text-xs font-bold uppercase tracking-wide mb-3">
                  No Direct Purchase Required
                </span>
                <h2 className="text-2xl font-extrabold text-gray-900 dark:text-white">
                  Issued by Participating Businesses &amp; Campaigns
                </h2>
                <p className="mt-2 text-sm text-gray-600 dark:text-gray-300 leading-relaxed max-w-xl">
                  MCOM VCard is designed so consumers never buy a membership card. Connect with a participating business, claim an offer or loyalty milestone, or accept a Family &amp; Friends subcard invitation to unlock your Consumer VCard, Central Wallet, eCards, and level progression.
                </p>
              </div>
              <div className="flex flex-col gap-2.5 shrink-0">
                <Link
                  to="/find-a-business"
                  className="px-6 py-3 rounded-xl bg-purple-600 text-white text-sm font-bold text-center hover:bg-purple-700 transition-colors shadow-md"
                >
                  Browse Participating Businesses
                </Link>
                <Link
                  to="/login"
                  className="px-6 py-3 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-sm font-semibold text-center hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                >
                  Sign In to Your Account
                </Link>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-8">
              {[
                { title: 'Business Issuance', desc: 'Scan or claim a Consumer VCard directly from a participating local business.' },
                { title: 'Campaigns & Offers', desc: 'Join seasonal or promotional campaigns to receive cards and eCards.' },
                { title: 'Loyalty & Rewards', desc: 'Progress automatically through membership levels via scans, shares, and redemptions.' },
                { title: 'Family & Friends', desc: 'Receive locked Family or Friend subcards and attached eCards from cardholders.' },
              ].map((item) => (
                <div key={item.title} className="rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-700 p-4">
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white">{item.title}</h3>
                  <p className="mt-1 text-xs text-gray-600 dark:text-gray-300 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Selection flow */}
          <div className="px-4 pb-12">
            <div className="max-w-5xl mx-auto">
              {loading ? (
                <div className="flex justify-center py-12">
                  <div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
                </div>
              ) : (
                <>
                  {/* Step 1 */}
                  <div className="mb-8">
                    <p className="text-center text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-3">Step 1 · Choose your membership level</p>
                    <LevelDropdown state={state} level={level} onChange={setLevel} />
                  </div>

                  {/* Step 2 */}
                  <div className="mb-6">
                    <div className="flex flex-col items-center gap-4">
                      <p className="text-center text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Step 2 · Choose your access</p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <span className="text-xs text-gray-500 dark:text-gray-400 font-semibold">Business Membership</span>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 text-xs font-semibold">
                          Standard 90 days · Pro 180 days · Pro+ 1 year
                        </span>
                      </div>
                    </div>
                  </div>

                  <AccessCards
                    state={state}
                    level={level}
                    tier={tier}
                    billing={billing}
                    onSelect={setTier}
                    onChoose={choose}
                  />

                  <p className="text-center text-xs text-gray-500 dark:text-gray-400 mt-6">
                    Standard gives access. Pro is the upgrade. Pro+ is the annual membership with the highest access and benefits.
                  </p>
                </>
              )}
            </div>
          </div>

          {/* Comparison table */}
          <div className="px-4 pb-16">
            <div className="max-w-5xl mx-auto rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-8">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-1">Compare {level} access</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-6">
                Standard · Pro · Pro+ — what each access level includes for {level}. Pro+ is an annual membership and provides the highest level of access and benefits.
              </p>
              <AccessComparison state={state} level={level} />
            </div>
          </div>
        </>
      )}
    </div>
  )
}
