import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { adminService } from '../../../services/admin'
import type { Template } from '../../../types'

type TemplateVersionItem = Template & {
  updated_at?: string
  created_at?: string
}

export default function VCardVersionHistoryPage() {
  const [templates, setTemplates] = useState<TemplateVersionItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await adminService.getTemplates({ page: 1, limit: 100 })
      const list: TemplateVersionItem[] = Array.isArray(res?.data) ? res.data : []
      setTemplates(list)
    } catch {
      setError('Failed to load template versions')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const filtered = templates.filter((t) => t.name.toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="space-y-6">
      <Helmet><title>VCard Version History - VCard Management - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">VCard &amp; Template Revision Log</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Tracks saved templates and their latest modification timestamps in PostgreSQL.</p>
        </div>
        <button onClick={() => void load()} className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-medium">Refresh</button>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search templates..."
          className="w-full sm:w-80 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
        />

        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading template history...</div>
        ) : error ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-xs text-red-500">{error}</p>
            <button onClick={() => void load()} className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs">Retry</button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No template revisions found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                  <th className="py-2 px-2">Template</th>
                  <th className="py-2 px-2">Category</th>
                  <th className="py-2 px-2">Status</th>
                  <th className="py-2 px-2">Last Updated</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((t) => (
                  <tr key={t.id} className="border-b border-gray-50 dark:border-gray-700/50">
                    <td className="py-2 px-2 font-medium text-gray-900 dark:text-white">{t.name}</td>
                    <td className="py-2 px-2 text-gray-500">{t.category || 'General'}</td>
                    <td className="py-2 px-2 text-gray-600 dark:text-gray-300">{t.status || 'active'}</td>
                    <td className="py-2 px-2 text-gray-500">{t.updated_at ? new Date(t.updated_at).toLocaleString() : '—'}</td>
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
