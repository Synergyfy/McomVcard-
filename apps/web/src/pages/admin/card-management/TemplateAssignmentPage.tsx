import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import { adminService } from '../../../services/admin'
import { plansService, type Plan } from '../../../services/plans'
import type { Business } from '../../../services/businessApi'
import type { Template } from '../../../types'

export default function TemplateAssignmentPage() {
  const [plans, setPlans] = useState<Plan[]>([])
  const [businesses, setBusinesses] = useState<Business[]>([])
  const [templates, setTemplates] = useState<Template[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  useEffect(() => {
    Promise.all([
      plansService.list('business').catch(() => []),
      adminService.getBusinesses({ page: 1, limit: 100 }).catch(() => ({ data: [] })),
      adminService.getTemplates({ page: 1, limit: 100 }).catch(() => ({ data: [] })),
    ]).then(([pRes, bRes, tRes]) => {
      setPlans(Array.isArray(pRes) ? pRes : [])
      setBusinesses(Array.isArray(bRes?.data) ? bRes.data : [])
      setTemplates(Array.isArray(tRes?.data) ? tRes.data : Array.isArray(tRes) ? tRes : [])
    }).finally(() => setLoading(false))
  }, [])

  const filteredBiz = businesses.filter((b) => b.name.toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="space-y-6">
      <Helmet><title>Template Assignment - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Template Assignment Matrix</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Live plans, templates, and business tenants from PostgreSQL.</p>
        </div>
        <Link to="/admin/templates" className="px-3.5 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold">Manage Templates</Link>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-12 text-center text-xs text-gray-400">Loading assignment data...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-3">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Active Business Plans ({plans.length})</h2>
            {plans.length === 0 ? (
              <p className="text-xs text-gray-500">No business plans defined.</p>
            ) : (
              <div className="space-y-2">
                {plans.map((p) => (
                  <div key={p.id} className="p-2.5 rounded-lg bg-gray-50 dark:bg-gray-700/40 flex justify-between text-xs">
                    <span className="font-medium text-gray-900 dark:text-white">{p.name}</span>
                    <span className="text-gray-500">{templates.length} available templates</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-gray-900 dark:text-white">Businesses ({businesses.length})</h2>
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className="border border-gray-200 dark:border-gray-600 rounded px-2.5 py-1 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
            </div>
            {filteredBiz.length === 0 ? (
              <p className="text-xs text-gray-500">No businesses registered yet.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {filteredBiz.map((b) => (
                  <Link key={b.id} to={`/admin/businesses/${b.id}`} className="p-2.5 rounded-lg bg-gray-50 dark:bg-gray-700/40 hover:bg-gray-100 dark:hover:bg-gray-700 text-xs flex justify-between">
                    <span className="font-medium text-gray-900 dark:text-white">{b.name}</span>
                    <span className="text-orange-600">Inspect →</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
