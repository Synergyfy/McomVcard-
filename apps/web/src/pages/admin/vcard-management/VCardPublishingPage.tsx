import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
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

export default function VCardPublishingPage() {
  const [vcards, setVcards] = useState<AdminCardRow[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const res = await adminService.getVcards({ page: 1, limit: 100 })
      const list: AdminCardRow[] = Array.isArray(res?.data) ? res.data : []
      setVcards(list)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const updateStatus = async (id: string, status: string) => {
    try {
      await adminService.updateCardStatus(id, status)
      toast.success(`VCard status set to ${status}`)
      await load()
    } catch {
      toast.error('Failed to update publish status')
    }
  }

  const filtered = vcards.filter((v) => !statusFilter || String(v.status || '').toLowerCase() === statusFilter.toLowerCase())

  return (
    <div className="space-y-6">
      <Helmet><title>VCard Publishing - VCard Management - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">VCard Publishing &amp; Moderation</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Publish, suspend, or archive live VCards stored in PostgreSQL.</p>
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white">
          <option value="">All Statuses</option>
          <option value="active">Active / Published</option>
          <option value="draft">Draft</option>
          <option value="suspended">Suspended</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading VCards...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No VCards match the selected status.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                  <th className="py-2 px-2">Title</th>
                  <th className="py-2 px-2">Card #</th>
                  <th className="py-2 px-2">Type</th>
                  <th className="py-2 px-2">Status</th>
                  <th className="py-2 px-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((v) => {
                  const id = String(v.id)
                  const st = String(v.status || 'active').toLowerCase()
                  return (
                    <tr key={id} className="border-b border-gray-50 dark:border-gray-700/50">
                      <td className="py-2 px-2 font-medium text-gray-900 dark:text-white">{String(v.name || v.title || `VCard #${id}`)}</td>
                      <td className="py-2 px-2 font-mono text-xs text-gray-500">{String(v.slug || v.card_number || id)}</td>
                      <td className="py-2 px-2 text-gray-500">{String(v.type || v.card_type || 'VCARD')}</td>
                      <td className="py-2 px-2">{st}</td>
                      <td className="py-2 px-2 flex gap-1.5">
                        {st !== 'active' && <button onClick={() => void updateStatus(id, 'active')} className="px-2 py-0.5 rounded bg-green-50 text-green-600 text-xs">Publish</button>}
                        {st !== 'suspended' && <button onClick={() => void updateStatus(id, 'suspended')} className="px-2 py-0.5 rounded bg-red-50 text-red-600 text-xs">Suspend</button>}
                        {st !== 'archived' && <button onClick={() => void updateStatus(id, 'archived')} className="px-2 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 text-xs">Archive</button>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
