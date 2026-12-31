import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import { adminService } from '../../../services/admin'
import type { Enquiry } from '../../../types'

export default function SupportCenterPage() {
  const [enquiries, setEnquiries] = useState<Enquiry[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const res = await adminService.getEnquiries()
      setEnquiries(Array.isArray(res) ? res : [])
    } catch {
      setEnquiries([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const markRead = async (id: string) => {
    try {
      await adminService.markEnquiryRead(id)
      toast.success('Enquiry marked as read')
      await load()
    } catch {
      toast.error('Failed to update enquiry')
    }
  }

  const remove = async (id: string) => {
    try {
      await adminService.deleteEnquiry(id)
      toast.success('Enquiry deleted')
      await load()
    } catch {
      toast.error('Failed to delete enquiry')
    }
  }

  const filtered = enquiries.filter((e) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return `${e.name} ${e.email} ${e.subject || ''} ${e.message}`.toLowerCase().includes(q)
  })

  return (
    <div className="space-y-6">
      <Helmet><title>Support Center &amp; Enquiries - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex items-center justify-between">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Support Center &amp; Contact Enquiries</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Live user support messages from `/admin/enquiries`.</p>
        </div>
        <button onClick={() => void load()} className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-medium">Refresh</button>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search enquiries..."
          className="w-full sm:w-80 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
        />

        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading enquiries...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No support enquiries found.</div>
        ) : (
          <div className="space-y-2">
            {filtered.map((item) => (
              <div key={item.id} className="p-4 rounded-xl border border-gray-100 dark:border-gray-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-gray-900 dark:text-white">{item.subject || 'Support Enquiry'}</span>
                    {!item.read_at && <span className="px-2 py-0.5 rounded-full bg-orange-50 text-orange-600 text-xs font-semibold">Unread</span>}
                  </div>
                  <p className="text-xs text-gray-500">{item.name} ({item.email}) · {new Date(item.created_at).toLocaleString()}</p>
                  <p className="text-xs text-gray-700 dark:text-gray-300">{item.message}</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  {!item.read_at && (
                    <button onClick={() => void markRead(item.id)} className="px-2.5 py-1 rounded bg-green-50 text-green-600 text-xs font-medium">Mark Read</button>
                  )}
                  <button onClick={() => void remove(item.id)} className="px-2.5 py-1 rounded bg-red-50 text-red-600 text-xs font-medium">Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
