import { Helmet } from 'react-helmet-async'
import { Link, useSearchParams } from 'react-router-dom'
import { PlansPricingSection } from '../../../components/admin/pricing/PlansPricingSection'
import { EntitlementsSection } from '../../../components/admin/pricing/EntitlementsSection'
import { PromotionsSection } from '../../../components/admin/pricing/PromotionsSection'
import { UpgradesSection } from '../../../components/admin/pricing/UpgradesSection'
import { SettingsSection } from '../../../components/admin/pricing/SettingsSection'

type Section = 'plans' | 'entitlements' | 'upgrades' | 'promotions' | 'settings'

const SECTIONS: { id: Section; label: string }[] = [
  { id: 'plans', label: 'Business Plans & Pricing' },
  { id: 'entitlements', label: 'Entitlements Matrix' },
  { id: 'upgrades', label: 'Progression & Upgrades' },
  { id: 'promotions', label: 'Promotions & Coupons' },
  { id: 'settings', label: 'Billing Settings' },
]

export default function MembershipPricingPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const rawSection = searchParams.get('section') || 'plans'
  const section: Section = SECTIONS.some((s) => s.id === rawSection) ? (rawSection as Section) : 'plans'

  const setSection = (s: Section) => {
    setSearchParams(s === 'plans' ? {} : { section: s })
  }

  return (
    <div className="space-y-6">
      <Helmet><title>Membership &amp; Pricing - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Membership &amp; Pricing Hub</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Unified PostgreSQL-backed control for Business Plans, Consumer VCard Levels, Entitlements, Progression Rules, and Promotions.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/admin/membership/consumer-memberships" className="px-3.5 py-2 rounded-lg bg-purple-600 text-white text-xs font-semibold hover:bg-purple-700">
            Consumer Levels &amp; Progression Rules
          </Link>
          <Link to="/admin/membership/subcards" className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-medium text-gray-700 dark:text-gray-200">
            Subcard Unlock Queue
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            onClick={() => setSection(s.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              section === s.id
                ? 'bg-orange-500 text-white'
                : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {section === 'plans' && <PlansPricingSection />}
      {section === 'entitlements' && <EntitlementsSection />}
      {section === 'upgrades' && <UpgradesSection />}
      {section === 'promotions' && <PromotionsSection />}
      {section === 'settings' && <SettingsSection />}
    </div>
  )
}
