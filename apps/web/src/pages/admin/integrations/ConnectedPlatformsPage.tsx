import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import { adminService, type ConnectedIntegrationItem } from '../../../services/admin'

export default function ConnectedPlatformsPage() {
  const [items, setItems] = useState<ConnectedIntegrationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await adminService.getConnectedIntegrations()
      setItems(Array.isArray(res?.integrations) ? res.integrations : [])
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to load connected platforms'
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  return (
    <div className="space-y-6">
      <Helmet><title>Connected Platforms - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Connected Ecosystem Platforms</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Live integration telemetry for MCOM ecosystem modules, webhooks, and external connectors.
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/admin/integrations/coming-soon" className="px-3.5 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600">
            Manage Coming Soon
          </Link>
          <Link to="/admin/integration-activity" className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-medium text-gray-700 dark:text-gray-200">
            View Activity Log
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-12 text-center text-xs text-gray-400">
          Loading connected platforms...
        </div>
      ) : error ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-10 text-center space-y-2">
          <p className="text-xs text-red-500">{error}</p>
          <button onClick={() => void load()} className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs">Retry</button>
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-12 text-center text-xs text-gray-500">
          No platform connectors reported yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => (
            <div key={item.key} className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white">{item.name}</h3>
                  <p className="text-xs font-mono text-gray-400">{item.key}</p>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                  item.status === 'connected'
                    ? 'bg-green-50 dark:bg-green-500/10 text-green-600'
                    : item.status === 'coming_soon'
                      ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-600'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-500'
                }`}>
                  {item.status.replace(/_/g, ' ')}
                </span>
              </div>
              <div className="pt-2 border-t border-gray-100 dark:border-gray-700 flex items-center justify-between text-xs text-gray-400">
                <span>Linked users: {item.linked_users ?? 0}</span>
                <span>Events: {item.events_processed ?? 0}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
