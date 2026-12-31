import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import { adminService } from '../../../services/admin'
import type { VCard } from '../../../types'

type AdminCardRow = Partial<VCard> & {
  id: string
  slug?: string
  type?: string
  title?: string
  card_number?: string
  card_type?: string
  status?: string | number
}

export default function NFCCardListPage() {
  const [cards, setCards] = useState<AdminCardRow[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  useEffect(() => {
    adminService.getVcards({ page: 1, limit: 100 }).then((res) => {
      const list: AdminCardRow[] = Array.isArray(res?.data) ? res.data : []
      setCards(list)
    }).catch(() => setCards([])).finally(() => setLoading(false))
  }, [])

  const filtered = cards.filter((c) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return String(c.name || c.title || c.slug || c.card_number || c.id).toLowerCase().includes(q)
  })

  return (
    <div className="space-y-6">
      <Helmet><title>NFC Cards - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">NFC &amp; Tap-to-Share Cards</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Physical/NFC-capable card records from `/admin/cards`.</p>
        </div>
        <Link to="/admin/cards" className="px-3.5 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold">All Cards</Link>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search card # or title..."
          className="w-full sm:w-80 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
        />

        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading NFC card records...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No NFC card records provisioned yet.</div>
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
                    <td className="py-2 px-2 font-medium text-gray-900 dark:text-white">{String(c.name || c.title || 'Card')}</td>
                    <td className="py-2 px-2 text-gray-500">{String(c.type || c.card_type || 'CARD')}</td>
                    <td className="py-2 px-2">{String(c.status || 'active')}</td>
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
