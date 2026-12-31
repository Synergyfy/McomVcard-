import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { adminService, type AdminQrAnalytics } from '../../../services/admin'
import type { DynamicQrCodeItem } from '../../../types'

export default function QRSettingsPage() {
  const [analytics, setAnalytics] = useState<AdminQrAnalytics | null>(null)
  const [qrCodes, setQrCodes] = useState<DynamicQrCodeItem[]>([])
  const [siteTitle, setSiteTitle] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      const [aRes, qRes, gRes] = await Promise.all([
        adminService.getQrAnalytics().catch(() => null),
        adminService.getQrCodes({}).catch(() => []),
        adminService.getGeneralSettings().catch(() => ({ site_title: '' })),
      ])
      setAnalytics(aRes)
      setQrCodes(Array.isArray(qRes) ? qRes : [])
      setSiteTitle((gRes as { site_title?: string })?.site_title || '')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const saveTitle = async () => {
    setSaving(true)
    try {
      await adminService.updateGeneralSettings({ site_title: siteTitle })
      toast.success('Site title saved')
    } catch {
      toast.error('Failed to update general settings')
    } finally {
      setSaving(false)
    }
  }

  const toggleRuleActive = async (qr: DynamicQrCodeItem) => {
    try {
      await adminService.updateQrCode(qr.id, { is_active: !qr.is_active })
      toast.success(`QR code ${!qr.is_active ? 'enabled' : 'paused'}`)
      await load()
    } catch {
      toast.error('Failed to update QR status')
    }
  }

  return (
    <div className="space-y-6">
      <Helmet><title>QR Settings - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Dynamic QR Engine Settings</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Configure canonical brand title and toggle active status for dynamic QR routing codes.
          </p>
        </div>
        <Link to="/admin/qr/codes" className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600">
          Manage Dynamic QR Codes
        </Link>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500">Total QR Codes</p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{analytics?.total_qr_codes ?? qrCodes.length}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500">Active Rules</p>
          <p className="text-2xl font-bold text-green-600 mt-1">{analytics?.active_qr_codes ?? qrCodes.filter((q) => q.is_active).length}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500">Total Scans</p>
          <p className="text-2xl font-bold text-orange-600 mt-1">{analytics?.total_scans ?? 0}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500">Social Share Enabled</p>
          <p className="text-2xl font-bold text-blue-600 mt-1">
            {qrCodes.filter((q) => q.enable_social_share_on_scan).length}
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 space-y-3">
        <h2 className="text-sm font-bold text-gray-900 dark:text-white">Platform Title for QR Landing Headers</h2>
        <div className="flex flex-col sm:flex-row gap-2 max-w-xl">
          <input
            value={siteTitle}
            onChange={(e) => setSiteTitle(e.target.value)}
            placeholder="MCOM VCard"
            className="flex-1 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
          />
          <button
            disabled={saving}
            onClick={() => void saveTitle()}
            className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Setting'}
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
        <h2 className="text-sm font-bold text-gray-900 dark:text-white mb-3">Quick QR Activation Controls</h2>
        {loading ? (
          <p className="text-xs text-gray-400 py-8 text-center">Loading QR codes...</p>
        ) : qrCodes.length === 0 ? (
          <p className="text-xs text-gray-500 py-8 text-center">No dynamic QR codes configured yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                  <th className="py-2 px-2 font-medium">Label</th>
                  <th className="py-2 px-2 font-medium">Destination</th>
                  <th className="py-2 px-2 font-medium">Scans</th>
                  <th className="py-2 px-2 font-medium">Social Share on Scan</th>
                  <th className="py-2 px-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {qrCodes.map((qr) => (
                  <tr key={qr.id} className="border-b border-gray-50 dark:border-gray-700/50">
                    <td className="py-2 px-2 font-medium text-gray-900 dark:text-white">{qr.title || qr.card?.name || qr.id}</td>
                    <td className="py-2 px-2 text-xs text-gray-500 max-w-[220px] truncate">{qr.destination || qr.url}</td>
                    <td className="py-2 px-2 text-gray-700 dark:text-gray-300">{qr.scans ?? qr.card?.scans ?? 0}</td>
                    <td className="py-2 px-2 text-gray-600 dark:text-gray-300">
                      {qr.enable_social_share_on_scan ? 'Enabled' : 'Disabled'}
                    </td>
                    <td className="py-2 px-2">
                      <button
                        onClick={() => void toggleRuleActive(qr)}
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                          qr.is_active
                            ? 'bg-green-50 dark:bg-green-500/10 text-green-600'
                            : 'bg-gray-100 dark:bg-gray-700 text-gray-500'
                        }`}
                      >
                        {qr.is_active ? 'Active' : 'Paused'}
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
