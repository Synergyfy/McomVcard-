import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import { adminApi } from '../../../services/adminAuth'
import { fetchSeasons } from '../../../services/catalogStore'
import DatePickerInput from '../../../components/common/DatePickerInput'

interface SeasonRecord {
  id: string
  name: string
  starts_at?: string
  ends_at?: string
  status?: string
  color?: string
}

/* Date inputs display dd/mm/yyyy but store ISO for the API. */
function isoToDisplay(iso?: string): string {
  const m = (iso ?? '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}

function displayToIso(value: string): string | undefined {
  const v = value.trim()
  const dmy = v.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  if (dmy) {
    const [, d, m, y] = dmy
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  }
  const ymd = v.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (ymd) return ymd[0]
  return undefined
}

export default function SeasonsPage() {
  const [seasons, setSeasons] = useState<SeasonRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<{ id?: string; name: string; start_date: string; end_date: string; color: string }>({ name: '', start_date: '', end_date: '', color: '#F97316' })

  const load = async () => {
    setLoading(true)
    try {
      const res = await adminApi.get('/seasons')
      const list = Array.isArray(res.data) ? res.data : (res.data?.data || [])
      setSeasons(list)
      /* Keep the shared season store in sync so the template builder's
         Season Countdown picker sees seasons created here. */
      void fetchSeasons(adminApi)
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
    const startIso = displayToIso(editing.start_date)
    const endIso = displayToIso(editing.end_date)
    if (!startIso || !endIso) {
      toast.error('Start and end dates are required (dd/mm/yyyy)')
      return
    }
    const payload = {
      name: editing.name.trim(),
      starts_at: `${startIso}T00:00:00.000Z`,
      ends_at: `${endIso}T23:59:59.999Z`,
      color: editing.color || '#F97316',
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

  const deleteSeason = async (id: string) => {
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
          onClick={() => { setEditing({ name: '', start_date: '', end_date: '', color: '#F97316' }); setModalOpen(true) }}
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
                    <td className="py-2.5 px-2 font-semibold text-gray-900 dark:text-white">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color || '#F97316' }} />
                        {s.name}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-gray-500">
                      {s.starts_at ? new Date(s.starts_at).toLocaleDateString('en-GB') : '—'} → {s.ends_at ? new Date(s.ends_at).toLocaleDateString('en-GB') : '—'}
                    </td>
                    <td className="py-2.5 px-2">{s.status === 'active' ? 'Active' : (s.status ?? '—')}</td>
                    <td className="py-2.5 px-2 flex gap-1.5">
                      <button onClick={() => { setEditing({ id: s.id, name: s.name, start_date: isoToDisplay(s.starts_at), end_date: isoToDisplay(s.ends_at), color: s.color || '#F97316' }); setModalOpen(true) }} className="px-2 py-0.5 rounded bg-orange-50 text-orange-600 text-xs">Edit</button>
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
            <input required placeholder="Season name (e.g. Black Friday)" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
            <div className="grid grid-cols-2 gap-2">
              <DatePickerInput value={editing.start_date} onChange={(v) => setEditing({ ...editing, start_date: v })} />
              <DatePickerInput value={editing.end_date} onChange={(v) => setEditing({ ...editing, end_date: v })} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-1">Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={editing.color}
                  onChange={(e) => setEditing({ ...editing, color: e.target.value })}
                  className="w-9 h-9 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 cursor-pointer p-0.5"
                />
                <input
                  type="text"
                  value={editing.color}
                  onChange={(e) => setEditing({ ...editing, color: e.target.value })}
                  placeholder="#F97316"
                  className="flex-1 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white font-mono"
                />
              </div>
              <p className="text-[11px] text-gray-400 mt-1">Shown as the accent color in the season countdown.</p>
            </div>
            <p className="text-[11px] text-gray-400">Both dates are required — start shows as 00:00, end as 23:59 on the selected day.</p>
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
