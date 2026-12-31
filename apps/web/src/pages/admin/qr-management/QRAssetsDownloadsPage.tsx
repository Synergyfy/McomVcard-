import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import { adminService } from '../../../services/admin'
import { qrToPng } from '../../../components/admin/QrCodeSvg'
import type { DynamicQrCodeItem } from '../../../types'

export default function QRAssetsDownloadsPage() {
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
      setError('Failed to load QR assets')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const downloadPng = async (qr: DynamicQrCodeItem) => {
    try {
      const url = qr.url || `${window.location.origin}/qr/${qr.card?.slug || qr.id}`
      const png = await qrToPng(url, { fg: '#111827', bg: '#FFFFFF', style: 'rounded', scale: 14 })
      const a = document.createElement('a')
      a.href = png
      a.download = `${qr.card?.slug || qr.id}-qr.png`
      document.body.appendChild(a)
      a.click()
      a.remove()
      toast.success('QR PNG downloaded')
    } catch {
      toast.error('Failed to generate QR PNG')
    }
  }

  const filtered = codes.filter((c) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (c.title || '').toLowerCase().includes(q) || (c.destination || '').toLowerCase().includes(q)
  })

  return (
    <div className="space-y-6">
      <Helmet><title>QR Assets &amp; Downloads - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex items-center justify-between">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">QR Assets &amp; Print Downloads</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Export high-resolution PNG QR codes directly from live Dynamic QR records.</p>
        </div>
        <button onClick={() => void load()} className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-medium">Refresh</button>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search QR codes..."
          className="w-full sm:w-80 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
        />

        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading QR assets...</div>
        ) : error ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-xs text-red-500">{error}</p>
            <button onClick={() => void load()} className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs">Retry</button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No Dynamic QR codes available for download yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                  <th className="py-2 px-2">Label</th>
                  <th className="py-2 px-2">Destination</th>
                  <th className="py-2 px-2">Scans</th>
                  <th className="py-2 px-2">Download</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((q) => (
                  <tr key={q.id} className="border-b border-gray-50 dark:border-gray-700/50">
                    <td className="py-2 px-2 font-medium text-gray-900 dark:text-white">{q.title || q.card?.name || q.id}</td>
                    <td className="py-2 px-2 text-xs text-gray-500 max-w-[240px] truncate">{q.destination || q.url}</td>
                    <td className="py-2 px-2">{q.scans ?? q.card?.scans ?? 0}</td>
                    <td className="py-2 px-2">
                      <button onClick={() => void downloadPng(q)} className="px-3 py-1 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600">
                        Download High-Res PNG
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
