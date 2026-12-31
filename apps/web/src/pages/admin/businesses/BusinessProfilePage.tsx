import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link, useNavigate, useParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import { adminService, type ConnectedIntegrationItem } from '../../../services/admin'
import { plansService, type Plan } from '../../../services/plans'
import type { Business } from '../../../services/businessApi'
import type {
  ActivityLog,
  ComingSoonModuleConfig,
  ECardItem,
} from '../../../types'

interface AdminBusinessDetail extends Business {
  is_featured?: boolean
  city?: string | null
  country?: string | null
  address?: string | null
}

const TABS = ['Overview', 'VCards & Cards', 'Membership & Plans', 'eCards', 'Activity', 'Integrations'] as const
type Tab = (typeof TABS)[number]

export default function BusinessProfilePage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>('Overview')
  const [business, setBusiness] = useState<AdminBusinessDetail | null>(null)
  const [cards, setCards] = useState<Record<string, unknown>[]>([])
  const [ecards, setEcards] = useState<ECardItem[]>([])
  const [plans, setPlans] = useState<Plan[]>([])
  const [logs, setLogs] = useState<ActivityLog[]>([])
  const [integrations, setIntegrations] = useState<ConnectedIntegrationItem[]>([])
  const [comingSoon, setComingSoon] = useState<ComingSoonModuleConfig[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    if (!id) return
    setLoading(true)
    setError(null)
    try {
      const [bRes, cRes, vRes, pRes, lRes, iRes, csRes] = await Promise.all([
        adminService.getAdminBusiness(id),
        adminService.getVcards({ page: 1, limit: 100 }).catch(() => ({ data: [] })),
        adminService.getVouchers({ page: 1, limit: 100 }).catch(() => ({ data: [] })),
        plansService.list('business').catch(() => []),
        adminService.getActivityLogs({ page: 1, limit: 50 }).catch(() => ({ data: [] })),
        adminService.getConnectedIntegrations().catch(() => ({ integrations: [] })),
        adminService.getComingSoonModules().catch(() => []),
      ])
      setBusiness(bRes)
      const allCards = Array.isArray(cRes?.data) ? cRes.data : Array.isArray(cRes) ? cRes : []
      setCards(allCards.filter((c: Record<string, unknown>) => String(c.business_id || '') === String(id) || String((c.business as { id?: string })?.id || '') === String(id)))
      const allVouchers = Array.isArray(vRes?.data) ? vRes.data : []
      setEcards(allVouchers.filter((v: ECardItem) => String(v.business_id || '') === String(id)))
      setPlans(Array.isArray(pRes) ? pRes : [])
      setLogs(Array.isArray(lRes?.data) ? lRes.data : [])
      setIntegrations(Array.isArray(iRes?.integrations) ? iRes.integrations : [])
      setComingSoon(Array.isArray(csRes) ? csRes : [])
    } catch {
      setError('Failed to load business profile')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [id])

  const handleStatusChange = async (status: 'active' | 'suspended' | 'deactivated' | 'pending') => {
    if (!business) return
    try {
      await adminService.updateBusinessStatus(business.id, status)
      toast.success(`Business status updated to ${status}`)
      await load()
    } catch {
      toast.error('Failed to update business status')
    }
  }

  const handleToggleFeatured = async () => {
    if (!business) return
    try {
      await adminService.toggleBusinessFeatured(business.id, !business.is_featured)
      toast.success(business.is_featured ? 'Removed from featured' : 'Marked as featured')
      await load()
    } catch {
      toast.error('Failed to update featured status')
    }
  }

  const handleDelete = async () => {
    if (!business) return
    if (!window.confirm(`Delete "${business.name}"? This action cannot be undone.`)) return
    try {
      await adminService.deleteBusiness(business.id)
      toast.success('Business deleted')
      navigate('/admin/businesses')
    } catch {
      toast.error('Failed to delete business')
    }
  }

  if (loading) {
    return <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-12 text-center text-xs text-gray-400">Loading business profile...</div>
  }

  if (error || !business) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-10 text-center space-y-3">
        <p className="text-sm font-semibold text-gray-900 dark:text-white">{error || 'Business not found'}</p>
        <div className="flex justify-center gap-2">
          <button onClick={() => void load()} className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold">Retry</button>
          <Link to="/admin/businesses" className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-xs">Back to Businesses</Link>
        </div>
      </div>
    )
  }

  const totalViews = cards.reduce((s, c) => s + Number(c.view_count || 0), 0)
  const totalScans = cards.reduce((s, c) => s + Number(c.scan_count || c.scans || 0), 0)
  const totalShares = cards.reduce((s, c) => s + Number(c.share_count || 0), 0)

  return (
    <div className="space-y-6">
      <Helmet><title>{business.name} - Business Profile - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <Link to="/admin/businesses" className="text-xs text-orange-600 hover:underline">← All Businesses</Link>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <h1 className="text-lg font-bold text-gray-900 dark:text-white">{business.name}</h1>
            <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${business.status === 'active' ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'}`}>
              {business.status}
            </span>
            {business.is_featured && <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-600">Featured</span>}
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            {[business.sector, business.category_name, business.sub_category].filter(Boolean).join(' · ') || business.category?.name || 'General'} · {business.email || 'No email'} · {business.city || business.country || business.locations?.[0]?.city || business.locations?.[0]?.country || 'Location unset'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button onClick={() => void handleToggleFeatured()} className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-medium">
            {business.is_featured ? 'Unfeature' : 'Mark Featured'}
          </button>
          {business.status === 'active' ? (
            <button onClick={() => void handleStatusChange('suspended')} className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-700 text-xs font-semibold">Suspend</button>
          ) : (
            <button onClick={() => void handleStatusChange('active')} className="px-3 py-1.5 rounded-lg bg-green-600 text-white text-xs font-semibold">Activate</button>
          )}
          <button onClick={() => void handleDelete()} className="px-3 py-1.5 rounded-lg bg-red-50 text-red-600 text-xs font-semibold">Delete</button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`px-3.5 py-2 rounded-lg text-xs font-semibold ${tab === t ? 'bg-orange-500 text-white' : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'}`}>
            {t}
          </button>
        ))}
      </div>

      {tab === 'Overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500">Linked Cards &amp; VCards</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{cards.length}</p>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500">Card Views</p>
              <p className="text-2xl font-bold text-blue-600 mt-1">{totalViews.toLocaleString()}</p>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500">QR Scans</p>
              <p className="text-2xl font-bold text-orange-600 mt-1">{totalScans.toLocaleString()}</p>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500">Shares</p>
              <p className="text-2xl font-bold text-purple-600 mt-1">{totalShares.toLocaleString()}</p>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div><span className="text-gray-400">Business ID:</span> <span className="font-mono">#{business.id}</span></div>
            <div><span className="text-gray-400">Slug:</span> <span className="font-mono">{business.slug}</span></div>
            <div><span className="text-gray-400">Sector:</span> {business.sector || '—'}</div>
            <div><span className="text-gray-400">Category:</span> {business.category_name || '—'}</div>
            <div><span className="text-gray-400">Subcategory:</span> {business.sub_category || '—'}</div>
            <div><span className="text-gray-400">Phone:</span> {business.phone || '—'}</div>
            <div><span className="text-gray-400">Website:</span> {business.website || '—'}</div>
            <div><span className="text-gray-400">Address:</span> {business.address || business.locations?.[0]?.address || '—'}</div>
            <div><span className="text-gray-400">Created:</span> {new Date(business.created_at).toLocaleString()}</div>
          </div>
        </div>
      )}

      {tab === 'VCards & Cards' && (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          {cards.length === 0 ? (
            <p className="text-xs text-gray-500 py-8 text-center">No cards or VCards linked to this business yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                    <th className="py-2 px-2">Card #</th>
                    <th className="py-2 px-2">Title</th>
                    <th className="py-2 px-2">Type</th>
                    <th className="py-2 px-2">Status</th>
                    <th className="py-2 px-2">Views / Scans</th>
                  </tr>
                </thead>
                <tbody>
                  {cards.map((c) => (
                    <tr key={String(c.id)} className="border-b border-gray-50 dark:border-gray-700/50">
                      <td className="py-2 px-2 font-mono text-xs">{String(c.card_number || c.id)}</td>
                      <td className="py-2 px-2 font-medium">{String(c.title || c.name || 'Card')}</td>
                      <td className="py-2 px-2">{String(c.card_type || 'VCARD')}</td>
                      <td className="py-2 px-2">{String(c.status || 'active')}</td>
                      <td className="py-2 px-2">{Number(c.view_count || 0)} / {Number(c.scan_count || c.scans || 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'Membership & Plans' && (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Available Business Plans ({plans.length})</h2>
            <Link to="/admin/membership/pricing" className="text-xs text-orange-600 hover:underline">Manage Plans →</Link>
          </div>
          {plans.length === 0 ? (
            <p className="text-xs text-gray-500 py-6 text-center">No business plans configured in PostgreSQL.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {plans.map((p) => (
                <div key={p.id} className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/40 text-xs space-y-1">
                  <p className="font-bold text-gray-900 dark:text-white">{p.name}</p>
                  <p className="text-orange-600 font-semibold">{p.currency} {Number(p.variants?.[0]?.price ?? 0).toFixed(2)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'eCards' && (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Issued Business eCards ({ecards.length})</h2>
            <Link to="/admin/ecards" className="text-xs text-orange-600 hover:underline">Manage eCards →</Link>
          </div>
          {ecards.length === 0 ? (
            <p className="text-xs text-gray-500 py-6 text-center">No eCards issued by this business yet.</p>
          ) : (
            <div className="space-y-2">
              {ecards.map((v) => (
                <div key={v.id} className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/40 text-xs flex justify-between">
                  <div>
                    <p className="font-semibold">{v.title}</p>
                    <p className="text-xs font-mono text-gray-400">{v.code}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-orange-600">{v.currency} {Number(v.value).toFixed(2)}</p>
                    <p className="text-xs text-gray-500">{v.status}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'Activity' && (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          {logs.length === 0 ? (
            <p className="text-xs text-gray-500 py-8 text-center">No activity logs recorded.</p>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-gray-700">
              {logs.map((l) => (
                <div key={l.id} className="py-2.5 flex justify-between text-xs">
                  <div>
                    <p className="font-medium text-gray-900 dark:text-white">{l.action}</p>
                    <p className="text-xs text-gray-500">{l.description || '—'}</p>
                  </div>
                  <span className="text-xs text-gray-400">{new Date(l.created_at).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'Integrations' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-2">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Connected Ecosystem Platforms</h2>
            {integrations.map((i) => (
              <div key={i.key} className="p-2.5 rounded-lg bg-gray-50 dark:bg-gray-700/40 text-xs flex justify-between">
                <span className="font-medium">{i.name}</span>
                <span className="text-gray-500">{i.status}</span>
              </div>
            ))}
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-2">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Coming Soon Modules</h2>
            {comingSoon.map((m) => (
              <div key={m.key} className="p-2.5 rounded-lg bg-gray-50 dark:bg-gray-700/40 text-xs flex justify-between">
                <span className="font-medium">{m.title}</span>
                <span className="text-amber-600">{m.badge_text}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
