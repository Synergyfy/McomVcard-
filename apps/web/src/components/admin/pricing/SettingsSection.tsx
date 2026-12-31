import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { adminService } from '../../../services/admin'

export function SettingsSection() {
  const [general, setGeneral] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    adminService.getGeneralSettings()
      .then((res) => setGeneral((res as unknown as Record<string, string>) || {}))
      .catch(() => setGeneral({}))
      .finally(() => setLoading(false))
  }, [])

  const save = async () => {
    setSaving(true)
    try {
      await adminService.updateGeneralSettings({
        site_title: general.site_title || 'MCOM VCard',
        home_title: general.home_title || '',
      })
      toast.success('Membership display settings saved')
    } catch {
      toast.error('Failed to save settings')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-white">Billing &amp; Membership Defaults</h2>
          <p className="text-xs text-gray-500">Backed by PostgreSQL `/admin/settings/general` (no localStorage).</p>
        </div>
        <Link to="/admin/settings" className="text-xs text-orange-600 hover:underline">All Platform Settings →</Link>
      </div>

      {loading ? (
        <div className="py-8 text-center text-xs text-gray-400">Loading settings...</div>
      ) : (
        <div className="space-y-4 max-w-lg text-xs">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Platform Site Title</label>
            <input
              value={general.site_title || ''}
              onChange={(e) => setGeneral({ ...general, site_title: e.target.value })}
              className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Pricing Page Title</label>
            <input
              value={general.home_title || ''}
              onChange={(e) => setGeneral({ ...general, home_title: e.target.value })}
              className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            />
          </div>
          <button
            disabled={saving}
            onClick={() => void save()}
            className="px-4 py-2 rounded-lg bg-orange-500 text-white font-semibold hover:bg-orange-600 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      )}
    </div>
  )
}
