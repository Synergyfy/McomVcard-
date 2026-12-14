import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import { adminApi } from '../../../services/adminAuth'

interface CampaignItem {
  id: number
  title: string
  status?: string
  budget?: number
  start_date?: string
  end_date?: string
  created_at?: string
}

export default function CampaignListPage() {
  const [campaigns, setCampaigns] = useState<CampaignItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const res = await adminApi.get('/admin/campaigns')
      const list = Array.isArray(res.data) ? res.data : (res.data?.data || [])
      setCampaigns(list)
    } catch {
      setCampaigns([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const toggleStatus = async (c: CampaignItem) => {
    const nextStatus = c.status === 'active' ? 'paused' : 'active'
    try {
      await adminApi.patch(`/admin/campaigns/${c.id}`, { status: nextStatus })
      toast.success(`Campaign set to ${nextStatus}`)
      await load()
    } catch {
      toast.error('Failed to update campaign')
    }
  }

  const remove = async (id: number) => {
    try {
      await adminApi.delete(`/admin/campaigns/${id}`)
      toast.success('Campaign deleted')
      await load()
    } catch {
      toast.error('Failed to delete campaign')
    }
  }

  const filtered = campaigns.filter((c) => c.title.toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="space-y-6">
      <Helmet><title>Campaigns - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Marketing &amp; QR Campaigns</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Live business campaigns from `/admin/campaigns`.</p>
        </div>
        <button onClick={() => void load()} className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-medium">Refresh</button>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search campaigns..."
          className="w-full sm:w-80 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
        />

        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading campaigns...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No campaigns created yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                  <th className="py-2 px-2">Title</th>
                  <th className="py-2 px-2">Budget</th>
                  <th className="py-2 px-2">Status</th>
                  <th className="py-2 px-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr key={c.id} className="border-b border-gray-50 dark:border-gray-700/50">
                    <td className="py-2 px-2 font-medium text-gray-900 dark:text-white">{c.title}</td>
                    <td className="py-2 px-2">{c.budget != null ? `£${c.budget}` : '—'}</td>
                    <td className="py-2 px-2">{c.status || 'active'}</td>
                    <td className="py-2 px-2 flex gap-1.5">
                      <button onClick={() => void toggleStatus(c)} className="px-2 py-0.5 rounded bg-orange-50 text-orange-600 text-xs">
                        {c.status === 'active' ? 'Pause' : 'Activate'}
                      </button>
                      <button onClick={() => void remove(c.id)} className="px-2 py-0.5 rounded bg-red-50 text-red-600 text-xs">Delete</button>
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
