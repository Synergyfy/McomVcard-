import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import { adminService } from '../../../services/admin'

export default function PrintOrderListPage() {
  const [cards, setCards] = useState<Record<string, unknown>[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    adminService.getVcards({ page: 1, limit: 100 }).then((res) => {
      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : []
      setCards(list.filter((c: Record<string, unknown>) => String(c.card_type || '').toUpperCase().includes('CARD')))
    }).catch(() => setCards([])).finally(() => setLoading(false))
  }, [])

  return (
    <div className="space-y-6">
      <Helmet><title>Print Orders &amp; Physical Card Queue - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Physical Card Print Queue</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Print-ready card records backed by `/admin/cards` (exact CR80 print templates managed in Card Management).</p>
        </div>
        <Link to="/admin/card-management/business-card-templates" className="px-3.5 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold">
          Print Templates
        </Link>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading printable card records...</div>
        ) : cards.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No print jobs queued yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                  <th className="py-2 px-2">Card #</th>
                  <th className="py-2 px-2">Label</th>
                  <th className="py-2 px-2">Status</th>
                  <th className="py-2 px-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {cards.map((c) => (
                  <tr key={String(c.id)} className="border-b border-gray-50 dark:border-gray-700/50">
                    <td className="py-2 px-2 font-mono text-xs text-gray-500">{String(c.card_number || c.id)}</td>
                    <td className="py-2 px-2 font-medium text-gray-900 dark:text-white">{String(c.title || 'Card')}</td>
                    <td className="py-2 px-2">{String(c.status || 'active')}</td>
                    <td className="py-2 px-2">
                      <Link to={`/admin/cards/${String(c.id)}`} className="text-orange-600 hover:underline">Open Print Preview →</Link>
                    </td>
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
