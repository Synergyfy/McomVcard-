import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { adminService } from '../../../services/admin'
import type { DynamicQrCodeItem } from '../../../types'

export default function DynamicQRContentRulesPage() {
  const [rules, setRules] = useState<DynamicQrCodeItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await adminService.getQrCodes({})
      setRules(Array.isArray(res) ? res : [])
    } catch {
      setError('Failed to load dynamic QR content rules')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const toggleActive = async (qr: DynamicQrCodeItem) => {
    try {
      await adminService.updateQrCode(qr.id, { is_active: !qr.is_active })
      toast.success(`QR rule ${!qr.is_active ? 'activated' : 'paused'}`)
      await load()
    } catch {
      toast.error('Failed to update QR rule')
    }
  }

  const filtered = rules.filter((r) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (r.title || '').toLowerCase().includes(q) || (r.destination || '').toLowerCase().includes(q) || (r.card?.slug || '').toLowerCase().includes(q)
  })

  return (
    <div className="space-y-6">
      <Helmet><title>Dynamic QR Content Rules - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Dynamic QR Content &amp; Schedule Rules</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Live active-period, schedule, content payload, and social-share-on-scan rules.</p>
        </div>
        <Link to="/admin/qr/codes" className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600">
          Create / Edit QR Rules
        </Link>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search label, slug, destination..."
          className="w-full sm:w-80 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
        />

        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading dynamic QR rules...</div>
        ) : error ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-xs text-red-500">{error}</p>
            <button onClick={() => void load()} className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs">Retry</button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No dynamic QR rules configured yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                  <th className="py-2 px-2">Title / Card</th>
                  <th className="py-2 px-2">Destination</th>
                  <th className="py-2 px-2">Active Period</th>
                  <th className="py-2 px-2">Share on Scan</th>
                  <th className="py-2 px-2">Scans</th>
                  <th className="py-2 px-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id} className="border-b border-gray-50 dark:border-gray-700/50">
                    <td className="py-2 px-2">
                      <p className="font-medium text-gray-900 dark:text-white">{r.title || r.card?.name || r.id}</p>
                      <p className="text-xs font-mono text-gray-400">{r.destination_type}</p>
                    </td>
                    <td className="py-2 px-2 max-w-[220px] truncate text-gray-600 dark:text-gray-300">{r.destination || r.url}</td>
                    <td className="py-2 px-2 text-xs text-gray-500">
                      {r.active_from ? new Date(r.active_from).toLocaleDateString() : 'Always'} → {r.active_until ? new Date(r.active_until).toLocaleDateString() : 'No expiry'}
                    </td>
                    <td className="py-2 px-2">{r.enable_social_share_on_scan ? 'Yes' : 'No'}</td>
                    <td className="py-2 px-2 font-semibold">{r.scans ?? r.card?.scans ?? 0}</td>
                    <td className="py-2 px-2">
                      <button onClick={() => void toggleActive(r)} className={`px-2 py-0.5 rounded-full text-xs font-semibold ${r.is_active ? 'bg-green-50 text-green-600' : 'bg-gray-100 text-gray-500'}`}>
                        {r.is_active ? 'Active' : 'Paused'}
                      </button>
                    </td>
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
