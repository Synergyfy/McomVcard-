import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import BottomSheet from '../../components/business/primitives/BottomSheet'
import QRCodeBlock from '../../components/business/primitives/QRCodeBlock'
import { LayoutFaceContent } from '../../components/admin/CardPreview'
import type { CardFaces } from '../../services/cardTemplateStore'
import { businessService, type Business, type VCard, type Template, type BusinessPermissions } from '../../services/businessApi'
import { useCapabilities } from '../../hooks/useCapabilities'
import { apiSectionsToFaces } from '../../services/vcardSectionMapping'
import { publicCardUrl } from '../../services/publicUrls'
import PrintArea from '../../components/print/PrintArea'
import CardPrintSheet from '../../components/print/CardPrintSheet'

function formatDate(value: string | null): string {
    if (!value) return '—'
    try { return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) } catch { return '—' }
}

export default function BusinessCardsPage() {
    const { capabilities, can } = useCapabilities()
    const [showTemplates, setShowTemplates] = useState(false)
    const [showQR, setShowQR] = useState(false)
    const [loading, setLoading] = useState(true)
    const [business, setBusiness] = useState<Business | null>(null)
    const [cards, setCards] = useState<VCard[]>([])
    const [templates, setTemplates] = useState<Template[]>([])
    const [permissions, setPermissions] = useState<BusinessPermissions | null>(null)
    const [activeCardId, setActiveCardId] = useState<string | null>(null)
    const [resolvedCard, setResolvedCard] = useState<VCard | null>(null)
    const [claiming, setClaiming] = useState(false)

    useEffect(() => {
        let cancelled = false
        const load = async () => {
            setLoading(true)
            try {
                const businesses = await businessService.getMyBusinesses()
                if (cancelled) return
                const biz = businesses[0] ?? null
                setBusiness(biz)

                const [myCards, tpl, perms] = await Promise.all([
                    biz ? businessService.getVCardsByBusiness(biz.id) : businessService.getMyVCards(),
                    businessService.listTemplates(),
                    businessService.getBusinessPermissions(),
                ])
                if (cancelled) return
                const bizCards = myCards.filter(c => c.type === 'BUSINESS_CARD')
                setCards(bizCards)
                const tierRank: Record<string, number> = { bronze: 0, silver: 1, gold: 2, platinum: 3 }
                const rank = (value?: string | null) => tierRank[String(value || '').toLowerCase().replace(/\s+(pro\+?|pro)$/i, '')] ?? 0
                const businessRank = rank(perms?.plan_level)
                setTemplates(tpl.filter((template) =>
                    template.is_business
                    && (template.kind ?? 'vcard') === 'card'
                    && (!template.required_membership_level || rank(template.required_membership_level) <= businessRank),
                ))
                setPermissions(perms)
                setActiveCardId(prev => (prev && bizCards.some(c => c.id === prev)) ? prev : (bizCards[0]?.id ?? null))
            } catch {
                // leave empty states
            } finally {
                if (!cancelled) setLoading(false)
            }
        }
        load()
        return () => { cancelled = true }
    }, [])

    const activeCard = cards.find(c => c.id === activeCardId) ?? cards[0]

    /* Card section content can contain personalisation tokens ({fullname},
       {logo}, {business_name}…). Fetch the resolved copy for the active card
       so the business sees their own details instead of raw tokens. */
    useEffect(() => {
        const cardId = activeCard?.id
        if (!cardId) {
            setResolvedCard(null)
            return
        }
        let cancelled = false
        businessService.getVCardResolved(cardId)
            .then(card => { if (!cancelled && card) setResolvedCard(card) })
            .catch(() => { if (!cancelled) setResolvedCard(null) })
        return () => { cancelled = true }
    }, [activeCard?.id, activeCard?.template_id, activeCard?.last_admin_update])

    const displayCard = resolvedCard && resolvedCard.id === activeCard?.id ? resolvedCard : activeCard
    const activeFaces = displayCard ? apiSectionsToFaces(displayCard.sections ?? []) : { front: [], back: [] }
    const cardCapability = capabilities?.capabilities['maxBusinessCards']
    const cardLimit = cardCapability
        ? cardCapability.mode === 'unlimited'
            ? Infinity
            : cardCapability.mode === 'disabled'
                ? 0
                : cardCapability.limit
        : null
    const cardLimitLabel = cardLimit === null || cardLimit === Infinity ? 'Unlimited' : String(cardLimit)
    const atCardLimit = cardLimit !== null && cardLimit !== Infinity && cards.length >= cardLimit

    const totals = {
        views: cards.reduce((s, c) => s + (c.views ?? 0), 0),
        scans: cards.reduce((s, c) => s + (c.scans ?? 0), 0),
        shares: cards.reduce((s, c) => s + (c.shares ?? 0), 0),
    }

    const selectTemplate = async (template: Template) => {
        if (!template.id) {
            toast.error('Template not available')
            return
        }
        setClaiming(true)
        try {
            if (activeCard) {
                // Replace the template on the active card — saved section content is kept where ids match.
                const applied = await businessService.applyTemplate(activeCard.id, template.id)
                if (!applied) {
                    toast.error('Could not apply this template')
                    return
                }
                const resolved = await businessService.getVCardResolved(applied.id).catch(() => null)
                if (resolved) setResolvedCard(resolved)
                setCards(prev => prev.map(c => (c.id === applied.id ? applied : c)))
                setActiveCardId(applied.id)
                toast.success(`"${template.name}" applied to ${applied.name ?? 'your card'}`)
            } else {
                if (!business) {
                    toast.error('Create your business profile first')
                    return
                }
                const claimed = await businessService.claimTemplate(business.id, template.id, undefined, 'BUSINESS_CARD')
                if (!claimed) {
                    toast.error('Could not apply this template')
                    return
                }
                const resolved = await businessService.getVCardResolved(claimed.id).catch(() => null)
                if (resolved) setResolvedCard(resolved)
                setCards(prev => [claimed, ...prev])
                setActiveCardId(claimed.id)
                toast.success(`"${template.name}" applied — new Business Card created`)
            }
            setShowTemplates(false)
        } finally {
            setClaiming(false)
        }
    }

    const qrValue = activeCard ? `${publicCardUrl(activeCard.url_slug || activeCard.slug)}?src=qr` : ''

    return (
        <div className="space-y-6 animate-fadeIn">
            <Helmet><title>Cards - Business Dashboard - MCOMVCard</title></Helmet>

            {/* Header */}
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs text-orange-600">Business Dashboard</span>
                            <svg className="w-3 h-3 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" /></svg>
                            <h1 className="text-sm font-bold text-gray-900 dark:text-white">My Business Cards</h1>
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400">Static 85 × 55 mm identity cards assigned to your business by Admin — design and structure are fixed, you choose the template and customize your content.</p>
                        <div className="flex items-center gap-3 text-xs text-gray-400 mt-1">
                            <span>{cards.length} of {cardLimitLabel} created</span>
                            {permissions && (
                                <>
                                    <span>·</span>
                                    <span>{permissions.plan_level} {permissions.plan_tier !== 'Normal' ? permissions.plan_tier : ''} plan</span>
                                </>
                            )}
                            {business && <><span>·</span><span>{business.name}</span></>}
                        </div>
                    </div>
                    <button
                        onClick={() => setShowTemplates(true)}
                        disabled={claiming || atCardLimit}
                        className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600 shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {atCardLimit ? 'Allocation full' : activeCard ? 'Change Template' : 'Choose a Template'}
                    </button>
                </div>
            </div>

            {/* KPI Cards */}
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                    <div className="p-2.5">
                        <p className="text-xs text-gray-400">Total Cards</p>
                        <p className="text-lg font-bold text-gray-900 dark:text-white">{cards.length}</p>
                    </div>
                    <div className="p-2.5">
                        <p className="text-xs text-gray-400">Active</p>
                        <p className="text-lg font-bold text-green-600">{cards.filter(c => c.status === 'active').length}</p>
                    </div>
                    <div className="p-2.5">
                        <p className="text-xs text-gray-400">Needs Update</p>
                        <p className="text-lg font-bold text-amber-600">{cards.filter(c => c.status === 'needs_update').length}</p>
                    </div>
                    <div className="p-2.5">
                        <p className="text-xs text-gray-400">Locked</p>
                        <p className="text-lg font-bold text-gray-400">{cards.filter(c => c.status === 'locked').length}</p>
                    </div>
                    <div className="p-2.5">
                        <p className="text-xs text-gray-400">Total Views</p>
                        <p className="text-lg font-bold text-blue-600">{totals.views.toLocaleString()}</p>
                    </div>
                    <div className="p-2.5">
                        <p className="text-xs text-gray-400">Total Scans</p>
                        <p className="text-lg font-bold text-indigo-600">{totals.scans.toLocaleString()}</p>
                    </div>
                    <div className="p-2.5">
                        <p className="text-xs text-gray-400">Total Shares</p>
                        <p className="text-lg font-bold text-purple-600">{totals.shares.toLocaleString()}</p>
                    </div>
                </div>
            </div>

            {!loading && cards.length > 1 && (
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Your cards:</span>
                    {cards.map(c => (
                        <button
                            key={c.id}
                            type="button"
                            onClick={() => setActiveCardId(c.id)}
                            className={`px-3 py-1.5 rounded-full border text-xs font-semibold transition-colors ${activeCard?.id === c.id
                                ? 'border-orange-500 bg-orange-50 dark:bg-orange-500/10 text-orange-700 dark:text-orange-300'
                                : 'border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:border-orange-300'}`}
                        >
                            {c.name ?? c.slug}
                        </button>
                    ))}
                </div>
            )}

            {!loading && cards.length > 0 && (
                <BusinessCardSection
                    card={displayCard}
                    faces={activeFaces}
                    onUseTemplate={() => setShowTemplates(true)}
                    onShowQR={() => setShowQR(true)}
                    onPrint={() => window.print()}
                    can={can}
                />
            )}

            {!loading && cards.length === 0 && (
                <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-12 text-center">
                    <div className="w-14 h-14 rounded-full bg-orange-50 dark:bg-orange-500/10 flex items-center justify-center mx-auto mb-3">
                        <svg className="w-7 h-7 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" /></svg>
                    </div>
                    <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">No business cards yet</p>
                    <p className="text-xs text-gray-400 mb-4">{business ? 'Choose a published template to create your first Business Card.' : 'Create your business profile first, then choose a template.'}</p>
                    <button onClick={() => setShowTemplates(true)} disabled={atCardLimit} className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600 disabled:opacity-50 disabled:cursor-not-allowed">{atCardLimit ? 'Allocation full' : 'Choose a Template'}</button>
                </div>
            )}

            {loading && (
                <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-12 text-center">
                    <p className="text-xs text-gray-400">Loading your business cards…</p>
                </div>
            )}

            {cards.length > 0 && (
                <NoteLine text="Your card is ready to use. Customize your details, copy the public link, print it or open its QR code from the card panel above." />
            )}

            {/* Template chooser — admin published templates */}
            <BottomSheet
                open={showTemplates}
                onClose={() => setShowTemplates(false)}
                title="Choose Business Card Template"
                className="sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:bottom-6 sm:w-full sm:max-w-3xl sm:rounded-2xl"
            >
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
                    These templates were published by Admin. Tap one and it is applied instantly{activeCard ? ' — saved content on matching sections is kept.' : ' — your first Business Card is created.'}
                </p>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    {templates.map((t) => (
                        <div
                            key={t.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => selectTemplate(t)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault()
                                    selectTemplate(t)
                                }
                            }}
                            className={`rounded-2xl overflow-hidden border-2 text-left transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-orange-500 ${
                                activeCard?.template_id === t.id ? 'border-orange-500 ring-2 ring-orange-200 dark:ring-orange-500/30' : 'border-gray-200 dark:border-gray-700 hover:border-orange-300'
                            }`}
                        >
                            <div
                                className="w-full aspect-[85/55] flex items-end p-2"
                                style={{ background: `linear-gradient(135deg, ${t.primary_color ?? '#0F172A'}, ${t.secondary_color ?? '#334155'})` }}
                            >
                                <span className="text-xs font-bold text-white/80 uppercase tracking-wide truncate">{t.category ?? 'Business'}</span>
                            </div>
                            <div className="p-3 bg-white dark:bg-gray-900">
                                <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{t.name}</p>
                                <p className="text-xs text-gray-500">{t.category} · used {t.usage}×</p>
                                {activeCard?.template_id === t.id && <span className="inline-block mt-1 text-xs font-bold text-orange-600">● In use</span>}
                            </div>
                        </div>
                    ))}
                </div>
                {templates.length === 0 && (
                    <div className="text-center py-10">
                        <p className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">No published templates yet</p>
                        <p className="text-xs text-gray-400 mb-4">Your Admin has not published any Business Card templates to choose from.</p>
                    </div>
                )}
            </BottomSheet>

            {/* QR sheet */}
            {activeCard && (
                <BottomSheet open={showQR} onClose={() => setShowQR(false)} title="Business Card QR Code">
                    <QRCodeBlock
                        value={qrValue}
                        title={activeCard.name ?? business?.name ?? 'Business Card'}
                        subtitle="Points customers to your Business Card"
                    />
                </BottomSheet>
            )}

            {/* Templates link row for convenience */}
            <div className="flex items-center justify-center gap-2 text-sm">
                <span className="text-gray-500 dark:text-gray-400">Looking for more designs?</span>
                <button onClick={() => setShowTemplates(true)} className="font-semibold text-orange-600 dark:text-orange-400">
                    Browse templates
                </button>
            </div>

            <PrintArea>
                {activeCard && (
                    <CardPrintSheet
                        title={activeCard.name || 'Business Card'}
                        businessName={business?.name}
                        faces={activeFaces}
                        qrValue={qrValue}
                    />
                )}
            </PrintArea>
        </div>
    )
}

/* ── Flip card preview (front / back, 85 × 55 mm) ────────────────── */

function FlipCard({ faces }: { faces: CardFaces }) {
    const [face, setFace] = useState<'front' | 'back'>('front')
    const flipped = face === 'back'
    const toggle = () => setFace(prev => (prev === 'front' ? 'back' : 'front'))
    return (
        <div className="w-full max-w-[430px] mx-auto">
            <div className="flex items-center justify-between gap-3 mb-3">
                <div className="inline-flex rounded-xl bg-gray-100 dark:bg-gray-700 p-1" role="tablist" aria-label="Card face">
                    {(['front', 'back'] as const).map(f => (
                        <button
                            key={f}
                            type="button"
                            role="tab"
                            aria-selected={face === f}
                            onClick={() => setFace(f)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${face === f
                                ? 'bg-white dark:bg-gray-600 text-gray-900 dark:text-white shadow-sm'
                                : 'text-gray-500 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'}`}
                        >
                            {f === 'front' ? 'Front' : 'Back'}
                        </button>
                    ))}
                </div>
                <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">85 × 55 mm</span>
            </div>
            <div className="flex justify-center" style={{ perspective: '1200px' }}>
                <button
                    type="button"
                    onClick={toggle}
                    aria-label={flipped ? 'Show front of card' : 'Show back of card'}
                    title="Click to flip card"
                    data-card-preview
                    className="group relative block w-full aspect-[85/55] rounded-2xl overflow-hidden shadow-xl ring-1 ring-black/10 dark:ring-white/10 select-none focus:outline-none focus:ring-2 focus:ring-orange-500 transition-shadow hover:shadow-2xl"
                >
                    <div key={face} className="w-full h-full animate-card-face-in">
                        <LayoutFaceContent face={face} sections={face === 'front' ? faces.front : faces.back} />
                    </div>
                    <span className="absolute bottom-2 right-2 z-20 px-2 py-0.5 rounded-full bg-black/55 text-white text-[10px] font-semibold opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                        Click to flip
                    </span>
                </button>
            </div>
            <p className="text-center text-xs font-medium text-gray-500 dark:text-gray-400 mt-3">
                Showing <span className="font-semibold text-gray-700 dark:text-gray-200">{flipped ? 'back' : 'front'}</span> face · click the card or use the buttons to flip
            </p>
        </div>
    )
}

/* ── Business Card preview + actions ─────────────────────────────── */

function BusinessCardSection({ card, faces, onUseTemplate, onShowQR, onPrint, can }: {
    card: VCard | undefined
    faces: CardFaces
    onUseTemplate: () => void
    onShowQR: () => void
    onPrint: () => void
    can: (key: string) => boolean
}) {
    const navigate = useNavigate()
    const [copied, setCopied] = useState(false)
    const isActive = card?.status === 'active'
    const publicUrl = card ? publicCardUrl(card.url_slug || card.slug) : ''

    const copyLink = async (trackShare = false) => {
        if (!card || !publicUrl) return
        if (trackShare) businessService.trackCardEvent(card.url_slug || card.slug, 'share')
        try {
            await navigator.clipboard?.writeText(publicUrl)
            setCopied(true)
            setTimeout(() => setCopied(false), 1800)
            toast.success('Card link copied')
        } catch {
            toast.error('Could not copy the card link')
        }
    }

    const share = async () => {
        if (!card) return
        if (navigator.share) {
            try {
                await navigator.share({ title: card.name || 'Business Card', url: publicUrl })
                businessService.trackCardEvent(card.url_slug || card.slug, 'share')
                return
            } catch {
                /* fall through to copy */
            }
        }
        await copyLink(true)
    }

    const secondaryActions = [
        can('share') && { label: 'Share link', icon: 'M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z', onClick: share },
        can('customQrCodes') && { label: 'QR Code', icon: 'M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h.01M5 20H4m0-4h.01M6 4h.01M8 4h.01M4 8h.01M20 8h.01M20 4h.01M20 12h.01', onClick: onShowQR },
        { label: 'Print', icon: 'M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z', onClick: onPrint },
    ].filter(Boolean) as { label: string; icon: string; onClick: () => void }[]

    return (
        <section className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
            {/* Header */}
            <div className="p-5 sm:px-6 sm:py-5 border-b border-gray-100 dark:border-gray-700 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-base font-bold text-gray-900 dark:text-white">{card?.name ?? 'Business Card'}</h2>
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${isActive ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400' : 'bg-gray-100 dark:bg-gray-700 text-gray-500'}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-gray-400'}`} /> {isActive ? 'Active' : (card?.status ?? '—')}
                        </span>
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                        85 × 55 mm · identity card · assigned {formatDate(card?.assigned_at ?? null)}
                    </p>
                </div>
                <button
                    onClick={onUseTemplate}
                    className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700/50 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:border-orange-300 hover:text-orange-600 dark:hover:text-orange-400 transition-colors"
                >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
                    Change template
                </button>
            </div>

            {/* Main content: preview + controls */}
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)]">
                <div className="p-5 sm:p-7 bg-gradient-to-br from-gray-50 via-white to-orange-50/40 dark:from-gray-800 dark:via-gray-800 dark:to-gray-900 border-b lg:border-b-0 lg:border-r border-gray-100 dark:border-gray-700 flex items-center justify-center min-h-[320px]">
                    <FlipCard faces={faces} />
                </div>

                <div className="p-5 sm:p-6 flex flex-col gap-4 min-w-0">
                    {/* Template info */}
                    <div className="rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50/80 dark:bg-gray-900/40 p-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">Using template</p>
                            <p className="text-sm font-semibold text-gray-900 dark:text-white truncate mt-0.5">{card?.name ?? 'Business Card'}</p>
                            <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                                Assigned by Admin{card?.category ? ` · ${card.category}` : ''}
                            </p>
                        </div>
                        <span className="w-9 h-9 rounded-xl bg-orange-100 dark:bg-orange-500/15 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 10h18M7 15h1m4 0h1m-7 4h12a2 2 0 002-2V6a2 2 0 00-2-2H3a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                        </span>
                    </div>

                    {/* Public link */}
                    {publicUrl && (
                        <div>
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Public card link</p>
                            <div className="flex items-center gap-1.5 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700/40 p-1.5 pl-3">
                                <span className="flex-1 min-w-0 truncate text-[11px] font-mono text-gray-600 dark:text-gray-300" title={publicUrl}>{publicUrl}</span>
                                <button
                                    type="button"
                                    onClick={() => void copyLink()}
                                    className="shrink-0 px-2.5 py-1.5 rounded-lg bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-[11px] font-semibold hover:opacity-90 transition-opacity"
                                >
                                    {copied ? 'Copied' : 'Copy'}
                                </button>
                                <a
                                    href={publicUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="shrink-0 px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-[11px] font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors"
                                >
                                    Open
                                </a>
                            </div>
                        </div>
                    )}

                    {/* Actions */}
                    <div className="space-y-2">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">Quick actions</p>
                        {can('content') && (
                            <button
                                onClick={() => card && navigate(`/b/cards/${card.id}/edit`)}
                                className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 text-white text-sm font-semibold shadow-md shadow-orange-200/70 dark:shadow-none hover:from-orange-600 hover:to-orange-700 transition-all"
                            >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                                Customize card
                            </button>
                        )}
                        {secondaryActions.length > 0 && (
                            <div className={`grid gap-2 ${secondaryActions.length === 1 ? 'grid-cols-1' : secondaryActions.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
                                {secondaryActions.map(a => (
                                    <button
                                        key={a.label}
                                        onClick={a.onClick}
                                        className="flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-xl text-xs font-semibold bg-gray-50 dark:bg-gray-700/50 text-gray-700 dark:text-gray-200 border border-gray-100 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-600 hover:border-orange-200 dark:hover:border-orange-500/40 transition-colors min-h-[66px]"
                                    >
                                        <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={a.icon} />
                                        </svg>
                                        {a.label}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <p className="text-[11px] leading-relaxed text-gray-500 dark:text-gray-400 rounded-lg bg-orange-50/60 dark:bg-orange-500/5 border border-orange-100 dark:border-orange-500/20 px-3 py-2">
                        Use <span className="font-semibold text-orange-700 dark:text-orange-300">Customize card</span> to update your logo, name, contacts and card details. Changes update the preview, print sheet and public link automatically.
                    </p>
                </div>
            </div>
        </section>
    )
}

/* ── Note line ───────────────────────────────────────────────────── */

function NoteLine({ text }: { text: string }) {
    return (
        <p className="text-xs text-gray-400 dark:text-gray-500 text-center">
            <svg className="w-4 h-4 inline-block mr-1 -mt-0.5 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
            {text}
        </p>
    )
}
