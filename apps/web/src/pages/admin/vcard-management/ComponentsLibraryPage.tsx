import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import { adminService } from '../../../services/admin'
import type { ComingSoonModuleConfig } from '../../../types'

const SECTION_CATALOG = [
  { id: 'banner', name: 'Cover Banner', category: 'Layout', description: 'Hero header background image and gradient overlay.' },
  { id: 'profile', name: 'Profile & Identity', category: 'Branding', description: 'Logo, business/member name, title, and verified badge.' },
  { id: 'contacts', name: 'Contact Details', category: 'Contact', description: 'Phone, email, WhatsApp, website, and one-tap save contact.' },
  { id: 'hours', name: 'Opening Hours', category: 'Business', description: 'Weekly operating schedule.' },
  { id: 'services', name: 'Products & Services', category: 'Business', description: 'Catalog of offerings with pricing and CTAs.' },
  { id: 'gallery', name: 'Media Gallery', category: 'Media', description: 'Responsive showcase images and videos.' },
  { id: 'map', name: 'Location & Directions', category: 'Location', description: 'Interactive map pin and address links.' },
  { id: 'social', name: 'Social Links', category: 'Social', description: 'Instagram, Facebook, LinkedIn, YouTube, TikTok links.' },
  { id: 'qr', name: 'Dynamic QR Block', category: 'Marketing', description: 'Scannable dynamic QR linked to campaigns and analytics.' },
  { id: 'share', name: 'Share & Exchange', category: 'Marketing', description: 'Social sharing and digital card exchange controls.' },
]

export default function ComponentsLibraryPage() {
  const [modules, setModules] = useState<ComingSoonModuleConfig[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    adminService.getComingSoonModules().then((res) => {
      setModules(Array.isArray(res) ? res : [])
    }).catch(() => setModules([])).finally(() => setLoading(false))
  }, [])

  const filtered = SECTION_CATALOG.filter((c) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return c.name.toLowerCase().includes(q) || c.category.toLowerCase().includes(q) || c.description.toLowerCase().includes(q)
  })

  return (
    <div className="space-y-6">
      <Helmet><title>Components Library - VCard Management - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">VCard Builder Components &amp; Ecosystem Widgets</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Available builder blocks plus live Coming Soon integration widgets configured by Admin.</p>
        </div>
        <Link to="/admin/vcard-management/template-builder" className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold">Open Builder</Link>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search builder components..."
          className="w-full sm:w-80 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
        />

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((c) => (
            <div key={c.id} className="border border-gray-100 dark:border-gray-700 rounded-xl p-4 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-900 dark:text-white">{c.name}</span>
                <span className="text-xs px-2 py-0.5 rounded bg-orange-50 dark:bg-orange-500/10 text-orange-600">{c.category}</span>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400">{c.description}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-gray-900 dark:text-white">Future Ecosystem Widgets (Live DB Config)</h2>
          <Link to="/admin/integrations/coming-soon" className="text-xs text-orange-600 hover:underline">Edit Coming Soon Modules →</Link>
        </div>
        {loading ? (
          <p className="text-xs text-gray-400">Loading modules...</p>
        ) : modules.length === 0 ? (
          <p className="text-xs text-gray-500">No integration modules configured.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {modules.map((m) => (
              <div key={m.key} className="border border-gray-100 dark:border-gray-700 rounded-lg p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-gray-900 dark:text-white">{m.title}</span>
                  <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-600 text-xs">{m.badge_text}</span>
                </div>
                <p className="text-xs text-gray-500">{m.custom_message}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
