import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import { adminService } from '../../../services/admin'
import type { ActivityLog } from '../../../types'

export default function TemplateActivityPage() {
  const [logs, setLogs] = useState<ActivityLog[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  useEffect(() => {
    adminService.getActivityLogs({ page: 1, limit: 100 }).then((res) => {
      setLogs(Array.isArray(res?.data) ? res.data : [])
    }).catch(() => setLogs([])).finally(() => setLoading(false))
  }, [])

  const filtered = logs.filter((l) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return `${l.action} ${l.description || ''} ${l.module || ''}`.toLowerCase().includes(q)
  })

  return (
    <div className="space-y-6">
      <Helmet><title>Template Activity - VCard Management - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5">
        <Link to="/admin/vcard-management" className="text-xs text-orange-600 hover:underline">← VCard Management</Link>
        <h1 className="text-base font-bold text-gray-900 dark:text-white mt-1">Template Audit Activity</h1>
        <p className="text-xs text-gray-500 dark:text-gray-400">Live audit trail of template changes and publishing actions.</p>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter audit trail..."
          className="w-full sm:w-80 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
        />
        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading activity...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No template activity records yet.</div>
        ) : (
          <div className="divide-y divide-gray-100 dark:divide-gray-700">
            {filtered.map((a) => (
              <div key={a.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                <div>
                  <p className="font-medium text-gray-900 dark:text-white">{a.action}</p>
                  <p className="text-xs text-gray-500">{a.description || a.module || '—'}</p>
                </div>
                <span className="text-xs text-gray-400 whitespace-nowrap">{new Date(a.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
