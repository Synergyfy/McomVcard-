import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import { adminService, type VoucherVendorAdmin } from '../../../services/admin'
import type { Business } from '../../../services/businessApi'
import type { ECardItem } from '../../../types'

type ECardTab = 'ecards' | 'vendors'

export default function ECardsPage() {
  const [tab, setTab] = useState<ECardTab>('ecards')
  const [ecards, setEcards] = useState<ECardItem[]>([])
  const [vendors, setVendors] = useState<VoucherVendorAdmin[]>([])
  const [businesses, setBusinesses] = useState<Business[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  const [showCreate, setShowCreate] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    title: '',
    description: '',
    code: '',
    value: '25',
    currency: 'GBP',
    minimum_spend: '0',
    business_id: '',
    assigned_to_user_id: '',
    recipient_email: '',
    open_claim: false,
    vendor_id: '',
    valid_from: '',
    expires_at: '',
    allowed_business_ids: '',
    allowed_product_ids: '',
    allowed_location_ids: '',
    allow_family_subcard: true,
    allow_friend_subcard: false,
  })

  const [vendorModal, setVendorModal] = useState(false)
  const [vendorName, setVendorName] = useState('')
  const [vendorDesc, setVendorDesc] = useState('')
  const [vendorWebsite, setVendorWebsite] = useState('')

  const loadData = async () => {
    setLoading(true)
    setError(null)
    try {
      const [voucherList, vendorsRes, bizRes] = await Promise.all([
        adminService.getECards(),
        adminService.getVoucherVendors(),
        adminService.getBusinesses({ page: 1, limit: 100 }),
      ])
      setEcards(Array.isArray(voucherList) ? voucherList : [])
      setVendors(Array.isArray(vendorsRes) ? vendorsRes : [])
      setBusinesses(Array.isArray(bizRes?.data) ? bizRes.data : [])
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to load eCards'
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [statusFilter])

  const parseCsvIds = (raw: string): string[] | undefined => {
    const ids = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    return ids.length > 0 ? ids : undefined
  }

  const handleCreateECard = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title.trim()) {
      toast.error('Title is required')
      return
    }
    setSaving(true)
    try {
      await adminService.createECard({
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        code: form.code.trim() || undefined,
        value: Number(form.value) || 0,
        currency: form.currency || 'GBP',
        minimum_spend: Number(form.minimum_spend) || 0,
        business_id: form.business_id || undefined,
        assigned_to_user_id: form.assigned_to_user_id.trim() || undefined,
        recipient_email: form.recipient_email.trim() || undefined,
        open_claim: form.open_claim || undefined,
        vendor_id: form.vendor_id || undefined,
        valid_from: form.valid_from || undefined,
        expires_at: form.expires_at || undefined,
        allowed_business_ids: parseCsvIds(form.allowed_business_ids),
        allowed_product_ids: parseCsvIds(form.allowed_product_ids),
        allowed_location_ids: parseCsvIds(form.allowed_location_ids),
        allow_family_subcard: form.allow_family_subcard,
        allow_friend_subcard: form.allow_friend_subcard,
      })
      toast.success('eCard created')
      setShowCreate(false)
      setForm({
        title: '',
        description: '',
        code: '',
        value: '25',
        currency: 'GBP',
        minimum_spend: '0',
        business_id: '',
        assigned_to_user_id: '',
        recipient_email: '',
        open_claim: false,
        vendor_id: '',
        valid_from: '',
        expires_at: '',
        allowed_business_ids: '',
        allowed_product_ids: '',
        allowed_location_ids: '',
        allow_family_subcard: true,
        allow_friend_subcard: false,
      })
      await loadData()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to create eCard'
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteECard = async (id: string) => {
    try {
      await adminService.deleteVoucher(id)
      toast.success('eCard removed')
      await loadData()
    } catch {
      toast.error('Failed to delete eCard')
    }
  }

  const copyClaimLink = async (card: ECardItem) => {
    const link = card.claim_url || (await adminService.getECardClaimLink(card.id))?.claim_url
    if (!link) {
      toast.error('No claim link is available for this eCard')
      return
    }
    try {
      await navigator.clipboard.writeText(link)
      toast.success('Claim link copied')
    } catch {
      toast.error('Could not copy claim link')
    }
  }

  const handleCreateVendor = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!vendorName.trim()) return
    try {
      await adminService.createVoucherVendor({
        name: vendorName.trim(),
        description: vendorDesc.trim() || undefined,
        website: vendorWebsite.trim() || undefined,
      })
      toast.success('Vendor created')
      setVendorModal(false)
      setVendorName('')
      setVendorDesc('')
      setVendorWebsite('')
      await loadData()
    } catch {
      toast.error('Failed to create vendor')
    }
  }

  const businessName = (bizId: string | null) => {
    if (!bizId) return 'Platform-wide'
    return businesses.find((b) => String(b.id) === String(bizId))?.name || `Business #${bizId}`
  }

  const visibleECards = ecards.filter((item) => {
    const status = String(item.status || '').toUpperCase()
    if (statusFilter === 'active' && !['AVAILABLE', 'ASSIGNED', 'PARTIALLY_REDEEMED'].includes(status)) return false
    if (statusFilter === 'used' && status !== 'REDEEMED') return false
    if (statusFilter === 'expired' && status !== 'EXPIRED') return false
    if (statusFilter === 'cancelled' && status !== 'CANCELLED') return false

    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      item.title.toLowerCase().includes(q) ||
      item.code.toLowerCase().includes(q) ||
      businessName(item.business_id).toLowerCase().includes(q) ||
      String(item.recipient_email || '').toLowerCase().includes(q)
    )
  })

  return (
    <div className="space-y-6">
      <Helmet><title>eCards &amp; Vouchers Administration - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">eCards &amp; Configurable Vouchers</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Issue configurable eCards with face value, minimum spend, validity dates, business/product/location restrictions, and Family/Friend subcard eligibility.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setVendorModal(true)}
            className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700"
          >
            + New Vendor
          </button>
          <button
            onClick={() => setShowCreate(true)}
            className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600"
          >
            + Issue eCard
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500">Total eCards</p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{ecards.length}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500">Active eCards</p>
          <p className="text-2xl font-bold text-green-600 mt-1">
            {ecards.filter((e) => !['CANCELLED', 'REDEEMED', 'EXPIRED'].includes(String(e.status || '').toUpperCase())).length}
          </p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500">Remaining Value</p>
          <p className="text-2xl font-bold text-orange-600 mt-1">
            £
            {ecards
              .filter((e) => !['CANCELLED', 'REDEEMED', 'EXPIRED'].includes(String(e.status || '').toUpperCase()))
              .reduce((s, e) => s + Number(e.remaining_balance ?? e.value ?? 0), 0)
              .toFixed(2)}
          </p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500">Configured Vendors</p>
          <p className="text-2xl font-bold text-blue-600 mt-1">{vendors.length}</p>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              onClick={() => setTab('ecards')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${tab === 'ecards' ? 'bg-orange-500 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'}`}
            >
              eCards ({ecards.length})
            </button>
            <button
              onClick={() => setTab('vendors')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${tab === 'vendors' ? 'bg-orange-500 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'}`}
            >
              Vendors ({vendors.length})
            </button>
          </div>
          {tab === 'ecards' && (
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, code, business..."
                className="border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              >
                <option value="">All Statuses</option>
                <option value="active">Active</option>
                <option value="used">Used</option>
                <option value="expired">Expired</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          )}
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading eCards...</div>
        ) : error ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-xs text-red-500">{error}</p>
            <button onClick={() => void loadData()} className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs">Retry</button>
          </div>
        ) : tab === 'ecards' ? (
          visibleECards.length === 0 ? (
            <div className="py-12 text-center text-xs text-gray-500">No eCards created yet. Click &ldquo;Issue eCard&rdquo; to create one.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                    <th className="py-2 px-2 font-medium">eCard</th>
                    <th className="py-2 px-2 font-medium">Issuer Business</th>
                    <th className="py-2 px-2 font-medium">Value / Balance</th>
                    <th className="py-2 px-2 font-medium">Min Spend</th>
                    <th className="py-2 px-2 font-medium">Subcard Rules</th>
                    <th className="py-2 px-2 font-medium">Restrictions</th>
                    <th className="py-2 px-2 font-medium">Status</th>
                    <th className="py-2 px-2 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleECards.map((card) => (
                    <tr key={card.id} className="border-b border-gray-50 dark:border-gray-700/50 hover:bg-gray-50 dark:hover:bg-gray-700/20">
                      <td className="py-2.5 px-2">
                        <p className="font-semibold text-gray-900 dark:text-white">{card.title}</p>
                        <p className="text-xs font-mono text-gray-400">{card.code}</p>
                        {card.recipient_email && (
                          <p className="text-xs text-gray-500 truncate max-w-[180px]">{card.recipient_email}</p>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-gray-700 dark:text-gray-300">
                        {businessName(card.business_id)}
                      </td>
                      <td className="py-2.5 px-2">
                        <p className="font-semibold text-gray-900 dark:text-white">{card.currency} {Number(card.value).toFixed(2)}</p>
                        <p className="text-xs text-gray-400">Rem: {card.currency} {Number(card.remaining_balance ?? card.value).toFixed(2)}</p>
                      </td>
                      <td className="py-2.5 px-2 text-gray-600 dark:text-gray-300">
                        {card.minimum_spend ? `${card.currency} ${Number(card.minimum_spend).toFixed(2)}` : 'None'}
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="flex flex-wrap gap-1">
                          {card.allow_family_subcard && <span className="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-500/10 text-blue-600 text-xs">Family</span>}
                          {card.allow_friend_subcard && <span className="px-1.5 py-0.5 rounded bg-purple-50 dark:bg-purple-500/10 text-purple-600 text-xs">Friend</span>}
                          {!card.allow_family_subcard && !card.allow_friend_subcard && <span className="text-xs text-gray-400">Primary only</span>}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-xs text-gray-500">
                        <p>Biz: {card.allowed_business_ids?.length || 0} · Prod: {card.allowed_product_ids?.length || 0} · Loc: {card.allowed_location_ids?.length || 0}</p>
                        <p>Expires: {card.expires_at ? new Date(card.expires_at).toLocaleDateString() : 'Never'}</p>
                      </td>
                      <td className="py-2.5 px-2">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          ['AVAILABLE', 'ASSIGNED', 'PARTIALLY_REDEEMED'].includes(String(card.status || '').toUpperCase())
                            ? 'bg-green-50 dark:bg-green-500/10 text-green-600'
                            : 'bg-gray-100 dark:bg-gray-700 text-gray-500'
                        }`}>
                          {card.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="flex flex-wrap gap-1">
                          {(card.status === 'AVAILABLE' || Boolean(card.recipient_email)) && (
                            <button
                              onClick={() => void copyClaimLink(card)}
                              className="px-2 py-1 rounded bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-100 text-xs font-medium"
                            >
                              Claim link
                            </button>
                          )}
                          <button
                            onClick={() => void handleDeleteECard(card.id)}
                            className="px-2 py-1 rounded bg-red-50 dark:bg-red-500/10 text-red-600 hover:bg-red-100 text-xs font-medium"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : vendors.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No eCard vendors configured yet.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {vendors.map((v) => (
              <div key={v.id} className="border border-gray-100 dark:border-gray-700 rounded-xl p-4 space-y-1">
                <p className="text-xs font-bold text-gray-900 dark:text-white">{v.name}</p>
                <p className="text-xs text-gray-500">{v.description || 'No description'}</p>
                <p className="text-xs text-orange-600 font-medium">{v.website || v.status}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto" onClick={() => setShowCreate(false)}>
          <form onSubmit={handleCreateECard} onClick={(e) => e.stopPropagation()} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 w-full max-w-xl p-5 space-y-3 my-8">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">Issue Configurable eCard</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-xs text-gray-500 mb-1">Title *</label>
                <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Custom Code (optional)</label>
                <input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="Auto-generated if blank" className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Face Value</label>
                <input type="number" step="0.01" min="0" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Minimum Spend</label>
                <input type="number" step="0.01" min="0" value={form.minimum_spend} onChange={(e) => setForm({ ...form, minimum_spend: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Issuer Business</label>
                <select value={form.business_id} onChange={(e) => setForm({ ...form, business_id: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white">
                  <option value="">Platform-wide</option>
                  {businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Recipient Email (optional)</label>
                <input type="email" value={form.recipient_email} onChange={(e) => setForm({ ...form, recipient_email: e.target.value })} placeholder="customer@email.com" className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Recipient User ID (advanced)</label>
                <input value={form.assigned_to_user_id} onChange={(e) => setForm({ ...form, assigned_to_user_id: e.target.value })} placeholder="Optional UUID" className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Valid From</label>
                <input type="date" value={form.valid_from} onChange={(e) => setForm({ ...form, valid_from: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Expires At</label>
                <input type="date" value={form.expires_at} onChange={(e) => setForm({ ...form, expires_at: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Allowed Business IDs (CSV)</label>
                <input value={form.allowed_business_ids} onChange={(e) => setForm({ ...form, allowed_business_ids: e.target.value })} placeholder="UUIDs comma-separated" className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Allowed Product IDs (CSV)</label>
                <input value={form.allowed_product_ids} onChange={(e) => setForm({ ...form, allowed_product_ids: e.target.value })} placeholder="Product IDs comma-separated" className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs pt-1">
              <label className="flex items-center gap-2 text-gray-700 dark:text-gray-300">
                <input type="checkbox" checked={form.open_claim} onChange={(e) => setForm({ ...form, open_claim: e.target.checked })} />
                Open claim link
              </label>
              <label className="flex items-center gap-2 text-gray-700 dark:text-gray-300">
                <input type="checkbox" checked={form.allow_family_subcard} onChange={(e) => setForm({ ...form, allow_family_subcard: e.target.checked })} />
                Usable by Family Subcards
              </label>
              <label className="flex items-center gap-2 text-gray-700 dark:text-gray-300">
                <input type="checkbox" checked={form.allow_friend_subcard} onChange={(e) => setForm({ ...form, allow_friend_subcard: e.target.checked })} />
                Usable by Friend Subcards
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-xs">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600 disabled:opacity-50">
                {saving ? 'Issuing...' : 'Create eCard'}
              </button>
            </div>
          </form>
        </div>
      )}

      {vendorModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setVendorModal(false)}>
          <form onSubmit={handleCreateVendor} onClick={(e) => e.stopPropagation()} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 w-full max-w-sm p-5 space-y-3">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">Create eCard Vendor</h3>
            <input required placeholder="Vendor name" value={vendorName} onChange={(e) => setVendorName(e.target.value)} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
            <input placeholder="Description" value={vendorDesc} onChange={(e) => setVendorDesc(e.target.value)} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
            <input placeholder="Website URL" value={vendorWebsite} onChange={(e) => setVendorWebsite(e.target.value)} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setVendorModal(false)} className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-xs">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-orange-500 text-white text-xs font-semibold">Save Vendor</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
