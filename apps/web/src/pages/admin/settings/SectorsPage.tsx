import { useCallback, useEffect, useMemo, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { adminApi } from '../../../services/adminAuth'
import {
  fetchCatalogTree,
  getCatalogError,
  type CatalogTreeSector,
} from '../../../services/catalogStore'

export default function SectorsPage() {
  const [sectors, setSectors] = useState<CatalogTreeSector[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  const load = useCallback(async (refresh = false) => {
    setLoading(true)
    setError(null)
    try {
      const tree = await fetchCatalogTree(adminApi, refresh)
      setSectors(tree)
      if (tree.length === 0) setError(getCatalogError())
    } catch {
      setError('Unable to load the catalogue from MCOM Central Hub Solution')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return sectors
    return sectors
      .map((sector) => {
        const sectorMatch = sector.name.toLowerCase().includes(term) || (sector.slug ?? '').toLowerCase().includes(term)
        const categories = sector.categories
          .map((category) => {
            const categoryMatch =
              sectorMatch ||
              category.name.toLowerCase().includes(term) ||
              (category.slug ?? '').toLowerCase().includes(term)
            const subcategories = category.subcategories.filter((subcategory) =>
              categoryMatch ||
              subcategory.name.toLowerCase().includes(term) ||
              (subcategory.slug ?? '').toLowerCase().includes(term),
            )
            return categoryMatch || subcategories.length > 0 ? { ...category, subcategories } : null
          })
          .filter(Boolean) as CatalogTreeSector['categories']
        return sectorMatch || categories.length > 0 ? { ...sector, categories } : null
      })
      .filter(Boolean) as CatalogTreeSector[]
  }, [sectors, search])

  const totals = useMemo(() => {
    const categories = sectors.reduce((sum, sector) => sum + sector.categories.length, 0)
    const subcategories = sectors.reduce(
      (sum, sector) => sum + sector.categories.reduce((count, category) => count + category.subcategories.length, 0),
      0,
    )
    return { categories, subcategories }
  }, [sectors])

  return (
    <div className="space-y-6">
      <Helmet><title>Business Sectors - Settings - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Business Sectors, Categories &amp; Subcategories</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Live taxonomy synced from MCOM Central Hub Solution — manage changes on Central Hub and they appear here.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load(true)}
          disabled={loading}
          className="shrink-0 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50"
        >
          {loading ? 'Refreshing…' : 'Refresh from Central Hub'}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-400">Sectors</p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{sectors.length}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-400">Categories</p>
          <p className="text-2xl font-bold text-orange-600 mt-1">{totals.categories}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-400">Subcategories</p>
          <p className="text-2xl font-bold text-blue-600 mt-1">{totals.subcategories}</p>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter sectors, categories or subcategories..."
            className="w-full sm:w-80 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
          />
          <span className="text-xs text-gray-400">Source: MCOM Central Hub Solution</span>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading catalogue from Central Hub...</div>
        ) : error ? (
          <div className="py-12 text-center space-y-2">
            <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
            <button
              type="button"
              onClick={() => void load(true)}
              className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600"
            >
              Retry
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">
            {sectors.length === 0 ? 'No sectors returned from Central Hub.' : 'No matching sectors, categories or subcategories.'}
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map((sector) => {
              const subcategoryCount = sector.categories.reduce((sum, category) => sum + category.subcategories.length, 0)
              return (
                <div key={sector.id} className="rounded-xl border border-gray-100 dark:border-gray-700 overflow-hidden">
                  <div className="px-4 py-3 bg-orange-50/60 dark:bg-orange-500/10 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-gray-900 dark:text-white">{sector.name}</p>
                      {sector.slug && <p className="text-xs font-mono text-gray-400 mt-0.5">{sector.slug}</p>}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-full bg-white dark:bg-gray-800 text-xs font-semibold text-gray-600 dark:text-gray-300">
                        {sector.categories.length} categories
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-white dark:bg-gray-800 text-xs font-semibold text-gray-600 dark:text-gray-300">
                        {subcategoryCount} subcategories
                      </span>
                    </div>
                  </div>

                  {sector.categories.length === 0 ? (
                    <p className="px-4 py-4 text-xs text-gray-400">No categories in this sector.</p>
                  ) : (
                    <div className="divide-y divide-gray-50 dark:divide-gray-700/50">
                      {sector.categories.map((category) => (
                        <div key={category.id} className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2 mb-2">
                            <p className="text-xs font-semibold text-gray-800 dark:text-gray-100">{category.name}</p>
                            {category.slug && <span className="text-xs font-mono text-gray-400">{category.slug}</span>}
                          </div>
                          {category.subcategories.length === 0 ? (
                            <p className="text-xs text-gray-400">No subcategories</p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {category.subcategories.map((subcategory) => (
                                <span
                                  key={subcategory.id}
                                  className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-300 text-xs font-medium"
                                >
                                  {subcategory.name}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
