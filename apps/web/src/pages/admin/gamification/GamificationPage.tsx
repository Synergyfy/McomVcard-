import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import { adminService } from '../../../services/admin'
import type { ComingSoonModuleConfig, ProgressionRuleConfig } from '../../../types'

export default function GamificationPage() {
  const [modules, setModules] = useState<ComingSoonModuleConfig[]>([])
  const [rules, setRules] = useState<ProgressionRuleConfig[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      adminService.getComingSoonModules().catch(() => []),
      adminService.getProgressionRules().catch(() => []),
    ]).then(([mRes, rRes]) => {
      setModules(Array.isArray(mRes) ? mRes : [])
      setRules(Array.isArray(rRes) ? rRes : [])
    }).finally(() => setLoading(false))
  }, [])

  const spinMod = modules.find((m) => m.key === 'mcom_spin')

  return (
    <div className="space-y-6">
      <Helmet><title>Gamification &amp; Progression - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Gamification &amp; MCOM Spin</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Live Consumer Progression Rules and Coming Soon MCOM Spin status.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/admin/integrations/coming-soon" className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-medium">
            Manage MCOM Spin
          </Link>
          <Link to="/admin/membership/consumer-memberships" className="px-3.5 py-2 rounded-lg bg-purple-600 text-white text-xs font-semibold">
            Edit Progression Rules
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-12 text-center text-xs text-gray-400">Loading...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 space-y-2">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">MCOM Spin Module</h2>
            {spinMod ? (
              <div className="text-xs space-y-1">
                <p className="font-semibold">{spinMod.title} — <span className="text-amber-600">{spinMod.badge_text}</span></p>
                <p className="text-gray-500">{spinMod.custom_message}</p>
                <p className="text-xs text-gray-400">Visibility: {spinMod.is_visible ? 'Visible' : 'Hidden'}</p>
              </div>
            ) : (
              <p className="text-xs text-gray-500">Module not configured yet.</p>
            )}
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 space-y-2">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Active Progression Milestones ({rules.length})</h2>
            {rules.length === 0 ? (
              <p className="text-xs text-gray-500">No progression rules configured yet.</p>
            ) : (
              <div className="space-y-2">
                {rules.map((r) => (
                  <div key={r.id} className="p-2.5 rounded-lg bg-gray-50 dark:bg-gray-700/40 text-xs flex justify-between">
                    <span className="font-medium text-gray-900 dark:text-white">{r.source_tier?.name || 'Any'} → {r.target_tier?.name || r.target_tier_id}</span>
                    <span className="text-gray-500">{r.metric} ≥ {r.threshold}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
