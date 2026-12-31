import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import {
  businessService,
  type Business,
  type BusinessService as BizServiceItem,
} from '../../services/businessApi'
import type { ShareableContentItem, ShareableContentType } from '../../types'
import BottomSheet from '../../components/business/primitives/BottomSheet'
import PageHeader from '../../components/business/primitives/PageHeader'

type CatalogTab = 'shareables' | 'services' | 'products' | 'events'

const CONTENT_TYPES: { value: ShareableContentType; label: string }[] = [
  { value: 'business', label: 'Business Spotlight' },
  { value: 'offer', label: 'Offer / Deal' },
  { value: 'product', label: 'Product Highlight' },
  { value: 'event', label: 'Event' },
  { value: 'local_story', label: 'Local Story' },
]

export default function BusinessCatalogPage() {
  const [tab, setTab] = useState<CatalogTab>('shareables')
  const [business, setBusiness] = useState<Business | null>(null)
  const [shareables, setShareables] = useState<ShareableContentItem[]>([])
  const [services, setServices] = useState<BizServiceItem[]>([])
  const [products, setProducts] = useState<Record<string, unknown>[]>([])
  const [events, setEvents] = useState<Record<string, unknown>[]>([])
  const [loading, setLoading] = useState(true)

  // Shareable modal
  const [shareModalOpen, setShareModalOpen] = useState(false)
  const [contentType, setContentType] = useState<ShareableContentType>('offer')
  const [shareTitle, setShareTitle] = useState('')
  const [shareSummary, setShareSummary] = useState('')
  const [shareTargetUrl, setShareTargetUrl] = useState('')
  const [saving, setSaving] = useState(false)

  // Service form
  const [serviceModalOpen, setServiceModalOpen] = useState(false)
  const [svcName, setSvcName] = useState('')
  const [svcDesc, setSvcDesc] = useState('')
  const [svcPrice, setSvcPrice] = useState('')
  const [svcDuration, setSvcDuration] = useState('30')

  const loadData = async () => {
    setLoading(true)
    try {
      const businesses = await businessService.getMyBusinesses()
      const biz = businesses[0] ?? null
      setBusiness(biz)
      const [content, svcs, prods, evts] = await Promise.all([
        businessService.listShareableContent({
          business_id: biz?.id,
          include_inactive: true,
        }),
        biz ? businessService.getServices(biz.id) : Promise.resolve([]),
        biz ? businessService.getProducts(biz.id) : Promise.resolve([]),
        biz ? businessService.getEvents(biz.id) : Promise.resolve([]),
      ])
      setShareables(content)
      setServices(svcs)
      setProducts(Array.isArray(prods) ? (prods as Record<string, unknown>[]) : [])
      setEvents(Array.isArray(evts) ? (evts as Record<string, unknown>[]) : [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleCreateShareable = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!shareTitle.trim()) {
      toast.error('Enter a title')
      return
    }
    setSaving(true)
    try {
      const created = await businessService.createShareableContent({
        business_id: business?.id,
        content_type: contentType,
        title: shareTitle.trim(),
        summary: shareSummary.trim() || undefined,
        target_url: shareTargetUrl.trim() || undefined,
        is_active: true,
      })
      if (!created) {
        toast.error('Could not publish shareable content')
        return
      }
      setShareables((prev) => [created, ...prev])
      setShareModalOpen(false)
      setShareTitle('')
      setShareSummary('')
      setShareTargetUrl('')
      toast.success('Shareable content published')
    } finally {
      setSaving(false)
    }
  }

  const toggleShareableActive = async (item: ShareableContentItem) => {
    const updated = await businessService.updateShareableContent(item.id, { is_active: !item.is_active })
    if (!updated) {
      toast.error('Could not update content')
      return
    }
    setShareables((prev) => prev.map((x) => (x.id === item.id ? updated : x)))
    toast.success(updated.is_active ? 'Published' : 'Unpublished')
  }

  const deleteShareable = async (id: string) => {
    const ok = await businessService.deleteShareableContent(id)
    if (!ok) {
      toast.error('Could not delete content')
      return
    }
    setShareables((prev) => prev.filter((x) => x.id !== id))
    toast.success('Deleted')
  }

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!business) {
      toast.error('Create your business profile first')
      return
    }
    if (!svcName.trim()) {
      toast.error('Enter a service name')
      return
    }
    setSaving(true)
    try {
      const created = await businessService.createService(business.id, {
        name: svcName.trim(),
        description: svcDesc.trim() || undefined,
        price: svcPrice ? Number(svcPrice) : undefined,
        duration: svcDuration ? Number(svcDuration) : undefined,
      })
      if (!created) {
        toast.error('Could not add service')
        return
      }
      setServices((prev) => [...prev, created])
      setServiceModalOpen(false)
      setSvcName('')
      setSvcDesc('')
      setSvcPrice('')
      setSvcDuration('30')
      toast.success('Service added')
    } finally {
      setSaving(false)
    }
  }

  const handleRemoveService = async (id: string) => {
    const ok = await businessService.removeService(id)
    if (!ok) {
      toast.error('Could not remove service')
      return
    }
    setServices((prev) => prev.filter((s) => s.id !== id))
    toast.success('Service removed')
  }

  return (
    <div className="space-y-6">
      <Helmet><title>Catalog &amp; Shareable Content - Business - MCOMVCard</title></Helmet>

      <PageHeader
        title="Catalog & Shareable Content"
        subtitle="Manage your services, products, events, and consumer-facing local stories & offers"
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              to="/b/vcards"
              className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200"
            >
              Back to VCards
            </Link>
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600"
            >
              + Publish Shareable Story
            </button>
          </div>
        }
      />

      <div className="flex flex-wrap gap-2 border-b border-gray-200 dark:border-gray-700 pb-2">
        {([
          { id: 'shareables', label: `Shareable Content (${shareables.length})` },
          { id: 'services', label: `Services (${services.length})` },
          { id: 'products', label: `Products (${products.length})` },
          { id: 'events', label: `Events (${events.length})` },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
              tab === t.id
                ? 'bg-orange-500 text-white'
                : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-10 text-center text-sm text-gray-400">
          Loading catalog...
        </div>
      ) : tab === 'shareables' ? (
        shareables.length === 0 ? (
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-gray-900 dark:text-white">No shareable stories or offers published yet</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Publish local stories, offers, product spotlights, or events so consumers can share them from their VCards.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {shareables.map((item) => (
              <div key={item.id} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-full text-xs font-semibold uppercase bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300">
                      {item.content_type.replace('_', ' ')}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                      item.is_active ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' : 'bg-gray-100 text-gray-500'
                    }`}>
                      {item.is_active ? 'Live' : 'Hidden'}
                    </span>
                  </div>
                  <h2 className="text-sm font-bold text-gray-900 dark:text-white mt-2">{item.title}</h2>
                  {item.summary && <p className="text-xs text-gray-600 dark:text-gray-300 mt-1">{item.summary}</p>}
                  {item.target_url && <p className="text-xs text-orange-600 break-all mt-1">{item.target_url}</p>}
                </div>
                <div className="flex gap-2 pt-2 border-t border-gray-100 dark:border-gray-700">
                  <button
                    type="button"
                    onClick={() => toggleShareableActive(item)}
                    className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-semibold text-gray-700 dark:text-gray-200"
                  >
                    {item.is_active ? 'Hide' : 'Publish'}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteShareable(item.id)}
                    className="px-3 py-1.5 rounded-lg border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : tab === 'services' ? (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setServiceModalOpen(true)}
              className="px-3.5 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600"
            >
              + Add Service
            </button>
          </div>
          {services.length === 0 ? (
            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-8 text-center text-xs text-gray-500">
              No services listed yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {services.map((svc) => (
                <div key={svc.id} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-4 flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-gray-900 dark:text-white">{svc.name}</h3>
                    {svc.description && <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{svc.description}</p>}
                    <p className="text-xs text-orange-600 font-semibold mt-1">
                      {svc.price !== null && svc.price !== undefined ? `${svc.currency || 'GBP'} ${Number(svc.price).toFixed(2)}` : 'Price on request'}
                      {svc.duration ? ` · ${svc.duration} min` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveService(svc.id)}
                    className="px-2.5 py-1 rounded-lg border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : tab === 'products' ? (
        products.length === 0 ? (
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-8 text-center text-xs text-gray-500">
            No products listed for {business?.name || 'your business'} yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {products.map((p, i) => (
              <div key={String(p.id ?? i)} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-4">
                <h3 className="text-sm font-bold text-gray-900 dark:text-white">{String(p.name ?? p.title ?? 'Product')}</h3>
                {Boolean(p.description) && <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{String(p.description)}</p>}
                {p.price !== undefined && (
                  <p className="text-xs font-semibold text-orange-600 mt-1">£{Number(p.price).toFixed(2)}</p>
                )}
              </div>
            ))}
          </div>
        )
      ) : events.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-8 text-center text-xs text-gray-500">
          No events published for {business?.name || 'your business'} yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {events.map((ev, i) => (
            <div key={String(ev.id ?? i)} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-4">
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">{String(ev.title ?? ev.name ?? 'Event')}</h3>
              {Boolean(ev.description) && <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{String(ev.description)}</p>}
              {Boolean(ev.starts_at || ev.date) && (
                <p className="text-xs font-semibold text-orange-600 mt-1">
                  {new Date(String(ev.starts_at ?? ev.date)).toLocaleString()}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      <BottomSheet
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        title="Publish Shareable Content"
      >
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">Appears in Consumer VCards and Share Actions</p>
        <form onSubmit={handleCreateShareable} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Content Type</label>
            <select
              value={contentType}
              onChange={(e) => setContentType(e.target.value as ShareableContentType)}
              className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
            >
              {CONTENT_TYPES.map((ct) => (
                <option key={ct.value} value={ct.value}>{ct.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Title</label>
            <input
              type="text"
              value={shareTitle}
              onChange={(e) => setShareTitle(e.target.value)}
              required
              placeholder="e.g. Weekend 2-for-1 Pastry Offer"
              className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Summary</label>
            <textarea
              rows={2}
              value={shareSummary}
              onChange={(e) => setShareSummary(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Target URL (optional)</label>
            <input
              type="url"
              value={shareTargetUrl}
              onChange={(e) => setShareTargetUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShareModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600 disabled:opacity-50"
            >
              {saving ? 'Publishing...' : 'Publish'}
            </button>
          </div>
        </form>
      </BottomSheet>

      <BottomSheet
        open={serviceModalOpen}
        onClose={() => setServiceModalOpen(false)}
        title="Add Business Service"
      >
        <form onSubmit={handleCreateService} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Service Name</label>
            <input
              type="text"
              value={svcName}
              onChange={(e) => setSvcName(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Description</label>
            <textarea
              rows={2}
              value={svcDesc}
              onChange={(e) => setSvcDesc(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Price (GBP)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={svcPrice}
                onChange={(e) => setSvcPrice(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Duration (minutes)</label>
              <input
                type="number"
                min="5"
                value={svcDuration}
                onChange={(e) => setSvcDuration(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setServiceModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600 disabled:opacity-50"
            >
              {saving ? 'Adding...' : 'Add Service'}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  )
}
