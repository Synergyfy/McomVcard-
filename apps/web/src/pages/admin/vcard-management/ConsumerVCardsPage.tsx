import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { adminService } from '../../../services/admin'

export interface ConsumerVCard {
  id: string
  preview: string
  consumerName: string
  memberId: string
  email: string
  phone: string
  membership: string
  businessSource: string
  version: string
  status: string
  qrId: string
  qrStatus: string
  views: number
  shares: number
  exchangeCount: number
  redeemCount: number
  friendsCards: number
  familyCards: number
  lastUpdated: string
}

export function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    'Published': 'bg-green-50 dark:bg-green-500/10 text-green-600',
    'Draft': 'bg-gray-50 dark:bg-gray-500/10 text-gray-500',
    'Pending Review': 'bg-amber-50 dark:bg-amber-500/10 text-amber-600',
    'Suspended': 'bg-red-50 dark:bg-red-500/10 text-red-600',
    'Archived': 'bg-blue-50 dark:bg-blue-500/10 text-blue-600',
    'Active': 'bg-green-50 dark:bg-green-500/10 text-green-600',
    'Inactive': 'bg-gray-50 dark:bg-gray-500/10 text-gray-400',
  }
  return <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${colors[status] || 'bg-gray-50 text-gray-600'}`}>{status}</span>
}

export function PreviewModal({ vcard, onClose }: { vcard: ConsumerVCard | null; onClose: () => void }) {
  if (!vcard) return null
  return (
    <>
      <div className="fixed inset-0 bg-black/50 z-40" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-2xl w-full max-w-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">Preview — {vcard.consumerName}</span>
            <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-400">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          </div>
          <div className="bg-gray-100 dark:bg-gray-900 p-4 flex justify-center">
            <div className="w-[280px] h-[420px] bg-white dark:bg-gray-800 rounded-2xl border-4 border-gray-300 dark:border-gray-600 shadow-inner overflow-y-auto">
              <div className="h-28 bg-gradient-to-br from-purple-500 to-purple-700 flex items-end p-3">
                <div className="w-10 h-10 rounded-full bg-white/90 flex items-center justify-center text-purple-600 font-bold text-sm">{vcard.preview}</div>
              </div>
              <div className="p-3 space-y-2 text-xs">
                <p className="font-bold text-gray-900 dark:text-white">{vcard.consumerName}</p>
                <p className="text-xs text-gray-500">{vcard.membership} · {vcard.memberId}</p>
                <p className="text-xs text-gray-500">{vcard.email || '—'}</p>
                <div className="grid grid-cols-2 gap-2 pt-2 text-xs">
                  <div className="p-2 rounded bg-gray-50 dark:bg-gray-700/40">Views: {vcard.views}</div>
                  <div className="p-2 rounded bg-gray-50 dark:bg-gray-700/40">Shares: {vcard.shares}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

export function BuilderWorkspace({ vcard, onClose }: { vcard: ConsumerVCard | null; onClose: () => void }) {
  if (!vcard) return null
  return (
    <>
      <div className="fixed inset-0 bg-black/50 z-40" onClick={onClose} />
      <div className="fixed inset-0 z-50 bg-white dark:bg-gray-900 overflow-y-auto p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-700 pb-4">
          <div>
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Consumer VCard — {vcard.consumerName}</h2>
            <p className="text-xs text-gray-500">{vcard.membership} · {vcard.memberId}</p>
          </div>
          <div className="flex gap-2">
            <Link to={`/admin/cards/${vcard.id}`} className="px-3 py-1.5 rounded-lg bg-purple-600 text-white text-xs font-semibold">Open Card Detail</Link>
            <button onClick={onClose} className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-xs">Close</button>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-4 rounded-xl border border-gray-100 dark:border-gray-700">Views: {vcard.views}</div>
          <div className="p-4 rounded-xl border border-gray-100 dark:border-gray-700">Shares: {vcard.shares}</div>
          <div className="p-4 rounded-xl border border-gray-100 dark:border-gray-700">Family Cards: {vcard.familyCards}</div>
          <div className="p-4 rounded-xl border border-gray-100 dark:border-gray-700">Friend Cards: {vcard.friendsCards}</div>
        </div>
      </div>
    </>
  )
}

function mapRawToConsumerVCard(raw: Record<string, unknown>): ConsumerVCard {
  const owner = raw.owner as { name?: string; email?: string; phone?: string } | undefined
  const name = String(raw.title || owner?.name || raw.name || 'Consumer VCard')
  const rawStatus = String(raw.status || 'active').toLowerCase()
  const status = rawStatus === 'active' || rawStatus === 'published' ? 'Published'
    : rawStatus === 'suspended' ? 'Suspended'
    : rawStatus === 'archived' ? 'Archived'
    : 'Draft'
  const initials = name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'CV'

  return {
    id: String(raw.id),
    preview: initials,
    consumerName: name,
    memberId: String(raw.card_number || `CRD-${raw.id}`),
    email: String(owner?.email || '—'),
    phone: String(owner?.phone || '—'),
    membership: String((raw.tier as { name?: string })?.name || (raw.plan as { name?: string })?.name || 'Bronze'),
    businessSource: String((raw.business as { name?: string })?.name || 'Direct'),
    version: String(raw.version || '1.0'),
    status,
    qrId: String(raw.slug || `QR-${raw.id}`),
    qrStatus: status === 'Published' ? 'Active' : 'Inactive',
    views: Number(raw.view_count || 0),
    shares: Number(raw.share_count || 0),
    exchangeCount: Number(raw.exchange_count || 0),
    redeemCount: Number(raw.redeem_count || 0),
    friendsCards: Number(raw.friend_cards_count || 0),
    familyCards: Number(raw.family_cards_count || 0),
    lastUpdated: raw.updated_at ? new Date(String(raw.updated_at)).toLocaleDateString() : '—',
  }
}

export default function ConsumerVCardsPage() {
  const [vcards, setVcards] = useState<ConsumerVCard[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [previewVCard, setPreviewVCard] = useState<ConsumerVCard | null>(null)
  const [builderVCard, setBuilderVCard] = useState<ConsumerVCard | null>(null)

  const loadVCards = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await adminService.getVcards({ page: 1, limit: 100 })
      const rawList = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : []
      const conList = rawList
        .filter((item: Record<string, unknown>) => String(item.card_type || '').toUpperCase().includes('CONSUMER'))
        .map((item: Record<string, unknown>) => mapRawToConsumerVCard(item))
      setVcards(conList)
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to load Consumer VCards'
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
      toast.success(`Consumer VCard updated to ${status}`)
      await loadVCards()
    } catch {
      toast.error('Failed to update Consumer VCard')
    }
  }

  const filtered = vcards.filter((v) => {
    if (statusFilter && v.status !== statusFilter) return false
    if (search) {
      const q = search.toLowerCase()
      if (!v.consumerName.toLowerCase().includes(q) && !v.memberId.toLowerCase().includes(q) && !v.email.toLowerCase().includes(q)) return false
    }
    return true
  })

  return (
    <div className="space-y-6">
      <Helmet><title>Consumer VCards - VCard Management - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-gray-900 dark:text-white">Consumer VCards</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Live Consumer VCard records, tier allocations, and status moderation.</p>
        </div>
        <Link to="/admin/membership/subcards" className="px-3.5 py-2 rounded-lg bg-purple-600 text-white text-xs font-semibold hover:bg-purple-700">
          Subcard Unlock Queue
        </Link>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500">Total Consumer VCards</p>
          <p className="text-2xl font-bold text-purple-600 mt-1">{vcards.length}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500">Published</p>
          <p className="text-2xl font-bold text-green-600 mt-1">{vcards.filter((v) => v.status === 'Published').length}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500">Total Views</p>
          <p className="text-2xl font-bold text-blue-600 mt-1">{vcards.reduce((s, v) => s + v.views, 0).toLocaleString()}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500">Total Shares</p>
          <p className="text-2xl font-bold text-orange-600 mt-1">{vcards.reduce((s, v) => s + v.shares, 0).toLocaleString()}</p>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-4">
        <div className="flex flex-wrap gap-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, card #, email..."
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
          </select>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading Consumer VCards...</div>
        ) : error ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-xs text-red-500">{error}</p>
            <button onClick={() => void loadVCards()} className="px-3 py-1.5 rounded-lg bg-purple-600 text-white text-xs">Retry</button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No Consumer VCards found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                  <th className="py-2 px-2">Consumer</th>
                  <th className="py-2 px-2">Card #</th>
                  <th className="py-2 px-2">Level</th>
                  <th className="py-2 px-2">Status</th>
                  <th className="py-2 px-2">Views / Shares</th>
                  <th className="py-2 px-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((v) => (
                  <tr key={v.id} className="border-b border-gray-50 dark:border-gray-700/50">
                    <td className="py-2 px-2">
                      <p className="font-medium text-gray-900 dark:text-white">{v.consumerName}</p>
                      <p className="text-xs text-gray-400">{v.email}</p>
                    </td>
                    <td className="py-2 px-2 font-mono text-xs text-gray-500">{v.memberId}</td>
                    <td className="py-2 px-2">{v.membership}</td>
                    <td className="py-2 px-2"><StatusBadge status={v.status} /></td>
                    <td className="py-2 px-2">{v.views} / {v.shares}</td>
                    <td className="py-2 px-2 flex gap-1.5">
                      <button onClick={() => setPreviewVCard(v)} className="px-2 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-xs">Preview</button>
                      <button onClick={() => setBuilderVCard(v)} className="px-2 py-0.5 rounded bg-purple-50 text-purple-600 text-xs">Details</button>
                      {v.status !== 'Published' ? (
                        <button onClick={() => void updateStatus(v.id, 'active')} className="px-2 py-0.5 rounded bg-green-50 text-green-600 text-xs">Activate</button>
                      ) : (
                        <button onClick={() => void updateStatus(v.id, 'suspended')} className="px-2 py-0.5 rounded bg-red-50 text-red-600 text-xs">Suspend</button>
                      )}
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
