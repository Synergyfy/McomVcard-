import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import { adminApi } from '../../../services/adminAuth'

interface SeasonRecord {
  id: number
  name: string
  slug: string
  start_date?: string
  end_date?: string
  color?: string
  is_active: boolean
}

export default function SeasonsPage() {
  const [seasons, setSeasons] = useState<SeasonRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Partial<SeasonRecord>>({ name: '', start_date: '', end_date: '', color: '#F97316', is_active: true })

  const load = async () => {
    setLoading(true)
    try {
      const res = await adminApi.get('/seasons')
      const list = Array.isArray(res.data) ? res.data : (res.data?.data || [])
      setSeasons(list)
    } catch {
      setSeasons([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const saveSeason = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editing.name?.trim()) return
    const payload = {
      name: editing.name.trim(),
      slug: (editing.slug || editing.name).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      start_date: editing.start_date || undefined,
      end_date: editing.end_date || undefined,
      color: editing.color || '#F97316',
      is_active: editing.is_active !== false,
    }
    try {
      if (editing.id) {
        await adminApi.patch(`/seasons/${editing.id}`, payload)
        toast.success('Season updated')
      } else {
        await adminApi.post('/seasons', payload)
        toast.success('Season created')
      }
      setModalOpen(false)
      await load()
    } catch {
      toast.error('Failed to save season')
    }
  }

  const deleteSeason = async (id: number) => {
    try {
      await adminApi.delete(`/seasons/${id}`)
      toast.success('Season deleted')
      await load()
    } catch {
      toast.error('Failed to delete season')
    }
  }

  return (
    <div className="space-y-6">
      <Helmet><title>Seasons - Settings - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Seasonal Campaigns &amp; Countdowns</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">PostgreSQL-backed seasons via `/seasons`.</p>
        </div>
        <button
          onClick={() => { setEditing({ name: '', start_date: '', end_date: '', color: '#F97316', is_active: true }); setModalOpen(true) }}
          className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600"
        >
          + Add Season
        </button>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading seasons...</div>
        ) : seasons.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No seasons configured yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                  <th className="py-2 px-2">Season</th>
                  <th className="py-2 px-2">Window</th>
                  <th className="py-2 px-2">Status</th>
                  <th className="py-2 px-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {seasons.map((s) => (
                  <tr key={s.id} className="border-b border-gray-50 dark:border-gray-700/50">
                    <td className="py-2.5 px-2 font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full" style={{ backgroundColor: s.color || '#F97316' }} />
                      {s.name}
                    </td>
                    <td className="py-2.5 px-2 text-gray-500">
                      {s.start_date ? new Date(s.start_date).toLocaleDateString() : '—'} → {s.end_date ? new Date(s.end_date).toLocaleDateString() : '—'}
                    </td>
                    <td className="py-2.5 px-2">{s.is_active ? 'Active' : 'Inactive'}</td>
                    <td className="py-2.5 px-2 flex gap-1.5">
                      <button onClick={() => { setEditing(s); setModalOpen(true) }} className="px-2 py-0.5 rounded bg-orange-50 text-orange-600 text-xs">Edit</button>
                      <button onClick={() => void deleteSeason(s.id)} className="px-2 py-0.5 rounded bg-red-50 text-red-600 text-xs">Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setModalOpen(false)}>
          <form onSubmit={saveSeason} onClick={(e) => e.stopPropagation()} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 w-full max-w-sm p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">{editing.id ? 'Edit Season' : 'Create Season'}</h3>
            <input required placeholder="Season name (e.g. Black Friday)" value={editing.name || ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
            <div className="grid grid-cols-2 gap-2">
              <input type="date" value={editing.start_date ? editing.start_date.slice(0, 10) : ''} onChange={(e) => setEditing({ ...editing, start_date: e.target.value })} className="border border-gray-200 dark:border-gray-600 rounded-lg px-2 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              <input type="date" value={editing.end_date ? editing.end_date.slice(0, 10) : ''} onChange={(e) => setEditing({ ...editing, end_date: e.target.value })} className="border border-gray-200 dark:border-gray-600 rounded-lg px-2 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
            </div>
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={editing.is_active !== false} onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })} />
                Active
              </label>
              <input type="color" value={editing.color || '#F97316'} onChange={(e) => setEditing({ ...editing, color: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-orange-500 text-white font-semibold">Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
