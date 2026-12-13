import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import api from '../../../services/api'
import { adminService } from '../../../services/admin'

interface HealthPayload {
  status?: string
  info?: Record<string, { status?: string }>
}

export default function SystemStatusPage() {
  const [health, setHealth] = useState<HealthPayload | null>(null)
  const [sysInfo, setSysInfo] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [hRes, sRes] = await Promise.all([
        api.get('/health').then((r) => r.data as HealthPayload).catch(() => null),
        adminService.getSystemInfo().catch(() => ({})),
      ])
      setHealth(hRes)
      setSysInfo(
        sRes && typeof sRes === 'object'
          ? Object.fromEntries(Object.entries(sRes).map(([k, v]) => [k, String(v ?? '')]))
          : {},
      )
    } catch {
      setError('Failed to query system status')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const handleClearCache = async () => {
    try {
      await adminService.clearCache()
      toast.success('Application cache cleared')
    } catch {
      toast.error('Failed to clear cache')
    }
  }

  const dbStatus = health?.info?.database?.status || 'unknown'
  const apiHealthy = health?.status === 'ok'

  return (
    <div className="space-y-6">
      <Helmet><title>System Status - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">System Health &amp; Runtime Status</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Live database connectivity, API health check, and runtime diagnostics.
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => void handleClearCache()} className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-medium text-gray-700 dark:text-gray-200">
            Clear Cache
          </button>
          <button onClick={() => void load()} className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600">
            Run Health Check
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-12 text-center text-xs text-gray-400">
          Checking API and database health...
        </div>
      ) : error ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-10 text-center space-y-2">
          <p className="text-xs text-red-500">{error}</p>
          <button onClick={() => void load()} className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs">Retry</button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5">
              <p className="text-xs text-gray-500">API Gateway</p>
              <p className={`text-lg font-bold mt-1 ${apiHealthy ? 'text-green-600' : 'text-red-600'}`}>
                {apiHealthy ? 'Operational (ok)' : 'Degraded'}
              </p>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5">
              <p className="text-xs text-gray-500">PostgreSQL Database</p>
              <p className={`text-lg font-bold mt-1 ${dbStatus === 'up' ? 'text-green-600' : 'text-amber-600'}`}>
                {dbStatus.toUpperCase()}
              </p>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5">
              <p className="text-xs text-gray-500">Environment</p>
              <p className="text-lg font-bold text-gray-900 dark:text-white mt-1">
                {sysInfo.node_env || sysInfo.environment || 'production'}
              </p>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white mb-3">Server Environment Metrics</h2>
            {Object.keys(sysInfo).length === 0 ? (
              <p className="text-xs text-gray-500">No additional runtime details returned.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {Object.entries(sysInfo).map(([k, v]) => (
                  <div key={k} className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/40">
                    <p className="text-xs uppercase tracking-wide text-gray-400">{k.replace(/_/g, ' ')}</p>
                    <p className="text-xs font-semibold text-gray-900 dark:text-white mt-0.5 break-all">{String(v)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
