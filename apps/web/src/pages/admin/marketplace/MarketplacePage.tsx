import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import { adminService, type ConnectedIntegrationItem } from '../../../services/admin'
import type { ComingSoonModuleConfig } from '../../../types'

export default function MarketplacePage() {
  const [connected, setConnected] = useState<ConnectedIntegrationItem[]>([])
  const [comingSoon, setComingSoon] = useState<ComingSoonModuleConfig[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      adminService.getConnectedIntegrations().catch(() => ({ integrations: [] })),
      adminService.getComingSoonModules().catch(() => []),
    ]).then(([cRes, csRes]) => {
      setConnected(Array.isArray(cRes?.integrations) ? cRes.integrations : [])
      setComingSoon(Array.isArray(csRes) ? csRes : [])
    }).finally(() => setLoading(false))
  }, [])

  return (
    <div className="space-y-6">
      <Helmet><title>Integrations Overview - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Ecosystem Integrations Overview</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Live platform connectors and configurable Coming Soon modules.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/admin/integrations/connected" className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-medium">Connected Platforms</Link>
          <Link to="/admin/integrations/coming-soon" className="px-3.5 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold">Manage Coming Soon</Link>
        </div>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-12 text-center text-xs text-gray-400">Loading integrations...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 space-y-3">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Connected Platforms ({connected.length})</h2>
            {connected.length === 0 ? (
              <p className="text-xs text-gray-500">No connected platforms found.</p>
            ) : (
              <div className="space-y-2">
                {connected.map((item) => (
                  <div key={item.key} className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/40 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-gray-900 dark:text-white">{item.name}</p>
                      <p className="text-xs font-mono text-gray-400">{item.key}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-green-50 text-green-600">{item.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 space-y-3">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Coming Soon Ecosystem Modules ({comingSoon.length})</h2>
            {comingSoon.length === 0 ? (
              <p className="text-xs text-gray-500">No Coming Soon modules configured.</p>
            ) : (
              <div className="space-y-2">
                {comingSoon.map((m) => (
                  <div key={m.key} className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/40 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-gray-900 dark:text-white">{m.title}</p>
                      <p className="text-xs text-gray-500">{m.custom_message}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${m.is_visible ? 'bg-amber-50 text-amber-600' : 'bg-gray-200 text-gray-500'}`}>
                      {m.badge_text}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
