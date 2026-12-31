import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { adminService } from '../../../services/admin'
import type { MembershipTierConfig, ProgressionRuleConfig } from '../../../types'

export function UpgradesSection() {
  const [tiers, setTiers] = useState<MembershipTierConfig[]>([])
  const [rules, setRules] = useState<ProgressionRuleConfig[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      adminService.getMembershipTiers().catch(() => []),
      adminService.getProgressionRules().catch(() => []),
    ]).then(([tRes, rRes]) => {
      setTiers(Array.isArray(tRes) ? tRes : [])
      setRules(Array.isArray(rRes) ? rRes : [])
    }).finally(() => setLoading(false))
  }, [])

  const tierName = (id?: string | null) => tiers.find((t) => t.id === id)?.name || (id ? `Tier #${id}` : 'Any')

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-white">Level Progression &amp; Upgrade Rules</h2>
          <p className="text-xs text-gray-500">Live progression rules configured in `/admin/memberships/progression-rules`.</p>
        </div>
        <Link to="/admin/membership/consumer-memberships" className="px-3.5 py-1.5 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600">
          Edit Levels &amp; Progression Rules
        </Link>
      </div>

      {loading ? (
        <div className="py-10 text-center text-xs text-gray-400">Loading progression rules...</div>
      ) : rules.length === 0 ? (
        <div className="py-10 text-center text-xs text-gray-500">No progression rules defined yet. Create rules under Consumer Levels &amp; Rules.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                <th className="py-2 px-2">Transition</th>
                <th className="py-2 px-2">Metric / Threshold</th>
                <th className="py-2 px-2">Auto Upgrade</th>
                <th className="py-2 px-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((r) => (
                <tr key={r.id} className="border-b border-gray-50 dark:border-gray-700/50">
                  <td className="py-2 px-2 font-medium text-gray-900 dark:text-white">
                    {r.source_tier?.name || tierName(r.source_tier_id)} → {r.target_tier?.name || tierName(r.target_tier_id)}
                  </td>
                  <td className="py-2 px-2">{r.metric} ≥ {r.threshold}</td>
                  <td className="py-2 px-2">{r.auto_upgrade ? 'Automatic' : 'Manual approval'}</td>
                  <td className="py-2 px-2">{r.is_active ? 'Active' : 'Disabled'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
