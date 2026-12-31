import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { adminService } from '../../../services/admin'
import type { Template } from '../../../types'

export default function ArchivePage() {
  const [templates, setTemplates] = useState<Template[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const res = await adminService.getTemplates({ page: 1, limit: 100 })
      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : []
      setTemplates(list.filter((t: Template) => String(t.status || '').toLowerCase() === 'archived' || String(t.status || '').toLowerCase() === 'inactive'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const restore = async (t: Template) => {
    try {
      await adminService.updateTemplate(t.id, { status: 'active' })
      toast.success(`${t.name} restored`)
      await load()
    } catch {
      toast.error('Failed to restore template')
    }
  }

  const remove = async (t: Template) => {
    try {
      await adminService.deleteTemplate(t.id)
      toast.success(`${t.name} deleted`)
      await load()
    } catch {
      toast.error('Failed to delete template')
    }
  }

  const filtered = templates.filter((t) => t.name.toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="space-y-6">
      <Helmet><title>Archive - Card Management - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5">
        <Link to="/admin/card-management" className="text-xs text-orange-600 hover:underline">← Card Management</Link>
        <h1 className="text-base font-bold text-gray-900 dark:text-white mt-1">Archived Templates</h1>
        <p className="text-xs text-gray-500 dark:text-gray-400">Retired templates stored in PostgreSQL.</p>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search archived templates..."
          className="w-full sm:w-80 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
        />
        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading archive...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No archived templates found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                  <th className="py-2 px-2">Template</th>
                  <th className="py-2 px-2">Category</th>
                  <th className="py-2 px-2">Created</th>
                  <th className="py-2 px-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((t) => (
                  <tr key={t.id} className="border-b border-gray-50 dark:border-gray-700/50">
                    <td className="py-2 px-2 font-medium text-gray-900 dark:text-white">{t.name}</td>
                    <td className="py-2 px-2 text-gray-500">{t.category || 'General'}</td>
                    <td className="py-2 px-2 text-gray-500">{t.created || '—'}</td>
                    <td className="py-2 px-2 flex gap-2">
                      <button onClick={() => void restore(t)} className="px-2 py-1 rounded bg-green-50 text-green-600 text-xs font-medium">Restore</button>
                      <button onClick={() => void remove(t)} className="px-2 py-1 rounded bg-red-50 text-red-600 text-xs font-medium">Delete</button>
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
