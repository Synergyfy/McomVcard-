import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { adminService } from '../../../services/admin'

export interface BusinessVCard {
  id: string
  preview: string
  businessName: string
  businessId: string
  membership: string
  version: string
  status: string
  theme: string
  published: string
  lastUpdated: string
  assignedBuilder: string
  views: number
  shares: number
  qrScans: number
  exchangeCount: number
  redeemCount: number
  visibility: string
}

interface VCardSection { id: string; label: string; enabled: boolean; description: string }

const SECTIONS: VCardSection[] = [
  { id: 'cover', label: 'Cover Banner', enabled: true, description: 'Full-width hero image with overlay text' },
  { id: 'logo', label: 'Logo', enabled: true, description: 'Business logo display' },
  { id: 'info', label: 'Business Information', enabled: true, description: 'Name, tagline, short description' },
  { id: 'about', label: 'About', enabled: true, description: 'Detailed business story' },
  { id: 'contact', label: 'Contact Details', enabled: true, description: 'Phone, email, address, website' },
  { id: 'hours', label: 'Opening Hours', enabled: true, description: 'Business hours table' },
  { id: 'location', label: 'Location', enabled: true, description: 'Address with Google Map embed' },
  { id: 'gallery', label: 'Gallery', enabled: true, description: 'Image grid with lightbox' },
  { id: 'products', label: 'Products', enabled: true, description: 'Product listings with pricing' },
  { id: 'services', label: 'Services', enabled: true, description: 'Service offerings' },
  { id: 'offers', label: 'Offers', enabled: true, description: 'Promotions and discount campaigns' },
  { id: 'social', label: 'Social Links', enabled: true, description: 'Social media profile links' },
  { id: 'share', label: 'Share', enabled: true, description: 'Share VCard via link, QR, social' },
  { id: 'exchange', label: 'Exchange', enabled: true, description: 'Digital business card exchange' },
  { id: 'redeem', label: 'Redeem', enabled: true, description: 'Reward and coupon redemption' },
]

export function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    'Published': 'bg-green-50 dark:bg-green-500/10 text-green-600',
    'Draft': 'bg-gray-50 dark:bg-gray-500/10 text-gray-500',
    'Pending Review': 'bg-amber-50 dark:bg-amber-500/10 text-amber-600',
    'Suspended': 'bg-red-50 dark:bg-red-500/10 text-red-600',
    'Archived': 'bg-blue-50 dark:bg-blue-500/10 text-blue-600',
  }
  return <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${colors[status] || 'bg-gray-50 text-gray-600'}`}>{status}</span>
}

function KPICard({ label, value, sub, color }: { label: string; value: string; sub: string; color: string }) {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
      <p className="text-xs text-gray-500 dark:text-gray-400 mb-0.5">{label}</p>
      <p className={`text-xl font-bold ${color}`}>{value}</p>
      <p className="text-xs text-gray-400 mt-0.5">{sub}</p>
    </div>
  )
}

export function PreviewModal({ vcard, onClose }: { vcard: BusinessVCard | null; onClose: () => void }) {
  if (!vcard) return null
  return (
    <>
      <div className="fixed inset-0 bg-black/50 z-40" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-2xl w-full max-w-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">Preview — {vcard.businessName}</span>
            <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-400">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          </div>
          <div className="bg-gray-100 dark:bg-gray-900 p-4 flex justify-center">
            <div className="w-[280px] h-[440px] bg-white dark:bg-gray-800 rounded-2xl border-4 border-gray-300 dark:border-gray-600 shadow-inner overflow-y-auto">
              <div className="h-28 bg-gradient-to-br from-orange-400 to-orange-600 flex items-end p-3">
                <div className="w-10 h-10 rounded-full bg-white/90 flex items-center justify-center text-orange-600 font-bold text-sm">{vcard.preview}</div>
              </div>
              <div className="p-3 space-y-3">
                <div>
                  <p className="text-xs font-bold text-gray-900 dark:text-white">{vcard.businessName}</p>
                  <p className="text-xs text-gray-500">{vcard.membership} · {vcard.theme}</p>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2 rounded bg-gray-50 dark:bg-gray-700/40">Views: {vcard.views}</div>
                  <div className="p-2 rounded bg-gray-50 dark:bg-gray-700/40">QR Scans: {vcard.qrScans}</div>
                </div>
                <div className="text-xs text-gray-500">ID: {vcard.businessId}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

export function BuilderWorkspace({ vcard, onClose }: { vcard: BusinessVCard | null; onClose: () => void }) {
  const [sections, setSections] = useState(SECTIONS)
  if (!vcard) return null

  return (
    <>
      <div className="fixed inset-0 bg-black/50 z-40" onClick={onClose} />
      <div className="fixed inset-0 z-50 bg-white dark:bg-gray-900 overflow-y-auto p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-700 pb-4">
          <div>
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Workspace — {vcard.businessName}</h2>
            <p className="text-xs text-gray-500">{vcard.businessId} · {vcard.status}</p>
          </div>
          <div className="flex gap-2">
            <Link to={`/admin/cards/${vcard.id}`} className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs font-semibold">Open Full Card Record</Link>
            <button onClick={onClose} className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-xs">Close</button>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {sections.map((s) => (
            <label key={s.id} className="flex items-start gap-2.5 p-3 rounded-lg border border-gray-100 dark:border-gray-700">
              <input
                type="checkbox"
                checked={s.enabled}
                onChange={() => setSections((prev) => prev.map((x) => (x.id === s.id ? { ...x, enabled: !x.enabled } : x)))}
              />
              <div>
                <p className="text-xs font-semibold text-gray-900 dark:text-white">{s.label}</p>
                <p className="text-xs text-gray-500">{s.description}</p>
              </div>
            </label>
          ))}
        </div>
      </div>
    </>
  )
}

function mapRawToBusinessVCard(raw: Record<string, unknown>): BusinessVCard {
  const name = String(raw.title || raw.name || (raw.business as { name?: string })?.name || 'Business VCard')
  const rawStatus = String(raw.status || 'active').toLowerCase()
  const status = rawStatus === 'active' || rawStatus === 'published' ? 'Published'
    : rawStatus === 'suspended' ? 'Suspended'
    : rawStatus === 'archived' ? 'Archived'
    : 'Draft'
  const initials = name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'BV'

  return {
    id: String(raw.id),
    preview: initials,
    businessName: name,
    businessId: String(raw.card_number || raw.slug || `CARD-${raw.id}`),
    membership: String((raw.plan as { name?: string })?.name || (raw.tier as { name?: string })?.name || 'Standard'),
    version: String(raw.version || '1.0'),
    status,
    theme: String(raw.template_name || raw.theme || 'Default'),
    published: status === 'Published' ? 'Yes' : 'No',
    lastUpdated: raw.updated_at ? new Date(String(raw.updated_at)).toLocaleDateString() : '—',
    assignedBuilder: String((raw.owner as { name?: string })?.name || 'Owner'),
    views: Number(raw.view_count || 0),
    shares: Number(raw.share_count || 0),
    qrScans: Number(raw.scan_count || 0),
    exchangeCount: Number(raw.exchange_count || 0),
    redeemCount: Number(raw.redeem_count || 0),
    visibility: 'Public',
  }
}

export default function BusinessVCardsPage() {
  const [vcards, setVcards] = useState<BusinessVCard[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [previewVCard, setPreviewVCard] = useState<BusinessVCard | null>(null)
  const [builderVCard, setBuilderVCard] = useState<BusinessVCard | null>(null)

  const loadVCards = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await adminService.getVcards({ page: 1, limit: 100 })
      const rawList = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : []
      const bizList = rawList
        .filter((item: Record<string, unknown>) => {
          const ct = String(item.card_type || '').toUpperCase()
          return !ct || ct.includes('BUSINESS')
        })
        .map((item: Record<string, unknown>) => mapRawToBusinessVCard(item))
      setVcards(bizList)
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to load Business VCards'
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadVCards()
  }, [])

  const updateStatus = async (id: string, status: string) => {
    try {
      await adminService.updateCardStatus(id, status)
      toast.success(`VCard updated to ${status}`)
      await loadVCards()
    } catch {
      toast.error('Failed to update VCard status')
    }
  }

  const removeVCard = async (id: string) => {
    try {
      await adminService.deleteVcard(id)
      toast.success('Business VCard deleted')
      await loadVCards()
    } catch {
      toast.error('Failed to delete Business VCard')
    }
  }

  const filtered = vcards.filter((v) => {
    if (statusFilter && v.status !== statusFilter) return false
    if (search) {
      const q = search.toLowerCase()
      if (!v.businessName.toLowerCase().includes(q) && !v.businessId.toLowerCase().includes(q) && !v.membership.toLowerCase().includes(q)) return false
    }
    return true
  })

  const exportCsv = () => {
    if (filtered.length === 0) {
      toast.error('No records to export')
      return
    }
    const headers = ['ID', 'Business', 'Membership', 'Status', 'Views', 'Shares', 'QR Scans']
    const rows = filtered.map((v) => [v.businessId, v.businessName, v.membership, v.status, String(v.views), String(v.shares), String(v.qrScans)])
    const csv = [headers.join(','), ...rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(','))].join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'business-vcards.csv'
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    toast.success(`Exported ${filtered.length} records`)
  }

  const totalViews = vcards.reduce((s, v) => s + v.views, 0)
  const totalShares = vcards.reduce((s, v) => s + v.shares, 0)
  const totalScans = vcards.reduce((s, v) => s + v.qrScans, 0)

  const toggleAll = () => setSelectedIds(selectedIds.length === filtered.length ? [] : filtered.map((v) => v.id))
  const toggleOne = (id: string) => setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))

  return (
    <div className="space-y-6">
      <Helmet><title>Business VCards - VCard Management - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-gray-900 dark:text-white">Business VCards</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Live Business VCard records from PostgreSQL with real-time status and analytics.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={exportCsv} className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-medium text-gray-700 dark:text-gray-200">Export CSV</button>
          <Link to="/admin/vcard-management/business-vcard-templates" className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600">VCard Templates</Link>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <KPICard label="Total Business VCards" value={String(vcards.length)} sub="From database" color="text-teal-600" />
        <KPICard label="Published" value={String(vcards.filter((v) => v.status === 'Published').length)} sub="Active live cards" color="text-green-600" />
        <KPICard label="Total Views" value={totalViews.toLocaleString()} sub="Recorded visits" color="text-indigo-600" />
        <KPICard label="Total Shares" value={totalShares.toLocaleString()} sub="Recorded shares" color="text-purple-600" />
        <KPICard label="Total QR Scans" value={totalScans.toLocaleString()} sub="Dynamic QR hits" color="text-amber-600" />
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-4">
        <div className="flex flex-wrap gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search business name, card #, plan..."
            className="flex-1 min-w-[200px] border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
          >
            <option value="">All Statuses</option>
            <option value="Published">Published</option>
            <option value="Draft">Draft</option>
            <option value="Suspended">Suspended</option>
            <option value="Archived">Archived</option>
          </select>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading Business VCards...</div>
        ) : error ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-xs text-red-500">{error}</p>
            <button onClick={() => void loadVCards()} className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs">Retry</button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No Business VCards found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                  <th className="py-2 px-2"><input type="checkbox" checked={filtered.length > 0 && selectedIds.length === filtered.length} onChange={toggleAll} /></th>
                  <th className="py-2 px-2">Business VCard</th>
                  <th className="py-2 px-2">Card #</th>
                  <th className="py-2 px-2">Membership</th>
                  <th className="py-2 px-2">Status</th>
                  <th className="py-2 px-2">Views / Scans</th>
                  <th className="py-2 px-2">Updated</th>
                  <th className="py-2 px-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((v) => (
                  <tr key={v.id} className="border-b border-gray-50 dark:border-gray-700/50">
                    <td className="py-2 px-2"><input type="checkbox" checked={selectedIds.includes(v.id)} onChange={() => toggleOne(v.id)} /></td>
                    <td className="py-2 px-2 font-medium text-gray-900 dark:text-white">{v.businessName}</td>
                    <td className="py-2 px-2 font-mono text-xs text-gray-500">{v.businessId}</td>
                    <td className="py-2 px-2">{v.membership}</td>
                    <td className="py-2 px-2"><StatusBadge status={v.status} /></td>
                    <td className="py-2 px-2">{v.views} / {v.qrScans}</td>
                    <td className="py-2 px-2 text-gray-500">{v.lastUpdated}</td>
                    <td className="py-2 px-2">
                      <div className="flex flex-wrap gap-1.5">
                        <button onClick={() => setPreviewVCard(v)} className="px-2 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-xs">Preview</button>
                        <button onClick={() => setBuilderVCard(v)} className="px-2 py-0.5 rounded bg-orange-50 text-orange-600 text-xs">Inspect</button>
                        {v.status !== 'Published' ? (
                          <button onClick={() => void updateStatus(v.id, 'active')} className="px-2 py-0.5 rounded bg-green-50 text-green-600 text-xs">Activate</button>
                        ) : (
                          <button onClick={() => void updateStatus(v.id, 'suspended')} className="px-2 py-0.5 rounded bg-amber-50 text-amber-600 text-xs">Suspend</button>
                        )}
                        <button onClick={() => void removeVCard(v.id)} className="px-2 py-0.5 rounded bg-red-50 text-red-600 text-xs">Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <PreviewModal vcard={previewVCard} onClose={() => setPreviewVCard(null)} />
      <BuilderWorkspace vcard={builderVCard} onClose={() => setBuilderVCard(null)} />
    </div>
  )
}
