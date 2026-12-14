import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { adminService } from '../../../services/admin'
import type { DynamicQrCodeItem } from '../../../types'

export default function QRRoutingRulesPage() {
  const [codes, setCodes] = useState<DynamicQrCodeItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await adminService.getQrCodes({})
      setCodes(Array.isArray(res) ? res : [])
    } catch {
      setError('Failed to load QR routing rules')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const toggleRule = async (qr: DynamicQrCodeItem) => {
    try {
      await adminService.updateQrCode(qr.id, { is_active: !qr.is_active })
      toast.success(`Routing rule ${!qr.is_active ? 'enabled' : 'paused'}`)
      await load()
    } catch {
      toast.error('Failed to update routing rule')
    }
  }

  const filtered = codes.filter((c) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (c.title || '').toLowerCase().includes(q) || (c.destination || '').toLowerCase().includes(q) || (c.card?.slug || '').toLowerCase().includes(q)
  })

  return (
    <div className="space-y-6">
      <Helmet><title>QR Routing Rules - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">QR Routing &amp; Schedule Rules</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Live redirect destinations, active schedule windows, and scan limits.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/admin/system-status" className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-medium">
            System Status
          </Link>
          <Link to="/admin/qr/codes" className="px-3.5 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold">
            Manage QR Codes
          </Link>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search label or destination..."
          className="w-full sm:w-80 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
        />

        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading routing rules...</div>
        ) : error ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-xs text-red-500">{error}</p>
            <button onClick={() => void load()} className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs">Retry</button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No QR routing rules configured yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                  <th className="py-2 px-2">Label / Type</th>
                  <th className="py-2 px-2">Destination</th>
                  <th className="py-2 px-2">Window</th>
                  <th className="py-2 px-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr key={c.id} className="border-b border-gray-50 dark:border-gray-700/50">
                    <td className="py-2 px-2 font-medium text-orange-600">{c.title || c.destination_type}</td>
                    <td className="py-2 px-2 max-w-[260px] truncate">{c.destination || c.url}</td>
                    <td className="py-2 px-2 text-gray-500">{String((c.schedule_rules as { window?: string } | undefined)?.window || 'always')}</td>
                    <td className="py-2 px-2">
                      <button onClick={() => void toggleRule(c)} className={`px-2 py-0.5 rounded-full text-xs font-semibold ${c.is_active ? 'bg-green-50 text-green-600' : 'bg-gray-100 text-gray-500'}`}>
                        {c.is_active ? 'Active' : 'Paused'}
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
