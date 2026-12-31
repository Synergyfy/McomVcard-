import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import {
  businessService,
  type Business,
  type CreateQrCodePayload,
  type QrCodeItem,
  type VCard,
} from '../../services/businessApi'
import { publicCardUrl } from '../../services/publicUrls'
import BottomSheet from '../../components/business/primitives/BottomSheet'
import PageHeader from '../../components/business/primitives/PageHeader'
import QrImage from '../../components/common/QrImage'
import { useCapabilities } from '../../hooks/useCapabilities'

const WEEKDAYS = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 0, label: 'Sun' },
]

function toDatetimeLocal(iso?: string | null): string {
  if (!iso) return ''
  try {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
  } catch {
    return ''
  }
}

export default function DynamicQrPage() {
  const { can } = useCapabilities()
  const [qrCodes, setQrCodes] = useState<QrCodeItem[]>([])
  const [cards, setCards] = useState<VCard[]>([])
  const [business, setBusiness] = useState<Business | null>(null)
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<QrCodeItem | null>(null)
  const [saving, setSaving] = useState(false)

  // Form state
  const [cardId, setCardId] = useState('')
  const [title, setTitle] = useState('')
  const [destinationType, setDestinationType] = useState<'VCARD' | 'BUSINESS_PROFILE' | 'OFFER' | 'CAMPAIGN'>('VCARD')
  const [destination, setDestination] = useState('')
  const [headline, setHeadline] = useState('')
  const [description, setDescription] = useState('')
  const [ctaLabel, setCtaLabel] = useState('')
  const [activeFrom, setActiveFrom] = useState('')
  const [activeUntil, setActiveUntil] = useState('')
  const [maxScans, setMaxScans] = useState('')
  const [scheduleDays, setScheduleDays] = useState<number[]>([])
  const [startTime, setStartTime] = useState('')
  const [endTime, setEndTime] = useState('')
  const [enableSocialShare, setEnableSocialShare] = useState(false)
  const [shareTitle, setShareTitle] = useState('')
  const [shareMessage, setShareMessage] = useState('')

  const loadData = async () => {
    setLoading(true)
    try {
      const [qrs, businesses] = await Promise.all([
        businessService.getQrCodes(),
        businessService.getMyBusinesses(),
      ])
      const biz = businesses[0] ?? null
      setBusiness(biz)
      setQrCodes(qrs)
      const bizCards = biz
        ? await businessService.getVCardsByBusiness(biz.id)
        : await businessService.getMyVCards()
      setCards(bizCards)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const openCreate = () => {
    const firstCard = cards[0]
    setEditing(null)
    setCardId(firstCard?.id ?? '')
    setTitle('')
    setDestinationType('VCARD')
    setDestination(firstCard ? publicCardUrl(firstCard.url_slug || firstCard.slug) : '')
    setHeadline('')
    setDescription('')
    setCtaLabel('')
    setActiveFrom('')
    setActiveUntil('')
    setMaxScans('')
    setScheduleDays([])
    setStartTime('')
    setEndTime('')
    setEnableSocialShare(false)
    setShareTitle('')
    setShareMessage('')
    setModalOpen(true)
  }

  const openEdit = (qr: QrCodeItem) => {
    setEditing(qr)
    setCardId(qr.card_id)
    setTitle(qr.title ?? '')
    setDestinationType((qr.destination_type as 'VCARD' | 'BUSINESS_PROFILE' | 'OFFER' | 'CAMPAIGN') || 'VCARD')
    setDestination(qr.destination)
    const cp = (qr.content_payload ?? {}) as Record<string, unknown>
    setHeadline(String(cp.headline ?? cp.title ?? ''))
    setDescription(String(cp.description ?? ''))
    setCtaLabel(String(cp.cta_label ?? ''))
    setActiveFrom(toDatetimeLocal(qr.active_from))
    setActiveUntil(toDatetimeLocal(qr.active_until))
    setMaxScans(qr.max_scans !== null && qr.max_scans !== undefined ? String(qr.max_scans) : '')
    const sr = (qr.schedule_rules ?? {}) as Record<string, unknown>
    setScheduleDays(Array.isArray(sr.days) ? sr.days.map(Number).filter(Number.isFinite) : [])
    setStartTime(String(sr.start_time ?? ''))
    setEndTime(String(sr.end_time ?? ''))
    setEnableSocialShare(Boolean(qr.enable_social_share_on_scan))
    const sp = (qr.share_payload ?? {}) as Record<string, unknown>
    setShareTitle(String(sp.title ?? ''))
    setShareMessage(String(sp.message ?? ''))
    setModalOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editing && !cardId) {
      toast.error('Select a card or VCard first')
      return
    }
    if (!destination.trim()) {
      toast.error('Destination URL is required')
      return
    }

    const contentPayload: Record<string, unknown> = {}
    if (headline.trim()) contentPayload.headline = headline.trim()
    if (description.trim()) contentPayload.description = description.trim()
    if (ctaLabel.trim()) contentPayload.cta_label = ctaLabel.trim()

    const scheduleRules: Record<string, unknown> = {}
    if (scheduleDays.length > 0) scheduleRules.days = scheduleDays
    if (startTime && endTime) {
      scheduleRules.start_time = startTime
      scheduleRules.end_time = endTime
    }

    const sharePayload: Record<string, unknown> = {}
    if (shareTitle.trim()) sharePayload.title = shareTitle.trim()
    if (shareMessage.trim()) sharePayload.message = shareMessage.trim()

    const parsedMaxScans = maxScans.trim() ? Number(maxScans.trim()) : null
    if (parsedMaxScans !== null && (!Number.isInteger(parsedMaxScans) || parsedMaxScans < 1)) {
      toast.error('Max scans must be a whole number >= 1')
      return
    }

    setSaving(true)
    try {
      if (editing) {
        const updated = await businessService.updateQrCode(editing.id, {
          business_id: business?.id ?? null,
          title: title.trim() || null,
          destination_type: destinationType,
          destination: destination.trim(),
          content_payload: contentPayload,
          active_from: activeFrom ? new Date(activeFrom).toISOString() : null,
          active_until: activeUntil ? new Date(activeUntil).toISOString() : null,
          schedule_rules: scheduleRules,
          enable_social_share_on_scan: enableSocialShare,
          share_payload: sharePayload,
          max_scans: parsedMaxScans,
        })
        if (!updated) {
          toast.error('Could not update dynamic QR code')
          return
        }
        toast.success('Dynamic QR updated')
      } else {
        const payload: CreateQrCodePayload = {
          card_id: cardId,
          business_id: business?.id,
          title: title.trim() || undefined,
          destination_type: destinationType,
          destination: destination.trim(),
          content_payload: Object.keys(contentPayload).length ? contentPayload : undefined,
          active_from: activeFrom ? new Date(activeFrom).toISOString() : null,
          active_until: activeUntil ? new Date(activeUntil).toISOString() : null,
          schedule_rules: Object.keys(scheduleRules).length ? scheduleRules : undefined,
          enable_social_share_on_scan: enableSocialShare,
          share_payload: Object.keys(sharePayload).length ? sharePayload : undefined,
          max_scans: parsedMaxScans,
        }
        const created = await businessService.createQrCode(payload)
        if (!created) {
          toast.error('Could not create dynamic QR code')
          return
        }
        toast.success('Dynamic QR created')
      }
      setModalOpen(false)
      loadData()
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (qr: QrCodeItem) => {
    const updated = await businessService.updateQrCode(qr.id, { is_active: !qr.is_active })
    if (!updated) {
      toast.error('Could not update QR status')
      return
    }
    setQrCodes((prev) => prev.map((item) => (item.id === qr.id ? { ...item, is_active: !qr.is_active } : item)))
    toast.success(`QR ${!qr.is_active ? 'activated' : 'paused'}`)
  }

  const handleDelete = async (qr: QrCodeItem) => {
    const ok = await businessService.deleteQrCode(qr.id)
    if (!ok) {
      toast.error('Could not delete QR code')
      return
    }
    setQrCodes((prev) => prev.filter((item) => item.id !== qr.id))
    toast.success('Dynamic QR deleted')
  }

  const toggleDay = (day: number) => {
    setScheduleDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]))
  }

  return (
    <div className="space-y-6">
      <Helmet><title>Dynamic QR Manager - Business - MCOMVCard</title></Helmet>

      <PageHeader
        title="Dynamic QR Manager"
        subtitle="Route scans by schedule, campaign payload, scan caps, and social share prompts"
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              to="/b/vcards"
              className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
            >
              Back to VCards
            </Link>
              <button
              type="button"
              onClick={openCreate}
              disabled={!can('customQrCodes') || cards.length === 0}
              className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600 disabled:opacity-50"
            >
              + New Dynamic QR
            </button>
          </div>
        }
      />

      {loading ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-10 text-center text-sm text-gray-400">
          Loading your dynamic QR codes...
        </div>
      ) : qrCodes.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-gray-900 dark:text-white">No dynamic QR codes yet</p>
          <p className="text-xs text-gray-500 dark:text-gray-400 max-w-md mx-auto">
            Create dynamic QR codes whose destination, schedule, rich scan card, and social share prompt can be updated anytime without reprinting.
          </p>
          <button
            type="button"
            onClick={openCreate}
            disabled={!can('customQrCodes') || cards.length === 0}
            className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600 disabled:opacity-50"
          >
            Create First Dynamic QR
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {qrCodes.map((qr) => {
            const resolveUrl = qr.url || `${window.location.origin}/qr/${qr.id}`
            return (
              <div
                key={qr.id}
                className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row gap-4"
              >
                <div className="shrink-0 flex flex-col items-center gap-2">
                  <div className="p-2 bg-white rounded-xl border border-gray-100">
                    <QrImage value={resolveUrl} size={112} alt={`QR code for ${qr.title || qr.destination}`} />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(resolveUrl)
                      toast.success('QR resolve link copied')
                    }}
                    className="text-xs font-semibold text-orange-600 hover:underline"
                  >
                    Copy /qr Link
                  </button>
                </div>

                <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="text-sm font-bold text-gray-900 dark:text-white truncate">
                          {qr.title || `${qr.destination_type} QR`}
                        </h2>
                        <span className="inline-block text-xs font-semibold uppercase tracking-wide text-orange-600">
                          {qr.destination_type}
                        </span>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        qr.is_active
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                          : 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-300'
                      }`}>
                        {qr.is_active ? 'Active' : 'Paused'}
                      </span>
                    </div>

                    <p className="text-xs text-gray-600 dark:text-gray-300 break-all">{qr.destination}</p>

                    <div className="flex flex-wrap gap-2 text-xs text-gray-500 dark:text-gray-400">
                      <span>Scans: {qr.scans ?? 0}{qr.max_scans ? ` / ${qr.max_scans}` : ''}</span>
                      {qr.enable_social_share_on_scan && (
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300">
                          Social share on scan
                        </span>
                      )}
                      {(qr.active_from || qr.active_until) && (
                        <span>
                          Window: {qr.active_from ? new Date(qr.active_from).toLocaleDateString() : 'Now'} →{' '}
                          {qr.active_until ? new Date(qr.active_until).toLocaleDateString() : 'Ongoing'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-100 dark:border-gray-700">
                    <button
                      type="button"
                      onClick={() => openEdit(qr)}
                      className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleActive(qr)}
                      className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-semibold text-gray-700 dark:text-gray-200"
                    >
                      {qr.is_active ? 'Pause' : 'Activate'}
                    </button>
                    <a
                      href={resolveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-semibold text-gray-700 dark:text-gray-200"
                    >
                      Test
                    </a>
                    <button
                      type="button"
                      onClick={() => handleDelete(qr)}
                      className="px-3 py-1.5 rounded-lg border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <BottomSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Dynamic QR' : 'Create Dynamic QR'}
      >
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
          Configure destination, scan caps, schedule, and social share prompt
        </p>
        <form onSubmit={handleSave} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
          {!editing && (
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Target Card / VCard</label>
              <select
                value={cardId}
                onChange={(e) => {
                  const nextId = e.target.value
                  setCardId(nextId)
                  const selected = cards.find((c) => c.id === nextId)
                  if (selected && !destination) {
                    setDestination(publicCardUrl(selected.url_slug || selected.slug))
                  }
                }}
                required
                className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
              >
                <option value="">Select card...</option>
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name || c.slug} ({c.type})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">QR Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Storefront Table Stand"
                className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Destination Type</label>
              <select
                value={destinationType}
                onChange={(e) => setDestinationType(e.target.value as 'VCARD' | 'BUSINESS_PROFILE' | 'OFFER' | 'CAMPAIGN')}
                className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
              >
                <option value="VCARD">VCard</option>
                <option value="BUSINESS_PROFILE">Business Profile</option>
                <option value="OFFER">Offer</option>
                <option value="CAMPAIGN">Campaign</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Destination URL / Path</label>
            <input
              type="text"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="https://... or /c/your-slug"
              required
              className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
            />
          </div>

          <div className="rounded-xl border border-gray-100 dark:border-gray-700 p-3 space-y-2.5">
            <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">Scan Landing Content (optional)</p>
            <input
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="Headline shown when scanned"
              className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
            />
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short promo / offer details"
              className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
            />
            <input
              type="text"
              value={ctaLabel}
              onChange={(e) => setCtaLabel(e.target.value)}
              placeholder="Button label (e.g. Open Offer)"
              className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Active From</label>
              <input
                type="datetime-local"
                value={activeFrom}
                onChange={(e) => setActiveFrom(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Active Until</label>
              <input
                type="datetime-local"
                value={activeUntil}
                onChange={(e) => setActiveUntil(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Max Scans Cap</label>
              <input
                type="number"
                min="1"
                value={maxScans}
                onChange={(e) => setMaxScans(e.target.value)}
                placeholder="Unlimited"
                className="w-full px-2.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
              />
            </div>
          </div>

          <div className="rounded-xl border border-gray-100 dark:border-gray-700 p-3 space-y-2.5">
            <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">Weekly Schedule Rules (optional)</p>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((d) => (
                <button
                  key={d.value}
                  type="button"
                  onClick={() => toggleDay(d.value)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                    scheduleDays.includes(d.value)
                      ? 'bg-orange-500 text-white'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="time"
                aria-label="Schedule start time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
              />
              <input
                type="time"
                aria-label="Schedule end time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
              />
            </div>
          </div>

          <div className="rounded-xl border border-gray-100 dark:border-gray-700 p-3 space-y-2.5">
            <label className="flex items-center gap-2 text-xs font-semibold text-gray-800 dark:text-gray-200">
              <input
                type="checkbox"
                checked={enableSocialShare}
                onChange={(e) => setEnableSocialShare(e.target.checked)}
                className="rounded border-gray-300 text-orange-500"
              />
              Enable Social Share Prompt on Scan
            </label>
            {enableSocialShare && (
              <div className="space-y-2">
                <input
                  type="text"
                  value={shareTitle}
                  onChange={(e) => setShareTitle(e.target.value)}
                  placeholder="Share prompt title"
                  className="w-full px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
                />
                <input
                  type="text"
                  value={shareMessage}
                  onChange={(e) => setShareMessage(e.target.value)}
                  placeholder="Default share message"
                  className="w-full px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600 disabled:opacity-50"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Dynamic QR'}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  )
}
