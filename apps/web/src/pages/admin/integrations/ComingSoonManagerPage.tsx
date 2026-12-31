import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import { adminService } from '../../../services/admin'
import type { ComingSoonModuleConfig } from '../../../types'

const AUDIENCE_OPTIONS = ['consumer', 'business', 'public']

export default function ComingSoonManagerPage() {
  const [modules, setModules] = useState<ComingSoonModuleConfig[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [savingKey, setSavingKey] = useState<string | null>(null)

  const loadModules = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await adminService.getComingSoonModules()
      setModules(Array.isArray(res) ? res : [])
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to load Coming Soon modules'
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadModules()
  }, [])

  const updateLocal = (key: string, patch: Partial<ComingSoonModuleConfig>) => {
    setModules((prev) => prev.map((m) => (m.key === key ? { ...m, ...patch } : m)))
  }

  const toggleAudience = (mod: ComingSoonModuleConfig, audience: string) => {
    const current = mod.target_audiences || []
    const next = current.includes(audience)
      ? current.filter((a) => a !== audience)
      : [...current, audience]
    updateLocal(mod.key, { target_audiences: next })
  }

  const saveModule = async (mod: ComingSoonModuleConfig) => {
    setSavingKey(mod.key)
    try {
      const updated = await adminService.updateComingSoonModule(mod.key, {
        title: mod.title,
        badge_text: mod.badge_text,
        custom_message: mod.custom_message,
        cta_label: mod.cta_label,
        is_visible: mod.is_visible,
        target_audiences: mod.target_audiences,
        sort_order: mod.sort_order,
      })
      setModules((prev) => prev.map((m) => (m.key === mod.key ? updated : m)))
      toast.success(`${mod.title} updated`)
    } catch {
      toast.error(`Failed to update ${mod.key}`)
    } finally {
      setSavingKey(null)
    }
  }

  return (
    <div className="space-y-6">
      <Helmet><title>Coming Soon Modules - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Coming Soon Toggle &amp; Messaging Manager</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Control visibility, badges, and custom messages for MCOM Rewards, MCOMMall Cashback, MCOM Spin, Fund Or Donate, and Audit 247GBS across dashboards.
          </p>
        </div>
        <button onClick={() => void loadModules()} className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-medium text-gray-700 dark:text-gray-200">
          Reload
        </button>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-12 text-center text-xs text-gray-400">
          Loading module configurations...
        </div>
      ) : error ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-10 text-center space-y-2">
          <p className="text-xs text-red-500">{error}</p>
          <button onClick={() => void loadModules()} className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs">Retry</button>
        </div>
      ) : modules.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-12 text-center text-xs text-gray-500">
          No Coming Soon module records found.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {modules.map((mod) => (
            <div key={mod.key} className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-mono px-2 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-500">{mod.key}</span>
                  <h2 className="text-sm font-bold text-gray-900 dark:text-white mt-1.5">{mod.title}</h2>
                </div>
                <label className="flex items-center gap-2 text-xs font-medium text-gray-700 dark:text-gray-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mod.is_visible}
                    onChange={(e) => updateLocal(mod.key, { is_visible: e.target.checked })}
                  />
                  {mod.is_visible ? 'Visible' : 'Hidden'}
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Display Title</label>
                  <input
                    value={mod.title}
                    onChange={(e) => updateLocal(mod.key, { title: e.target.value })}
                    className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Badge Text</label>
                  <input
                    value={mod.badge_text}
                    onChange={(e) => updateLocal(mod.key, { badge_text: e.target.value })}
                    className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">CTA Label</label>
                  <input
                    value={mod.cta_label || ''}
                    onChange={(e) => updateLocal(mod.key, { cta_label: e.target.value })}
                    placeholder="e.g. Notify Me"
                    className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Sort Order</label>
                  <input
                    type="number"
                    value={mod.sort_order}
                    onChange={(e) => updateLocal(mod.key, { sort_order: Number(e.target.value) || 0 })}
                    className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-gray-500 mb-1">Custom Coming Soon Message</label>
                <textarea
                  rows={2}
                  value={mod.custom_message}
                  onChange={(e) => updateLocal(mod.key, { custom_message: e.target.value })}
                  className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-3 text-xs">
                  <span className="text-xs text-gray-500">Audiences:</span>
                  {AUDIENCE_OPTIONS.map((aud) => (
                    <label key={aud} className="flex items-center gap-1 capitalize text-gray-700 dark:text-gray-300">
                      <input
                        type="checkbox"
                        checked={(mod.target_audiences || []).includes(aud)}
                        onChange={() => toggleAudience(mod, aud)}
                      />
                      {aud}
                    </label>
                  ))}
                </div>
                <button
                  disabled={savingKey === mod.key}
                  onClick={() => void saveModule(mod)}
                  className="px-4 py-1.5 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600 disabled:opacity-50"
                >
                  {savingKey === mod.key ? 'Saving...' : 'Save Module'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
