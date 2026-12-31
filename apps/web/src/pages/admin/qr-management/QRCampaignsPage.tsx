import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import { adminApi } from '../../../services/adminAuth'
import { adminService } from '../../../services/admin'
import type { DynamicQrCodeItem } from '../../../types'

interface CampaignItem {
  id: string
  title: string
  status?: string
  start_date?: string
  end_date?: string
}

export default function QRCampaignsPage() {
  const [campaigns, setCampaigns] = useState<CampaignItem[]>([])
  const [qrCodes, setQrCodes] = useState<DynamicQrCodeItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [cRes, qRes] = await Promise.all([
        adminApi.get('/admin/campaigns').then((r) => r.data).catch(() => ({ data: [] })),
        adminService.getQrCodes({}).catch(() => []),
      ])
      setCampaigns(Array.isArray(cRes?.data) ? cRes.data : Array.isArray(cRes) ? cRes : [])
      setQrCodes(Array.isArray(qRes) ? qRes : [])
    } catch {
      setError('Failed to load QR campaigns')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  return (
    <div className="space-y-6">
      <Helmet><title>QR Campaigns - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">QR &amp; Promotional Campaigns</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Live promotional campaigns ({campaigns.length}) and scheduled Dynamic QR codes ({qrCodes.length}).</p>
        </div>
        <Link to="/admin/campaigns" className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600">
          All Campaigns
        </Link>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-12 text-center text-xs text-gray-400">Loading campaigns...</div>
      ) : error ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-10 text-center space-y-2">
          <p className="text-xs text-red-500">{error}</p>
          <button onClick={() => void load()} className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs">Retry</button>
        </div>
      ) : campaigns.length === 0 && qrCodes.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-12 text-center text-xs text-gray-500">
          No active QR campaigns found yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-2">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Campaigns ({campaigns.length})</h2>
            {campaigns.length === 0 ? (
              <p className="text-xs text-gray-500">No campaigns created yet.</p>
            ) : (
              campaigns.map((c) => (
                <div key={c.id} className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/40 flex justify-between text-xs">
                  <span className="font-medium text-gray-900 dark:text-white">{c.title}</span>
                  <span className="text-gray-500">{c.status || 'active'}</span>
                </div>
              ))
            )}
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-2">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Scheduled QR Codes ({qrCodes.length})</h2>
            {qrCodes.length === 0 ? (
              <p className="text-xs text-gray-500">No dynamic QR codes configured yet.</p>
            ) : (
              qrCodes.map((q) => (
                <div key={q.id} className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/40 flex justify-between text-xs">
                  <span className="font-medium text-gray-900 dark:text-white">{q.title || q.card?.name || q.id}</span>
                  <span className="text-gray-500">{q.scans ?? q.card?.scans ?? 0} scans</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
