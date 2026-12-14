import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import { adminService } from '../../../services/admin'
import type { ECardItem, SubcardAdminItem, VCard } from '../../../types'

type AdminCardRow = Partial<VCard> & {
  id: string
  slug?: string
  type?: string
  title?: string
  card_number?: string
  card_type?: string
  status?: string | number
}

export default function CardDistributionPage() {
  const [cards, setCards] = useState<AdminCardRow[]>([])
  const [subcards, setSubcards] = useState<SubcardAdminItem[]>([])
  const [ecards, setEcards] = useState<ECardItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const [cRes, sRes, vRes] = await Promise.all([
        adminService.getVcards({ page: 1, limit: 100 }).catch(() => ({ data: [] })),
        adminService.getSubcards().catch(() => []),
        adminService.getVouchers({ page: 1, limit: 100 }).catch(() => ({ data: [] })),
      ])
      const rawCards: AdminCardRow[] = Array.isArray(cRes?.data) ? cRes.data : []
      setCards(rawCards)
      setSubcards(Array.isArray(sRes) ? sRes : [])
      setEcards(Array.isArray(vRes?.data) ? vRes.data : [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const filtered = cards.filter((c) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return String(c.name || c.title || c.slug || c.card_number || c.id).toLowerCase().includes(q)
  })

  return (
    <div className="space-y-6">
      <Helmet><title>Card Distribution &amp; Allocation - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Card Distribution, Subcards &amp; eCards</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Live inventory of allocated cards, Family/Friend subcards, and eCards.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/admin/membership/subcards" className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-medium">Subcard Queue</Link>
          <Link to="/admin/ecards" className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs font-semibold">Manage eCards</Link>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500">Issued Cards</p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{cards.length}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500">Allocated Subcards</p>
          <p className="text-2xl font-bold text-purple-600 mt-1">{subcards.length}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500">Configured eCards</p>
          <p className="text-2xl font-bold text-orange-600 mt-1">{ecards.length}</p>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search issued cards..."
          className="w-full sm:w-80 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
        />
        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading distribution records...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No distributed cards found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                  <th className="py-2 px-2">Card #</th>
                  <th className="py-2 px-2">Title</th>
                  <th className="py-2 px-2">Type</th>
                  <th className="py-2 px-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr key={String(c.id)} className="border-b border-gray-50 dark:border-gray-700/50">
                    <td className="py-2 px-2 font-mono text-xs text-gray-500">{String(c.slug || c.card_number || c.id)}</td>
                    <td className="py-2 px-2 font-medium text-gray-900 dark:text-white">{String(c.name || c.title || 'Untitled')}</td>
                    <td className="py-2 px-2 text-gray-600 dark:text-gray-300">{String(c.type || c.card_type || 'CARD')}</td>
                    <td className="py-2 px-2 text-gray-600 dark:text-gray-300">{String(c.status || 'active')}</td>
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
