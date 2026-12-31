import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import { adminService } from '../../../services/admin'
import { qrToPng } from '../../../components/admin/QrCodeSvg'
import type { DynamicQrCodeItem } from '../../../types'

interface QrFormState {
  id?: string
  card_id: string
  title: string
  destination_type: 'VCARD' | 'BUSINESS_PROFILE' | 'OFFER' | 'CAMPAIGN'
  destination: string
  active_from: string
  active_until: string
  max_scans: string
  enable_social_share_on_scan: boolean
  share_title: string
  share_text: string
  content_heading: string
  content_body: string
  schedule_window: string
  is_active: boolean
}

const EMPTY_FORM: QrFormState = {
  card_id: '',
  title: '',
  destination_type: 'VCARD',
  destination: '',
  active_from: '',
  active_until: '',
  max_scans: '',
  enable_social_share_on_scan: false,
  share_title: '',
  share_text: '',
  content_heading: '',
  content_body: '',
  schedule_window: 'always',
  is_active: true,
}

export default function DynamicQRCodesPage() {
  const [codes, setCodes] = useState<DynamicQrCodeItem[]>([])
  const [cards, setCards] = useState<{ id: string; name?: string; title?: string; card_number?: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused'>('all')
  const [modalOpen, setModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState<QrFormState>(EMPTY_FORM)
  const [previewUrl, setPreviewUrl] = useState<{ title: string; png: string; link: string } | null>(null)

  const loadCodes = async () => {
    setLoading(true)
    setError(null)
    try {
      const [qrRes, cardsRes] = await Promise.all([
        adminService.getQrCodes({ search: search.trim() || undefined }),
        adminService.getVcards({ page: 1, limit: 100 }).catch(() => ({ data: [] })),
      ])
      setCodes(Array.isArray(qrRes) ? qrRes : [])
      const rawCards = Array.isArray(cardsRes?.data) ? cardsRes.data : Array.isArray(cardsRes) ? cardsRes : []
      setCards(rawCards as { id: string; name?: string; title?: string; card_number?: string }[])
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to load Dynamic QR codes'
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadCodes()
  }, [])

  const openCreate = () => {
    setForm({ ...EMPTY_FORM, card_id: cards[0]?.id || '' })
    setModalOpen(true)
  }

  const openEdit = (qr: DynamicQrCodeItem) => {
    const share = (qr.share_payload || {}) as Record<string, string>
    const content = (qr.content_payload || {}) as Record<string, string>
    const sched = (qr.schedule_rules || {}) as Record<string, string>
    const dt = (['VCARD', 'BUSINESS_PROFILE', 'OFFER', 'CAMPAIGN'].includes(qr.destination_type)
      ? qr.destination_type
      : 'VCARD') as QrFormState['destination_type']
    setForm({
      id: qr.id,
      card_id: qr.card_id,
      title: qr.title || '',
      destination_type: dt,
      destination: qr.destination || '',
      active_from: qr.active_from ? qr.active_from.slice(0, 16) : '',
      active_until: qr.active_until ? qr.active_until.slice(0, 16) : '',
      max_scans: qr.max_scans != null ? String(qr.max_scans) : '',
      enable_social_share_on_scan: Boolean(qr.enable_social_share_on_scan),
      share_title: share.title || '',
      share_text: share.text || '',
      content_heading: content.heading || '',
      content_body: content.body || '',
      schedule_window: sched.window || 'always',
      is_active: qr.is_active,
    })
    setModalOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.destination.trim()) {
      toast.error('Destination URL or path is required')
      return
    }
    if (!form.id && !form.card_id.trim()) {
      toast.error('Please select or enter a Card ID')
      return
    }
    setSaving(true)
    const commonPayload = {
      title: form.title.trim() || undefined,
      destination_type: form.destination_type,
      destination: form.destination.trim(),
      active_from: form.active_from ? new Date(form.active_from).toISOString() : null,
      active_until: form.active_until ? new Date(form.active_until).toISOString() : null,
      max_scans: form.max_scans ? Number(form.max_scans) : null,
      enable_social_share_on_scan: form.enable_social_share_on_scan,
      share_payload: form.enable_social_share_on_scan
        ? { title: form.share_title, text: form.share_text }
        : undefined,
      content_payload: (form.content_heading || form.content_body)
        ? { heading: form.content_heading, body: form.content_body }
        : undefined,
      schedule_rules: { window: form.schedule_window },
    }
    try {
      if (form.id) {
        await adminService.updateQrCode(form.id, {
          ...commonPayload,
          is_active: form.is_active,
        })
        toast.success('Dynamic QR updated')
      } else {
        await adminService.createQrCode({
          ...commonPayload,
          card_id: form.card_id.trim(),
        })
        toast.success('Dynamic QR created')
      }
      setModalOpen(false)
      await loadCodes()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to save Dynamic QR'
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (qr: DynamicQrCodeItem) => {
    try {
      await adminService.updateQrCode(qr.id, { is_active: !qr.is_active })
      toast.success(`QR code ${!qr.is_active ? 'activated' : 'paused'}`)
      await loadCodes()
    } catch {
      toast.error('Failed to update status')
    }
  }

  const handleDelete = async (qr: DynamicQrCodeItem) => {
    try {
      await adminService.deleteQrCode(qr.id)
      toast.success('Dynamic QR deleted')
      await loadCodes()
    } catch {
      toast.error('Failed to delete Dynamic QR')
    }
  }

  const showQrPreview = async (qr: DynamicQrCodeItem) => {
    const link = qr.url || `${window.location.origin}/qr/${qr.card?.slug || qr.id}`
    try {
      const png = await qrToPng(link, { fg: '#111827', bg: '#FFFFFF', style: 'rounded', scale: 10 })
      setPreviewUrl({ title: qr.title || qr.card?.name || qr.id, png, link })
    } catch {
      toast.error('Failed to render QR PNG')
    }
  }

  const filtered = codes.filter((c) => {
    if (statusFilter === 'active' && !c.is_active) return false
    if (statusFilter === 'paused' && c.is_active) return false
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      (c.title || '').toLowerCase().includes(q) ||
      (c.destination || '').toLowerCase().includes(q) ||
      (c.card?.slug || '').toLowerCase().includes(q)
    )
  })

  return (
    <div className="space-y-6">
      <Helmet><title>Dynamic QR Codes - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Dynamic QR Codes &amp; Content Scheduling</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Create &amp; manage dynamic QR codes with active periods, schedules, dynamic content payloads, and social-share-on-scan triggers.
          </p>
        </div>
        <button onClick={openCreate} className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600">
          + New Dynamic QR
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500">Total QR Codes</p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{codes.length}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500">Active</p>
          <p className="text-2xl font-bold text-green-600 mt-1">{codes.filter((c) => c.is_active).length}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500">Total Scans</p>
          <p className="text-2xl font-bold text-orange-600 mt-1">{codes.reduce((s, c) => s + (c.scans ?? c.card?.scans ?? 0), 0).toLocaleString()}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500">Social Share Enabled</p>
          <p className="text-2xl font-bold text-blue-600 mt-1">{codes.filter((c) => c.enable_social_share_on_scan).length}</p>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-4">
        <div className="flex flex-wrap gap-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, destination, card..."
            className="flex-1 min-w-[200px] border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
          />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'paused')} className="border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white">
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="paused">Paused Only</option>
          </select>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading dynamic QR codes...</div>
        ) : error ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-xs text-red-500">{error}</p>
            <button onClick={() => void loadCodes()} className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs">Retry</button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">No Dynamic QR codes found. Click &ldquo;New Dynamic QR&rdquo; to create one.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                  <th className="py-2 px-2">Label / Card</th>
                  <th className="py-2 px-2">Destination</th>
                  <th className="py-2 px-2">Active Period</th>
                  <th className="py-2 px-2">Social Share</th>
                  <th className="py-2 px-2">Scans</th>
                  <th className="py-2 px-2">Status</th>
                  <th className="py-2 px-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((qr) => (
                  <tr key={qr.id} className="border-b border-gray-50 dark:border-gray-700/50">
                    <td className="py-2.5 px-2">
                      <p className="font-semibold text-gray-900 dark:text-white">{qr.title || qr.card?.name || qr.id}</p>
                      <p className="text-xs font-mono text-gray-400">{qr.destination_type}</p>
                    </td>
                    <td className="py-2.5 px-2 max-w-[200px] truncate text-gray-600 dark:text-gray-300">
                      {qr.destination || qr.url}
                    </td>
                    <td className="py-2.5 px-2 text-xs text-gray-500">
                      {qr.active_from ? new Date(qr.active_from).toLocaleDateString() : 'Immediate'} → {qr.active_until ? new Date(qr.active_until).toLocaleDateString() : 'No expiry'}
                    </td>
                    <td className="py-2.5 px-2">
                      {qr.enable_social_share_on_scan ? (
                        <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-600 text-xs font-medium">Enabled</span>
                      ) : (
                        <span className="text-xs text-gray-400">Off</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 font-semibold">{qr.scans ?? qr.card?.scans ?? 0}{qr.max_scans ? ` / ${qr.max_scans}` : ''}</td>
                    <td className="py-2.5 px-2">
                      <button onClick={() => void toggleActive(qr)} className={`px-2 py-0.5 rounded-full text-xs font-semibold ${qr.is_active ? 'bg-green-50 text-green-600' : 'bg-gray-100 text-gray-500'}`}>
                        {qr.is_active ? 'Active' : 'Paused'}
                      </button>
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="flex gap-1.5">
                        <button onClick={() => void showQrPreview(qr)} className="px-2 py-1 rounded bg-gray-100 dark:bg-gray-700 text-xs">QR</button>
                        <button onClick={() => openEdit(qr)} className="px-2 py-1 rounded bg-orange-50 text-orange-600 text-xs">Edit</button>
                        <button onClick={() => void handleDelete(qr)} className="px-2 py-1 rounded bg-red-50 text-red-600 text-xs">Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto" onClick={() => setModalOpen(false)}>
          <form onSubmit={handleSave} onClick={(e) => e.stopPropagation()} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 w-full max-w-lg p-5 space-y-3 text-xs my-8">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">{form.id ? 'Edit Dynamic QR Code' : 'Create Dynamic QR Code'}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-gray-500 mb-1">Linked Card *</label>
                {cards.length > 0 ? (
                  <select required value={form.card_id} onChange={(e) => setForm({ ...form, card_id: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white">
                    <option value="">Select card...</option>
                    {cards.map((c) => <option key={c.id} value={c.id}>{c.name || c.title || c.card_number || c.id}</option>)}
                  </select>
                ) : (
                  <input required value={form.card_id} onChange={(e) => setForm({ ...form, card_id: e.target.value })} placeholder="Card UUID" className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
                )}
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Title</label>
                <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Summer Offer QR" className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Destination Type</label>
                <select value={form.destination_type} onChange={(e) => setForm({ ...form, destination_type: e.target.value as QrFormState['destination_type'] })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white">
                  <option value="VCARD">VCARD</option>
                  <option value="BUSINESS_PROFILE">BUSINESS_PROFILE</option>
                  <option value="OFFER">OFFER</option>
                  <option value="CAMPAIGN">CAMPAIGN</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Destination URL / Slug *</label>
                <input required value={form.destination} onChange={(e) => setForm({ ...form, destination: e.target.value })} placeholder="https://..." className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Active From</label>
                <input type="datetime-local" value={form.active_from} onChange={(e) => setForm({ ...form, active_from: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Active Until</label>
                <input type="datetime-local" value={form.active_until} onChange={(e) => setForm({ ...form, active_until: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Max Scans (optional)</label>
                <input type="number" min="1" value={form.max_scans} onChange={(e) => setForm({ ...form, max_scans: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Schedule Window</label>
                <select value={form.schedule_window} onChange={(e) => setForm({ ...form, schedule_window: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white">
                  <option value="always">Always Active</option>
                  <option value="weekdays">Weekdays Only</option>
                  <option value="weekends">Weekends Only</option>
                  <option value="campaign">Campaign Period</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-gray-500 mb-1">Dynamic Content Heading (optional)</label>
                <input value={form.content_heading} onChange={(e) => setForm({ ...form, content_heading: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-gray-500 mb-1">Dynamic Content Body (optional)</label>
                <textarea rows={2} value={form.content_body} onChange={(e) => setForm({ ...form, content_body: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
            </div>

            <label className="flex items-center gap-2 text-gray-700 dark:text-gray-200">
              <input type="checkbox" checked={form.enable_social_share_on_scan} onChange={(e) => setForm({ ...form, enable_social_share_on_scan: e.target.checked })} />
              Trigger Social Share prompt on scan
            </label>

            {form.enable_social_share_on_scan && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input placeholder="Share title" value={form.share_title} onChange={(e) => setForm({ ...form, share_title: e.target.value })} className="border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
                <input placeholder="Share message text" value={form.share_text} onChange={(e) => setForm({ ...form, share_text: e.target.value })} className="border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
            )}

            <label className="flex items-center gap-2 text-gray-700 dark:text-gray-200">
              <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
              Active immediately
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-3.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-1.5 rounded-lg bg-orange-500 text-white font-semibold disabled:opacity-50">
                {saving ? 'Saving...' : 'Save QR Code'}
              </button>
            </div>
          </form>
        </div>
      )}

      {previewUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setPreviewUrl(null)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-5 w-full max-w-xs text-center space-y-3">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">{previewUrl.title}</h3>
            <img src={previewUrl.png} alt="QR Code" className="w-48 h-48 mx-auto rounded-lg border" />
            <p className="text-xs font-mono text-gray-500 break-all">{previewUrl.link}</p>
            <div className="flex justify-center gap-2">
              <a href={previewUrl.png} download={`${previewUrl.title}.png`} className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs font-semibold">Download PNG</a>
              <button onClick={() => setPreviewUrl(null)} className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-xs">Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
