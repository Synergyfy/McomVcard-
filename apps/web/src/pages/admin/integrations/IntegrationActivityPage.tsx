import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { adminService, type AdminIntegrationActivity } from '../../../services/admin'

export default function IntegrationActivityPage() {
  const [data, setData] = useState<AdminIntegrationActivity | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await adminService.getIntegrationActivity(100)
      setData(res)
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to load integration activity'
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const events = (data?.webhook_events || []).filter((e) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return e.event.toLowerCase().includes(q) || e.platform.toLowerCase().includes(q) || e.event_hash.toLowerCase().includes(q)
  })

  return (
    <div className="space-y-6">
      <Helmet><title>Integration Activity - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Integration &amp; Webhook Activity</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Real-time audit feed of webhook triggers, MCOM Central links, and sync events.
          </p>
        </div>
        <button onClick={() => void load()} className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-medium text-gray-700 dark:text-gray-200">
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500">Webhook Events</p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{data?.summary?.total_webhook_events ?? 0}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500">Linked Users</p>
          <p className="text-2xl font-bold text-blue-600 mt-1">{data?.summary?.linked_users ?? 0}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500">Entitled Users</p>
          <p className="text-2xl font-bold text-orange-600 mt-1">{data?.summary?.active_entitled_users ?? 0}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500">Central Hub</p>
          <p className="text-lg font-bold text-green-600 mt-1">{data?.summary?.mcom_central_configured ? 'Configured' : 'Local'}</p>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by event, platform, hash..."
          className="w-full sm:w-80 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
        />

        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading activity...</div>
        ) : error ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-xs text-red-500">{error}</p>
            <button onClick={() => void load()} className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs">Retry</button>
          </div>
        ) : events.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No integration events recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                  <th className="py-2 px-2 font-medium">Timestamp</th>
                  <th className="py-2 px-2 font-medium">Event</th>
                  <th className="py-2 px-2 font-medium">Platform</th>
                  <th className="py-2 px-2 font-medium">Hash</th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev) => (
                  <tr key={ev.event_hash} className="border-b border-gray-50 dark:border-gray-700/50">
                    <td className="py-2 px-2 text-gray-500 whitespace-nowrap">{new Date(ev.created_at).toLocaleString()}</td>
                    <td className="py-2 px-2 font-mono text-xs text-orange-600">{ev.event}</td>
                    <td className="py-2 px-2 text-gray-600 dark:text-gray-300">{ev.platform}</td>
                    <td className="py-2 px-2 font-mono text-xs text-gray-400">{ev.event_hash.slice(0, 12)}...</td>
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
