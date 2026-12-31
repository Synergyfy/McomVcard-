import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import { adminService, type AdminQrAnalytics } from '../../../services/admin'
import type { DynamicQrCodeItem } from '../../../types'

export default function QRDashboardPage() {
  const [analytics, setAnalytics] = useState<AdminQrAnalytics | null>(null)
  const [codes, setCodes] = useState<DynamicQrCodeItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [aRes, cRes] = await Promise.all([
        adminService.getQrAnalytics(),
        adminService.getQrCodes({}),
      ])
      setAnalytics(aRes)
      setCodes(Array.isArray(cRes) ? cRes : [])
    } catch {
      setError('Failed to load QR dashboard telemetry')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const topCodes = analytics?.top_qr_codes || codes

  return (
    <div className="space-y-6">
      <Helmet><title>QR Management Dashboard - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Dynamic QR Operations Dashboard</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Live scan analytics, top performing QR codes, and social share metrics.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/admin/qr/codes" className="px-3.5 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600">
            Manage QR Codes
          </Link>
          <Link to="/admin/qr/analytics" className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-medium">
            Full Analytics
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-12 text-center text-xs text-gray-400">Loading QR dashboard...</div>
      ) : error ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-10 text-center space-y-2">
          <p className="text-xs text-red-500">{error}</p>
          <button onClick={() => void load()} className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs">Retry</button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500">Total QR Codes</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{analytics?.total_qr_codes ?? codes.length}</p>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500">Active QR Codes</p>
              <p className="text-2xl font-bold text-green-600 mt-1">{analytics?.active_qr_codes ?? 0}</p>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500">Total Recorded Scans</p>
              <p className="text-2xl font-bold text-orange-600 mt-1">{(analytics?.total_scans ?? 0).toLocaleString()}</p>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500">Share-on-Scan Enabled</p>
              <p className="text-2xl font-bold text-blue-600 mt-1">{codes.filter((c) => c.enable_social_share_on_scan).length}</p>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white mb-3">Top QR Codes by Scans</h2>
            {topCodes.length === 0 ? (
              <p className="text-xs text-gray-500 py-8 text-center">No QR codes created yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                      <th className="py-2 px-2">Label</th>
                      <th className="py-2 px-2">Destination</th>
                      <th className="py-2 px-2">Scans</th>
                      <th className="py-2 px-2">Updated</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topCodes.map((c) => (
                      <tr key={c.id} className="border-b border-gray-50 dark:border-gray-700/50">
                        <td className="py-2 px-2 font-medium text-gray-900 dark:text-white">{c.title || c.card?.name || c.id}</td>
                        <td className="py-2 px-2 text-xs text-gray-500 max-w-[220px] truncate">{c.destination || c.url}</td>
                        <td className="py-2 px-2 font-semibold">{c.scans ?? c.card?.scans ?? 0}</td>
                        <td className="py-2 px-2 text-gray-500">{new Date(c.updated_at).toLocaleString()}</td>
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
