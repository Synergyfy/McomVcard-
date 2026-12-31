import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import { adminApi } from '../../../services/adminAuth'
import { adminService } from '../../../services/admin'
import type { ComingSoonModuleConfig } from '../../../types'

interface WalletRow {
  id: number
  user_id: number
  balance: number
  currency?: string
  user?: { name?: string; email?: string }
}

export default function WalletPage() {
  const [wallets, setWallets] = useState<WalletRow[]>([])
  const [comingSoon, setComingSoon] = useState<ComingSoonModuleConfig[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      adminApi.get('/admin/finance/wallets').then((r) => r.data).catch(() => ({ data: [] })),
      adminService.getComingSoonModules().catch(() => []),
    ]).then(([wRes, csRes]) => {
      const list = Array.isArray(wRes?.data) ? wRes.data : Array.isArray(wRes) ? wRes : []
      setWallets(list)
      setComingSoon(Array.isArray(csRes) ? csRes : [])
    }).finally(() => setLoading(false))
  }, [])

  const cashbackMod = comingSoon.find((m) => m.key === 'mcommall_cashback')

  return (
    <div className="space-y-6">
      <Helmet><title>Wallet &amp; Cashback Oversight - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Wallet &amp; Cashback Accounts</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Live balances from `/admin/finance/wallets`.</p>
        </div>
        <Link to="/admin/integrations/coming-soon" className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-medium">
          Cashback Coming Soon Toggle
        </Link>
      </div>

      {cashbackMod && cashbackMod.is_visible && (
        <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-xl p-4 text-xs text-amber-800 dark:text-amber-300">
          <span className="font-bold">{cashbackMod.title}:</span> {cashbackMod.custom_message}
        </div>
      )}

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading wallets...</div>
        ) : wallets.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No wallet balances recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                  <th className="py-2 px-2">Account Owner</th>
                  <th className="py-2 px-2">Email</th>
                  <th className="py-2 px-2">Balance</th>
                </tr>
              </thead>
              <tbody>
                {wallets.map((w) => (
                  <tr key={w.id} className="border-b border-gray-50 dark:border-gray-700/50">
                    <td className="py-2 px-2 font-medium text-gray-900 dark:text-white">{w.user?.name || `User #${w.user_id}`}</td>
                    <td className="py-2 px-2 text-gray-500">{w.user?.email || '—'}</td>
                    <td className="py-2 px-2 font-bold text-green-600">{w.currency || 'GBP'} {Number(w.balance).toFixed(2)}</td>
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
