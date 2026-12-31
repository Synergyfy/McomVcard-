import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { plansService, type Plan } from '../../../services/plans'
import { adminService } from '../../../services/admin'
import { getCapabilitySchemaForAudience } from '../../../services/planCapabilitySchema'
import type { MembershipTierConfig } from '../../../types'

export function EntitlementsSection() {
  const [plans, setPlans] = useState<Plan[]>([])
  const [tiers, setTiers] = useState<MembershipTierConfig[]>([])
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true)
    try {
      const [pRes, tRes] = await Promise.all([
        plansService.list('business').catch(() => []),
        adminService.getMembershipTiers().catch(() => []),
      ])
      setPlans(Array.isArray(pRes) ? pRes : [])
      setTiers(Array.isArray(tRes) ? tRes : [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const schema = getCapabilitySchemaForAudience('business')

  const toggleFlag = async (plan: Plan, key: string, current: boolean) => {
    try {
      const nextCfg = {
        quotas: { ...(plan.configuration?.quotas || {}) },
        featureFlags: { ...(plan.configuration?.featureFlags || {}), [key]: !current },
      }
      await plansService.update(plan.id, { configuration: nextCfg })
      setPlans((prev) => prev.map((p) => (p.id === plan.id ? { ...p, configuration: nextCfg } : p)))
      toast.success(`Updated ${plan.name}`)
    } catch {
      toast.error('Failed to update entitlement')
    }
  }

  if (loading) {
    return <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-10 text-center text-xs text-gray-400">Loading entitlements...</div>
  }

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Business Plan Entitlement Matrix</h2>
            <p className="text-xs text-gray-500">Live quotas and feature flags read from `/admin/plans?audience=business`.</p>
          </div>
          <Link to="/admin/plans" className="text-xs text-orange-600 hover:underline">Edit Numeric Limits →</Link>
        </div>

        {plans.length === 0 ? (
          <p className="text-xs text-gray-500 py-6 text-center">No business plans configured yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                  <th className="py-2 px-2">Capability</th>
                  {plans.map((p) => (
                    <th key={p.id} className="py-2 px-2 text-center font-semibold text-gray-700 dark:text-gray-200">{p.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {schema.quotas.map((q) => (
                  <tr key={q.key} className="border-b border-gray-50 dark:border-gray-700/50">
                    <td className="py-2 px-2 font-medium text-gray-700 dark:text-gray-300">{q.label}</td>
                    {plans.map((p) => {
                      const val = p.configuration?.quotas?.[q.key]
                      return (
                        <td key={p.id} className="py-2 px-2 text-center font-mono text-xs">
                          {val === undefined ? '—' : String(val)}
                        </td>
                      )
                    })}
                  </tr>
                ))}
                {schema.featureFlags.map((f) => (
                  <tr key={f.key} className="border-b border-gray-50 dark:border-gray-700/50">
                    <td className="py-2 px-2 font-medium text-gray-700 dark:text-gray-300">{f.label}</td>
                    {plans.map((p) => {
                      const val = Boolean(p.configuration?.featureFlags?.[f.key])
                      return (
                        <td key={p.id} className="py-2 px-2 text-center">
                          <button
                            onClick={() => void toggleFlag(p, f.key, val)}
                            className={`px-2 py-0.5 rounded text-xs font-semibold ${val ? 'bg-green-50 text-green-600' : 'bg-gray-100 text-gray-400'}`}
                          >
                            {val ? 'Enabled' : 'Off'}
                          </button>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Consumer VCard Level Subcard &amp; eCard Allowances</h2>
            <p className="text-xs text-gray-500">Live allowances read from `/admin/memberships/tiers`.</p>
          </div>
          <Link to="/admin/membership/consumer-memberships" className="text-xs text-orange-600 hover:underline">Manage Levels →</Link>
        </div>

        {tiers.length === 0 ? (
          <p className="text-xs text-gray-500 py-6 text-center">No consumer membership tiers configured yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                  <th className="py-2 px-2">Level</th>
                  <th className="py-2 px-2">Family Limit</th>
                  <th className="py-2 px-2">Friend Limit</th>
                  <th className="py-2 px-2">eCards Allowed</th>
                  <th className="py-2 px-2">Max eCard Value</th>
                </tr>
              </thead>
              <tbody>
                {tiers.map((t) => (
                  <tr key={t.id} className="border-b border-gray-50 dark:border-gray-700/50">
                    <td className="py-2 px-2 font-semibold text-gray-900 dark:text-white">{t.name}</td>
                    <td className="py-2 px-2">{t.family_card_limit}</td>
                    <td className="py-2 px-2">{t.friend_card_limit}</td>
                    <td className="py-2 px-2">{t.e_card_allowed ? `Yes (up to ${t.max_e_cards})` : 'No'}</td>
                    <td className="py-2 px-2">{t.e_card_max_value ? `£${t.e_card_max_value}` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
