import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import { adminService } from '../../../services/admin'
import { plansService } from '../../../services/plans'

export default function MembershipsHubPage() {
  const [counts, setCounts] = useState({ plans: 0, tiers: 0, rules: 0, subcards: 0, memberships: 0 })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      plansService.list('business').catch(() => []),
      adminService.getMembershipTiers().catch(() => []),
      adminService.getProgressionRules().catch(() => []),
      adminService.getSubcardUnlockRequests('requested').catch(() => []),
      adminService.getMemberships({ page: 1, limit: 100 }).catch(() => ({ data: [] })),
    ]).then(([p, t, r, s, m]) => {
      setCounts({
        plans: Array.isArray(p) ? p.length : 0,
        tiers: Array.isArray(t) ? t.length : 0,
        rules: Array.isArray(r) ? r.length : 0,
        subcards: Array.isArray(s) ? s.length : 0,
        memberships: Array.isArray(m?.data) ? m.data.length : 0,
      })
    }).finally(() => setLoading(false))
  }, [])

  return (
    <div className="space-y-6">
      <Helmet><title>Memberships Hub - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5">
        <h1 className="text-base font-bold text-gray-900 dark:text-white">Memberships &amp; Entitlements Hub</h1>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
          Single source of truth for Business Plans, Consumer VCard Levels, Progression Rules, and Subcard Unlock Requests.
        </p>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-12 text-center text-xs text-gray-400">Loading hub metrics...</div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
            <p className="text-xs text-gray-500">Business Plans</p>
            <p className="text-2xl font-bold text-orange-600 mt-1">{counts.plans}</p>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
            <p className="text-xs text-gray-500">Consumer Levels</p>
            <p className="text-2xl font-bold text-purple-600 mt-1">{counts.tiers}</p>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
            <p className="text-xs text-gray-500">Progression Rules</p>
            <p className="text-2xl font-bold text-blue-600 mt-1">{counts.rules}</p>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
            <p className="text-xs text-gray-500">Unlock Requests</p>
            <p className="text-2xl font-bold text-amber-600 mt-1">{counts.subcards}</p>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
            <p className="text-xs text-gray-500">Active Memberships</p>
            <p className="text-2xl font-bold text-green-600 mt-1">{counts.memberships}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link to="/admin/membership/pricing" className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 hover:border-orange-300">
          <h3 className="text-sm font-bold text-gray-900 dark:text-white">Business Plans &amp; Pricing</h3>
          <p className="text-xs text-gray-500 mt-1">Manage plans, billing cycles, capabilities, and coupons.</p>
        </Link>
        <Link to="/admin/membership/consumer-memberships" className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 hover:border-purple-300">
          <h3 className="text-sm font-bold text-gray-900 dark:text-white">Consumer Levels &amp; Rules</h3>
          <p className="text-xs text-gray-500 mt-1">Configure tier progression, F&amp;F limits, and eCard eligibility.</p>
        </Link>
        <Link to="/admin/membership/subcards" className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 hover:border-amber-300">
          <h3 className="text-sm font-bold text-gray-900 dark:text-white">Subcard Unlock Queue</h3>
          <p className="text-xs text-gray-500 mt-1">Approve Family/Friend unlocks and slot reassignments.</p>
        </Link>
        <Link to="/admin/ecards" className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 hover:border-green-300">
          <h3 className="text-sm font-bold text-gray-900 dark:text-white">eCards &amp; Vouchers</h3>
          <p className="text-xs text-gray-500 mt-1">Issue and configure eCard restrictions and balances.</p>
        </Link>
      </div>
    </div>
  )
}
