import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { adminService } from '../../../services/admin'
import { plansService, type Plan } from '../../../services/plans'
import type { Business } from '../../../services/businessApi'

export default function BusinessMembershipsPage() {
  const [businesses, setBusinesses] = useState<Business[]>([])
  const [plans, setPlans] = useState<Plan[]>([])
  const [memberships, setMemberships] = useState<Record<string, unknown>[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const [bRes, pRes, mRes] = await Promise.all([
        adminService.getBusinesses({ page: 1, limit: 100 }).catch(() => ({ data: [] })),
        plansService.list('business').catch(() => []),
        adminService.getMemberships({ page: 1, limit: 100 }).catch(() => ({ data: [] })),
      ])
      setBusinesses(Array.isArray(bRes?.data) ? bRes.data : [])
      setPlans(Array.isArray(pRes) ? pRes : [])
      setMemberships(Array.isArray(mRes?.data) ? mRes.data : [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const toggleStatus = async (id: string, status: 'active' | 'cancelled' | 'expired') => {
    try {
      await adminService.updateMembershipStatus(id, status)
      toast.success(`Membership updated to ${status}`)
      await load()
    } catch {
      toast.error('Failed to update membership')
    }
  }

  const filtered = businesses.filter((b) => b.name.toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="space-y-6">
      <Helmet><title>Business Memberships - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Business Memberships &amp; Plan Subscriptions</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Live business accounts, configured plans ({plans.length}), and active memberships ({memberships.length}).</p>
        </div>
        <Link to="/admin/membership/pricing" className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600">
          Edit Business Plans &amp; Pricing
        </Link>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search businesses..."
          className="w-full sm:w-80 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
        />

        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading business memberships...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No business accounts found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                  <th className="py-2 px-2">Business</th>
                  <th className="py-2 px-2">Sector</th>
                  <th className="py-2 px-2">Status</th>
                  <th className="py-2 px-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((b) => (
                  <tr key={b.id} className="border-b border-gray-50 dark:border-gray-700/50">
                    <td className="py-2.5 px-2 font-medium text-gray-900 dark:text-white">{b.name}</td>
                    <td className="py-2.5 px-2 text-gray-500">{b.sector || b.category?.name || 'General'}</td>
                    <td className="py-2.5 px-2">{b.status}</td>
                    <td className="py-2.5 px-2">
                      <Link to={`/admin/businesses/${b.id}`} className="text-orange-600 hover:underline font-medium">View Profile →</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {memberships.length > 0 && (
          <div className="pt-4 border-t border-gray-100 dark:border-gray-700 space-y-2">
            <h2 className="text-xs font-bold text-gray-900 dark:text-white">Active Membership Records</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                    <th className="py-2 px-2">ID</th>
                    <th className="py-2 px-2">Status</th>
                    <th className="py-2 px-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {memberships.map((m) => {
                    const id = String(m.id)
                    const st = String(m.status || 'active')
                    return (
                      <tr key={id} className="border-b border-gray-50 dark:border-gray-700/50">
                        <td className="py-2 px-2 font-mono">#{id}</td>
                        <td className="py-2 px-2">{st}</td>
                        <td className="py-2 px-2 flex gap-2">
                          <button onClick={() => void toggleStatus(id, st === 'active' ? 'cancelled' : 'active')} className="px-2 py-0.5 rounded bg-orange-50 text-orange-600 text-xs">
                            {st === 'active' ? 'Cancel' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
