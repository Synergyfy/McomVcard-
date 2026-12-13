import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import { adminService } from '../../../services/admin'
import type { VCard } from '../../../types'

type AdminCardPreviewRow = Partial<VCard> & {
  id: string
  slug?: string
  type?: string
  title?: string
  card_number?: string
  card_type?: string
  status?: string | number
  views?: number
  scans?: number
  view_count?: number
  scan_count?: number
}

const DEVICES = [
  { name: 'Mobile', width: '375px' },
  { name: 'Tablet', width: '640px' },
  { name: 'Desktop', width: '100%' },
]

export default function PreviewTestingPage() {
  const [vcards, setVcards] = useState<AdminCardPreviewRow[]>([])
  const [selectedId, setSelectedId] = useState<string>('')
  const [deviceIdx, setDeviceIdx] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    adminService.getVcards({ page: 1, limit: 50 }).then((res) => {
      const list: AdminCardPreviewRow[] = Array.isArray(res?.data) ? res.data : []
      setVcards(list)
      if (list[0]) setSelectedId(String(list[0].id))
    }).catch(() => setVcards([])).finally(() => setLoading(false))
  }, [])

  const selected = vcards.find((v) => String(v.id) === selectedId)

  return (
    <div className="space-y-6">
      <Helmet><title>VCard Preview &amp; Testing - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Live Card &amp; VCard Preview</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Preview real issued cards from PostgreSQL across device viewports.</p>
        </div>
        <div className="flex gap-2">
          {DEVICES.map((d, i) => (
            <button key={d.name} onClick={() => setDeviceIdx(i)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${deviceIdx === i ? 'bg-orange-500 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'}`}>
              {d.name}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 space-y-4">
        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading live cards...</div>
        ) : vcards.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No cards available to preview yet.</div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-medium text-gray-600 dark:text-gray-300">Select Card:</label>
              <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)} className="border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white">
                {vcards.map((v) => (
                  <option key={String(v.id)} value={String(v.id)}>
                    {String(v.name || v.title || v.slug || v.card_number || `Card #${v.id}`)} ({String(v.type || v.card_type || 'CARD')})
                  </option>
                ))}
              </select>
              {selected && (
                <Link to={`/admin/cards/${String(selected.id)}`} className="text-xs text-orange-600 hover:underline">
                  Inspect Record →
                </Link>
              )}
            </div>

            {selected && (
              <div className="flex justify-center bg-gray-100 dark:bg-gray-900 rounded-xl p-6">
                <div style={{ width: DEVICES[deviceIdx].width, maxWidth: '100%' }} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-lg overflow-hidden">
                  <div className="h-24 bg-gradient-to-r from-orange-500 to-amber-500 p-4 flex items-end">
                    <p className="text-white font-bold text-sm">{String(selected.name || selected.title || selected.slug || selected.card_number || 'MCOM VCard')}</p>
                  </div>
                  <div className="p-4 space-y-2 text-xs">
                    <p><span className="text-gray-500">Card #:</span> <span className="font-mono">{String(selected.slug || selected.card_number || selected.id)}</span></p>
                    <p><span className="text-gray-500">Status:</span> {String(selected.status || 'active')}</p>
                    <p><span className="text-gray-500">Views:</span> {Number(selected.views ?? selected.view_count ?? 0)} · <span className="text-gray-500">Scans:</span> {Number(selected.scans ?? selected.scan_count ?? 0)}</p>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
