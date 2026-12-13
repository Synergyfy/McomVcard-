import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { adminApi } from '../../../services/adminAuth'

interface SectorRecord {
  id: number
  name: string
  slug?: string
  description?: string
}

export default function SectorsPage() {
  const [sectors, setSectors] = useState<SectorRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  useEffect(() => {
    adminApi.get('/business-categories')
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : (res.data?.data || [])
        setSectors(list)
      })
      .catch(() => setSectors([]))
      .finally(() => setLoading(false))
  }, [])

  const filtered = sectors.filter((s) => s.name.toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="space-y-6">
      <Helmet><title>Business Sectors - Settings - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5">
        <h1 className="text-base font-bold text-gray-900 dark:text-white">Business Sectors &amp; Categories</h1>
        <p className="text-xs text-gray-500 dark:text-gray-400">System business sectors loaded directly from `/business-categories`.</p>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter sectors..."
          className="w-full sm:w-80 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
        />

        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading sectors...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No business sectors returned from API.</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filtered.map((s) => (
              <div key={s.id} className="p-3.5 rounded-xl border border-gray-100 dark:border-gray-700">
                <p className="text-xs font-bold text-gray-900 dark:text-white">{s.name}</p>
                {s.slug && <p className="text-xs font-mono text-gray-400 mt-0.5">{s.slug}</p>}
                {s.description && <p className="text-xs text-gray-500 mt-1">{s.description}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
