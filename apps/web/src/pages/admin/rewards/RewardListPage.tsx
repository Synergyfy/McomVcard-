import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import { adminApi } from '../../../services/adminAuth'
import { adminService } from '../../../services/admin'
import type { ComingSoonModuleConfig } from '../../../types'

interface RewardRow {
  id: number
  user_id?: number
  points?: number
  description?: string
  created_at?: string
}

export default function RewardListPage() {
  const [rewards, setRewards] = useState<RewardRow[]>([])
  const [mod, setMod] = useState<ComingSoonModuleConfig | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      adminApi.get('/admin/finance/rewards').then((r) => r.data).catch(() => ({ data: [] })),
      adminService.getComingSoonModules().catch(() => []),
    ]).then(([rRes, csRes]) => {
      const list = Array.isArray(rRes?.data) ? rRes.data : Array.isArray(rRes) ? rRes : []
      setRewards(list)
      const cs = Array.isArray(csRes) ? csRes.find((m) => m.key === 'mcom_rewards') || null : null
      setMod(cs)
    }).finally(() => setLoading(false))
  }, [])

  return (
    <div className="space-y-6">
      <Helmet><title>Rewards Ledger - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">MCOM Rewards Ledger</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Live reward transactions from `/admin/finance/rewards`.</p>
        </div>
        <Link to="/admin/integrations/coming-soon" className="px-3.5 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold">
          Configure Rewards Banner
        </Link>
      </div>

      {mod && mod.is_visible && (
        <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-xl p-4 text-xs text-amber-800 dark:text-amber-300">
          <span className="font-bold">{mod.title} ({mod.badge_text}):</span> {mod.custom_message}
        </div>
      )}

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading reward events...</div>
        ) : rewards.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No reward ledger entries recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                  <th className="py-2 px-2">ID</th>
                  <th className="py-2 px-2">Points</th>
                  <th className="py-2 px-2">Description</th>
                  <th className="py-2 px-2">Date</th>
                </tr>
              </thead>
              <tbody>
                {rewards.map((r) => (
                  <tr key={r.id} className="border-b border-gray-50 dark:border-gray-700/50">
                    <td className="py-2 px-2 font-mono">#{r.id}</td>
                    <td className="py-2 px-2 font-bold text-orange-600">{r.points ?? 0}</td>
                    <td className="py-2 px-2">{r.description || '—'}</td>
                    <td className="py-2 px-2 text-gray-500">{r.created_at ? new Date(r.created_at).toLocaleString() : '—'}</td>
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
