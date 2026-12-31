import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import { adminService } from '../../../services/admin'
import type { ActivityLog } from '../../../types'

export default function CardActivityPage() {
  const [logs, setLogs] = useState<ActivityLog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await adminService.getActivityLogs({ page: 1, limit: 100, search: search.trim() || undefined })
      setLogs(Array.isArray(res?.data) ? res.data : [])
    } catch {
      setError('Failed to load card activity logs')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const cardLogs = logs.filter((l) => {
    const hay = `${l.action} ${l.module || ''} ${l.description || ''}`.toLowerCase()
    if (search.trim()) return hay.includes(search.trim().toLowerCase())
    return true
  })

  return (
    <div className="space-y-6">
      <Helmet><title>Card Activity - Card Management - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex items-center justify-between gap-4">
        <div>
          <Link to="/admin/card-management" className="text-xs text-orange-600 hover:underline">← Card Management</Link>
          <h1 className="text-base font-bold text-gray-900 dark:text-white mt-1">Card &amp; Template Activity Feed</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Real-time card, template, and QR audit events from the backend activity log.</p>
        </div>
        <button onClick={() => void load()} className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-medium">Refresh</button>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search action, module, description..."
          className="w-full sm:w-80 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
        />

        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading activity logs...</div>
        ) : error ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-xs text-red-500">{error}</p>
            <button onClick={() => void load()} className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs">Retry</button>
          </div>
        ) : cardLogs.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No card activity logged yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                  <th className="py-2 px-2">Time</th>
                  <th className="py-2 px-2">Action</th>
                  <th className="py-2 px-2">Module</th>
                  <th className="py-2 px-2">Description</th>
                  <th className="py-2 px-2">Actor</th>
                </tr>
              </thead>
              <tbody>
                {cardLogs.map((l) => (
                  <tr key={l.id} className="border-b border-gray-50 dark:border-gray-700/50">
                    <td className="py-2 px-2 text-gray-500 whitespace-nowrap">{new Date(l.created_at).toLocaleString()}</td>
                    <td className="py-2 px-2 font-mono text-xs text-orange-600">{l.action}</td>
                    <td className="py-2 px-2 text-gray-600 dark:text-gray-300">{l.module || '—'}</td>
                    <td className="py-2 px-2 text-gray-700 dark:text-gray-200">{l.description || '—'}</td>
                    <td className="py-2 px-2 text-gray-500">{l.admin_name || 'System'}</td>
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
