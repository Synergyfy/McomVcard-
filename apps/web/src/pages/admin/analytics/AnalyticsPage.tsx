import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { adminService, type AdminQrAnalytics, type EngagementOverview } from '../../../services/admin'
import { adminApi } from '../../../services/adminAuth'

type Range = 'today' | '7d' | '30d' | '90d'

export default function AnalyticsPage() {
  const [range, setRange] = useState<Range>('30d')
  const [stats, setStats] = useState<Record<string, unknown>>({})
  const [qrStats, setQrStats] = useState<AdminQrAnalytics | null>(null)
  const [campaignsCount, setCampaignsCount] = useState(0)
  const [engagement, setEngagement] = useState<EngagementOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async (r: Range) => {
    setLoading(true)
    setError(null)
    try {
      const [dashRes, qrRes, campRes, engagementRes] = await Promise.all([
        adminService.getStats(r),
        adminService.getQrAnalytics().catch(() => null),
        adminApi.get('/admin/campaigns').then((res) => res.data).catch(() => ({ data: [] })),
        adminService.getEngagementOverview().catch(() => null),
      ])
      setEngagement(engagementRes)
      setStats((dashRes as unknown as Record<string, unknown>) || {})
      setQrStats(qrRes)
      const campList = Array.isArray(campRes?.data) ? campRes.data : Array.isArray(campRes) ? campRes : []
      setCampaignsCount(campList.length)
    } catch {
      setError('Failed to load analytics')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load(range)
  }, [range])

  const kpis = (stats.stats || stats) as Record<string, number | undefined>

  return (
    <div className="space-y-6">
      <Helmet><title>Platform Analytics - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Platform Analytics &amp; Engagement</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Live user, VCard, revenue, campaign, and Dynamic QR telemetry from PostgreSQL.</p>
        </div>
        <div className="flex gap-1.5">
          {(['today', '7d', '30d', '90d'] as Range[]).map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold uppercase ${
                range === r ? 'bg-orange-500 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-12 text-center text-xs text-gray-400">Loading analytics...</div>
      ) : error ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-10 text-center space-y-2">
          <p className="text-xs text-red-500">{error}</p>
          <button onClick={() => void load(range)} className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs">Retry</button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500">Total Users</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{Number(kpis.total_users ?? 0).toLocaleString()}</p>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500">Active VCards</p>
              <p className="text-2xl font-bold text-green-600 mt-1">{Number(kpis.active_vcards ?? kpis.total_vcards ?? 0).toLocaleString()}</p>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500">Dynamic QR Scans</p>
              <p className="text-2xl font-bold text-orange-600 mt-1">{Number(qrStats?.total_scans ?? kpis.total_scans ?? 0).toLocaleString()}</p>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500">Active Campaigns</p>
              <p className="text-2xl font-bold text-blue-600 mt-1">{campaignsCount}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500">Card Shares</p>
              <p className="text-2xl font-bold text-blue-600 mt-1">{engagement?.shares ?? 0}</p>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500">Exchanges</p>
              <p className="text-2xl font-bold text-indigo-600 mt-1">{engagement?.exchanges ?? 0}</p>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500">Pending Exchanges</p>
              <p className="text-2xl font-bold text-amber-600 mt-1">{engagement?.pending_exchanges ?? 0}</p>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500">Redemptions</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1">{engagement?.redemptions ?? 0}</p>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500">Shareable Content</p>
              <p className="text-2xl font-bold text-orange-600 mt-1">{engagement?.active_shareable_content ?? 0}</p>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 space-y-3">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Top Dynamic QR Codes</h2>
            {!qrStats?.top_qr_codes?.length ? (
              <p className="text-xs text-gray-500 py-6 text-center">No QR scan events recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                      <th className="py-2 px-2">QR Label</th>
                      <th className="py-2 px-2">Destination</th>
                      <th className="py-2 px-2">Scans</th>
                    </tr>
                  </thead>
                  <tbody>
                    {qrStats.top_qr_codes.map((c) => (
                      <tr key={c.id} className="border-b border-gray-50 dark:border-gray-700/50">
                        <td className="py-2 px-2 font-medium text-gray-900 dark:text-white">{c.title || c.card?.name || c.id}</td>
                        <td className="py-2 px-2 text-xs text-gray-500">{c.destination || c.url}</td>
                        <td className="py-2 px-2 font-semibold">{c.scans ?? c.card?.scans ?? 0}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
