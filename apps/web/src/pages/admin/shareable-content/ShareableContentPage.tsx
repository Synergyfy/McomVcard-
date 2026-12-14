import { useEffect, useMemo, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import {
  adminService,
  type ShareableContentPayload,
} from '../../../services/admin'
import type { ShareableContentItem, ShareableContentType } from '../../../types'

const CONTENT_TYPES: { value: ShareableContentType; label: string }[] = [
  { value: 'offer', label: 'Offer' },
  { value: 'event', label: 'Event' },
  { value: 'product', label: 'Product' },
  { value: 'business', label: 'Business' },
  { value: 'local_story', label: 'Local story' },
]

interface BusinessOption {
  id: string
  name: string
}

const EMPTY_FORM = {
  business_id: '',
  content_type: 'offer' as ShareableContentType,
  title: '',
  summary: '',
  media_url: '',
  target_url: '',
  active_from: '',
  active_until: '',
  is_active: true,
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString()
}

export default function ShareableContentPage() {
  const [items, setItems] = useState<ShareableContentItem[]>([])
  const [businesses, setBusinesses] = useState<BusinessOption[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<'all' | ShareableContentType>('all')
  const [showInactive, setShowInactive] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState({ ...EMPTY_FORM })

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const [content, businessResult] = await Promise.all([
        adminService.listShareableContent({ include_inactive: true }),
        adminService.getBusinesses({ page: 1, limit: 100 }).catch(() => ({ data: [] })),
      ])
      setItems(Array.isArray(content) ? content : [])
      setBusinesses(
        (businessResult?.data ?? [])
          .map((business: any) => ({ id: String(business.id), name: String(business.name || business.id) }))
          .sort((a: BusinessOption, b: BusinessOption) => a.name.localeCompare(b.name)),
      )
    } catch {
      setError('Could not load shareable content')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [])

  const visible = useMemo(
    () => items.filter((item) => (filter === 'all' || item.content_type === filter) && (showInactive || item.is_active)),
    [items, filter, showInactive],
  )

  const stats = useMemo(() => ({
    total: items.length,
    active: items.filter((item) => item.is_active).length,
    expiringSoon: items.filter((item) => {
      if (!item.active_until) return false
      const until = new Date(item.active_until).getTime()
      return Number.isFinite(until) && until > Date.now() && until <= Date.now() + 7 * 86400_000
    }).length,
  }), [items])

  const openCreate = () => {
    setEditingId(null)
    setForm({ ...EMPTY_FORM })
    setFormOpen(true)
  }

  const openEdit = (item: ShareableContentItem) => {
    setEditingId(item.id)
    setForm({
      business_id: item.business_id ?? '',
      content_type: item.content_type,
      title: item.title,
      summary: item.summary ?? '',
      media_url: item.media_url ?? '',
      target_url: item.target_url ?? '',
      active_from: item.active_from ? item.active_from.slice(0, 16) : '',
      active_until: item.active_until ? item.active_until.slice(0, 16) : '',
      is_active: item.is_active,
    })
    setFormOpen(true)
  }

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (saving) return
    if (!form.title.trim()) {
      toast.error('Enter a title')
      return
    }
    setSaving(true)
    try {
      const payload: ShareableContentPayload = {
        ...(form.business_id ? { business_id: form.business_id } : {}),
        content_type: form.content_type,
        title: form.title.trim(),
        summary: form.summary.trim() || undefined,
        media_url: form.media_url.trim() || undefined,
        target_url: form.target_url.trim() || undefined,
        active_from: form.active_from ? new Date(form.active_from).toISOString() : null,
        active_until: form.active_until ? new Date(form.active_until).toISOString() : null,
        is_active: form.is_active,
      }
      if (editingId) {
        await adminService.updateShareableContent(editingId, payload)
        toast.success('Shareable content updated')
      } else {
        await adminService.createShareableContent(payload)
        toast.success('Shareable content published')
      }
      setFormOpen(false)
      await load()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not save shareable content')
    } finally {
      setSaving(false)
    }
  }

  const toggle = async (item: ShareableContentItem) => {
    try {
      await adminService.updateShareableContent(item.id, { is_active: !item.is_active })
      setItems((prev) => prev.map((entry) => entry.id === item.id ? { ...entry, is_active: !item.is_active } : entry))
      toast.success(item.is_active ? 'Content hidden from consumers' : 'Content published to consumers')
    } catch {
      toast.error('Could not update visibility')
    }
  }

  const remove = async (item: ShareableContentItem) => {
    if (!window.confirm(`Delete “${item.title}”? This cannot be undone.`)) return
    try {
      await adminService.deleteShareableContent(item.id)
      setItems((prev) => prev.filter((entry) => entry.id !== item.id))
      toast.success('Shareable content deleted')
    } catch {
      toast.error('Could not delete shareable content')
    }
  }

  return (
    <div className="space-y-6">
      <Helmet><title>Shareable Content - Admin - MCOMVCard</title></Helmet>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Shareable Content</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Business, event, product, offer and local-story content that consumers can share from their VCards.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-600"
        >
          + New Shareable Story
        </button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat label="Total" value={stats.total} />
        <Stat label="Active" value={stats.active} accent="text-emerald-600" />
        <Stat label="Expiring in 7 days" value={stats.expiringSoon} accent="text-amber-600" />
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-gray-200 bg-white p-3 dark:border-gray-800 dark:bg-gray-900">
        <select
          value={filter}
          onChange={(event) => setFilter(event.target.value as 'all' | ShareableContentType)}
          aria-label="Filter by content type"
          className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
        >
          <option value="all">All types</option>
          {CONTENT_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
        </select>
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-gray-600 dark:text-gray-300">
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(event) => setShowInactive(event.target.checked)}
            className="h-4 w-4 rounded border-gray-300"
          />
          Show inactive
        </label>
        <button
          type="button"
          onClick={() => void load()}
          className="ml-auto rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 dark:border-gray-700 dark:text-gray-200"
        >
          Refresh
        </button>
      </div>

      {error && <p className="rounded-xl bg-red-50 p-4 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}

      {loading ? (
        <p className="rounded-2xl border border-gray-200 bg-white p-10 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-gray-900">Loading shareable content…</p>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center dark:border-gray-800 dark:bg-gray-900">
          <p className="text-sm font-semibold text-gray-900 dark:text-white">No shareable content yet</p>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            Publish an offer, event or local story so consumers can share it from their VCard.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-left text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                  <th className="px-4 py-3 font-semibold">Story</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Business</th>
                  <th className="px-4 py-3 font-semibold">Active window</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {visible.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-gray-900 dark:text-white">{item.title}</p>
                      {item.summary && <p className="mt-0.5 line-clamp-2 text-xs text-gray-500 dark:text-gray-400">{item.summary}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-bold capitalize text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">
                        {item.content_type.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600 dark:text-gray-300">
                      {businesses.find((business) => business.id === item.business_id)?.name || (item.business_id ? item.business_id.slice(0, 8) : 'Platform-wide')}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600 dark:text-gray-300">
                      <p>{formatDate(item.active_from)}</p>
                      <p className="text-gray-400">to {formatDate(item.active_until)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-bold uppercase ${item.is_active ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'}`}>
                        {item.is_active ? 'Active' : 'Hidden'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => openEdit(item)} className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold text-gray-700 dark:border-gray-700 dark:text-gray-200">Edit</button>
                        <button type="button" onClick={() => void toggle(item)} className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold text-gray-700 dark:border-gray-700 dark:text-gray-200">{item.is_active ? 'Hide' : 'Publish'}</button>
                        <button type="button" onClick={() => void remove(item)} className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 dark:border-red-900/50 dark:text-red-300">Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setFormOpen(false)}>
          <form onSubmit={save} onClick={(event) => event.stopPropagation()} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
            <h2 className="text-base font-bold text-gray-900 dark:text-white">{editingId ? 'Edit shareable content' : 'Publish shareable content'}</h2>
            <div className="mt-4 space-y-3">
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300">
                Business (optional)
                <select
                  value={form.business_id}
                  onChange={(event) => setForm({ ...form, business_id: event.target.value })}
                  className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                >
                  <option value="">Platform-wide</option>
                  {businesses.map((business) => <option key={business.id} value={business.id}>{business.name}</option>)}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300">
                  Type
                  <select
                    value={form.content_type}
                    onChange={(event) => setForm({ ...form, content_type: event.target.value as ShareableContentType })}
                    className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  >
                    {CONTENT_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
                  </select>
                </label>
                <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300">
                  Status
                  <select
                    value={form.is_active ? 'active' : 'hidden'}
                    onChange={(event) => setForm({ ...form, is_active: event.target.value === 'active' })}
                    className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  >
                    <option value="active">Active</option>
                    <option value="hidden">Hidden</option>
                  </select>
                </label>
              </div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300">
                Title
                <input
                  required
                  value={form.title}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                  className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                />
              </label>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300">
                Summary
                <textarea
                  rows={3}
                  value={form.summary}
                  onChange={(event) => setForm({ ...form, summary: event.target.value })}
                  className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                />
              </label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300">
                  Media URL
                  <input
                    value={form.media_url}
                    onChange={(event) => setForm({ ...form, media_url: event.target.value })}
                    placeholder="https://…"
                    className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  />
                </label>
                <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300">
                  Target URL
                  <input
                    value={form.target_url}
                    onChange={(event) => setForm({ ...form, target_url: event.target.value })}
                    placeholder="https://…"
                    className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300">
                  Active from
                  <input
                    type="datetime-local"
                    value={form.active_from}
                    onChange={(event) => setForm({ ...form, active_from: event.target.value })}
                    className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  />
                </label>
                <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300">
                  Active until
                  <input
                    type="datetime-local"
                    value={form.active_until}
                    onChange={(event) => setForm({ ...form, active_until: event.target.value })}
                    className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  />
                </label>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 dark:border-gray-700 dark:text-gray-200">Cancel</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Saving…' : editingId ? 'Save changes' : 'Publish'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

function Stat({ label, value, accent = 'text-gray-900 dark:text-white' }: { label: string; value: number; accent?: string }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
      <p className="text-xs text-gray-500 dark:text-gray-400">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${accent}`}>{value}</p>
    </div>
  )
}
