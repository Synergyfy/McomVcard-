import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import { adminService } from '../../../services/admin'

export default function CardManagementDashboardPage() {
  const [stats, setStats] = useState<{ totalCards: number; totalTemplates: number; activeCards: number; totalScans: number }>({
    totalCards: 0,
    totalTemplates: 0,
    activeCards: 0,
    totalScans: 0,
  })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      adminService.getVcards({ page: 1, limit: 100 }).catch(() => ({ data: [] })),
      adminService.getTemplates({ page: 1, limit: 100 }).catch(() => ({ data: [] })),
      adminService.getQrAnalytics().catch(() => null),
    ]).then(([cRes, tRes, qRes]) => {
      const cards = Array.isArray(cRes?.data) ? cRes.data : Array.isArray(cRes) ? cRes : []
      const templates = Array.isArray(tRes?.data) ? tRes.data : Array.isArray(tRes) ? tRes : []
      setStats({
        totalCards: cards.length,
        totalTemplates: templates.length,
        activeCards: cards.filter((c: Record<string, unknown>) => String(c.status || '').toLowerCase() === 'active').length,
        totalScans: Number(qRes?.total_scans ?? 0),
      })
    }).finally(() => setLoading(false))
  }, [])

  return (
    <div className="space-y-6">
      <Helmet><title>Card Management Dashboard - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5">
        <h1 className="text-base font-bold text-gray-900 dark:text-white">Card &amp; Template Management</h1>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Live metrics for card templates, issued cards, and QR engagement.</p>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-12 text-center text-xs text-gray-400">Loading card metrics...</div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
            <p className="text-xs text-gray-500">Issued Cards</p>
            <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{stats.totalCards}</p>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
            <p className="text-xs text-gray-500">Active Cards</p>
            <p className="text-2xl font-bold text-green-600 mt-1">{stats.activeCards}</p>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
            <p className="text-xs text-gray-500">Saved Templates</p>
            <p className="text-2xl font-bold text-orange-600 mt-1">{stats.totalTemplates}</p>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
            <p className="text-xs text-gray-500">Dynamic QR Scans</p>
            <p className="text-2xl font-bold text-blue-600 mt-1">{stats.totalScans}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link to="/admin/card-management/business-card-templates" className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 hover:border-orange-300">
          <h3 className="text-sm font-bold text-gray-900 dark:text-white">Business Card Templates</h3>
          <p className="text-xs text-gray-500 mt-1">Manage printable and digital business card designs.</p>
        </Link>
        <Link to="/admin/card-management/consumer-card-templates" className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 hover:border-orange-300">
          <h3 className="text-sm font-bold text-gray-900 dark:text-white">Consumer Card Templates</h3>
          <p className="text-xs text-gray-500 mt-1">Configure consumer tier cards and Family/Friend templates.</p>
        </Link>
        <Link to="/admin/card-management/card-template-builder" className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 hover:border-orange-300">
          <h3 className="text-sm font-bold text-gray-900 dark:text-white">Card Template Builder</h3>
          <p className="text-xs text-gray-500 mt-1">Create custom physical &amp; digital card layouts.</p>
        </Link>
      </div>
    </div>
  )
}
