import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import { consumerService, type ConsumerProgressionSummary } from '../../services/consumer'
import type { ConsumerProfile, ExchangeItem } from '../../services/consumer'
import { businessService, type VCardSocialLink } from '../../services/businessApi'
import { userService } from '../../services/user'
import type { BizSectionState } from '../../services/businessVCardEditorStore'
import { apiCentreControlsToConfigs, apiSectionsToBizStates } from '../../services/vcardSectionMapping'
import { publicCardUrl } from '../../services/publicUrls'
import type { ShareableContentItem } from '../../types'
import MembershipProgressionModal from '../../components/consumer/MembershipProgressionModal'
import ScrollingVCard from '../../components/common/ScrollingVCard'
import ComingSoonSection from '../../components/common/ComingSoonSection'
import VCardActions from '../../components/consumer/vcard/VCardActions'
import VCardActionModal, { type VCardAction } from '../../components/consumer/vcard/VCardActionModal'
import {
  SECTIONS,
  SECTION_CENTRES,
  buildDefaultCentreConfigs,
  type SectionState,
  type CentreConfig,
  type CentreContentItem,
} from '../admin/card-management/TemplateBuilderPage'
import ErrorState from '../../components/common/ErrorState'

/* Map a consumer's live data into the same section/centre model the
   customer-facing VCard uses, so the Share / Exchange / Redeem tabs and
   centre content are real — not separate sheets or pages. */
function buildConsumerSections(p: ConsumerProfile, exchange: ExchangeItem[]): SectionState[] {
  const sections: SectionState[] = SECTIONS.map(s => {
    const values: Record<string, string> = {}
    const items: Record<string, Record<string, string>[]> = {}
    s.fields.forEach(f => {
      if (f.type === 'list' && f.itemFields) items[f.key] = []
      else values[f.key] = ''
    })
    return { uid: s.id, schemaId: s.id, name: s.name, enabled: true, values, items, blocks: [], centre: SECTION_CENTRES[s.id] ?? 'other' }
  })

  const byId = (id: string) => sections.find(s => s.schemaId === id)!

  const profile = byId('profile')
  profile.values.name = p.name
  profile.values.designation = p.membership
  const joined = new Date(p.joined)
  profile.values.description = `Member since ${Number.isNaN(joined.getTime()) ? p.joined : joined.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })}${p.primaryIssuingBusiness ? ` · ${p.primaryIssuingBusiness}` : ''}`

  const contacts = byId('contacts')
  contacts.items.cards = [
    { type: 'Email', label: 'Email', value: p.email },
    { type: 'Phone', label: 'Phone', value: p.phone },
    { type: 'Location', label: 'Location', value: p.location },
    { type: 'Website', label: 'Website', value: p.cardId ? publicCardUrl(p.cardId) : '' },
  ]

  const social = byId('social')
  social.items.links = []
  social.enabled = false

  const share = byId('share')
  share.values.downloadLabel = 'Download VCard'
  share.values.shareLabel = 'Share Card'

  const services = byId('services')
  services.items.items = (p.plan?.features || []).map((feature) => ({ icon: '', title: feature, description: '' }))

  const products = byId('products')
  products.items.items = exchange.map(e => ({ image: '', title: e.title, description: e.business, price: e.value }))

  const appointment = byId('appointment')
  appointment.values.heading = 'Make an Appointment'
  appointment.values.button = 'Request Appointment'

  const qr = byId('qr')
  qr.values.qrMode = 'Generate by System'
  qr.values.heading = 'Scan my QR Code'
  qr.values.qrType = 'Open this VCard'
  qr.values.qrPosition = 'Center'
  qr.values.qrSize = 'Medium'

  const hours = byId('hours')
  hours.items.days = []
  hours.enabled = false

  ;['countdown', 'gallery', 'testimonials', 'blog', 'map', 'contactForm', 'buildGroup', 'password'].forEach(id => {
    byId(id).enabled = false
  })

  return sections
}

function buildConsumerCentres(exchange: ExchangeItem[], redeem: ExchangeItem[], profile: ConsumerProfile): Record<string, CentreConfig> {
  const centres = buildDefaultCentreConfigs()

  const toItems = (list: ExchangeItem[], linkLabel: string): CentreContentItem[] =>
    list.map(e => ({ image: '', title: e.title, description: `${e.business} · ${e.expires}`, value: e.value, linkLabel, linkUrl: '' }))

  centres.share = {
    ...centres.share,
    contentMode: 'items',
    contentTitle: 'Shareable content',
    items: profile.shareContent.map(s => ({ image: '', title: s.title, description: s.source, value: s.availableUntil })),
  }
  centres.exchange = {
    ...centres.exchange,
    contentMode: 'items',
    contentTitle: 'What you can exchange',
    items: toItems(exchange, 'Exchange'),
  }
  centres.redeem = {
    ...centres.redeem,
    contentMode: 'items',
    contentTitle: 'Ready to redeem',
    items: toItems(redeem, 'Redeem'),
  }
  return centres
}

export default function ConsumerMyVCardPage() {
  const [profile, setProfile] = useState<ConsumerProfile | null>(null)
  const [exchange, setExchange] = useState<ExchangeItem[]>([])
  const [redeem, setRedeem] = useState<ExchangeItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [modalAction, setModalAction] = useState<VCardAction | null>(null)
  const [progressOpen, setProgressOpen] = useState(false)
  const [assignedSections, setAssignedSections] = useState<BizSectionState[] | null>(null)
  const [assignedCentres, setAssignedCentres] = useState<Record<string, CentreConfig> | null>(null)
  const [assignedChecked, setAssignedChecked] = useState(false)
  const [progression, setProgression] = useState<ConsumerProgressionSummary | null>(null)
  const [shareables, setShareables] = useState<ShareableContentItem[]>([])
  const [socialLinks, setSocialLinks] = useState<VCardSocialLink[]>([])
  const [socialPlatform, setSocialPlatform] = useState('instagram')
  const [socialUrl, setSocialUrl] = useState('')
  const [socialBusy, setSocialBusy] = useState(false)

  const loadVCard = () => {
    setLoading(true)
    setError(false)
    Promise.all([
      consumerService.getProfile(),
      consumerService.getExchangeItems(),
      consumerService.getRedeemItems(),
      consumerService.getProgression().catch(() => null),
      consumerService.listShareableContent().catch(() => []),
    ])
      .then(([p, ex, rd, prog, sh]) => {
        setProfile(p)
        setExchange(ex)
        setRedeem(rd)
        setProgression(prog)
        setShareables(sh)
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadVCard()
  }, [])

  const mainCard = useMemo(
    () => profile?.savedCards?.find((card) => card.slug === profile.cardId) ?? profile?.savedCards?.[0] ?? null,
    [profile],
  )

  useEffect(() => {
    if (!mainCard?.id) return
    let cancelled = false
    userService
      .getSocialLinks(mainCard.id)
      .then((links) => {
        if (!cancelled) setSocialLinks((Array.isArray(links) ? links : []) as unknown as VCardSocialLink[])
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [mainCard?.id])

  const addSocialLink = async () => {
    if (!mainCard?.id || socialBusy) return
    const url = socialUrl.trim()
    if (!/^https?:\/\/.+/i.test(url)) {
      toast.error('Enter a full URL starting with http:// or https://')
      return
    }
    setSocialBusy(true)
    try {
      const created = await userService.createSocialLink(mainCard.id, { platform: socialPlatform, url } as any)
      setSocialLinks((prev) => [...prev, created as unknown as VCardSocialLink])
      setSocialUrl('')
      toast.success('Social link added')
    } catch {
      toast.error('Could not add that social link')
    } finally {
      setSocialBusy(false)
    }
  }

  const removeSocialLink = async (link: VCardSocialLink) => {
    if (!mainCard?.id || socialBusy) return
    setSocialBusy(true)
    try {
      await userService.deleteSocialLink(mainCard.id, link.id)
      setSocialLinks((prev) => prev.filter((item) => item.id !== link.id))
      toast.success('Social link removed')
    } catch {
      toast.error('Could not remove that social link')
    } finally {
      setSocialBusy(false)
    }
  }

  /* Prefer the Admin-assigned consumer template. The public resolved endpoint
     is safe here: the consumer is opening their own issued card and the card
     content is already personalised by the API. */
  useEffect(() => {
    const slug = profile?.cardId
    if (!slug) {
      setAssignedChecked(true)
      return
    }
    let cancelled = false
    businessService.getPublicVCardResolved(slug)
      .then((card) => {
        if (cancelled || !card || !card.sections?.length) return
        setAssignedSections(apiSectionsToBizStates(card.sections, { publicUrl: publicCardUrl(slug) }))
        setAssignedCentres(apiCentreControlsToConfigs(card.centre_controls))
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setAssignedChecked(true)
      })
    return () => { cancelled = true }
  }, [profile?.cardId])

  const sections = useMemo(() => {
    const base = assignedSections ?? (profile ? buildConsumerSections(profile, exchange) : [])
    if (!base.length) return base
    return base.map((section) => {
      if (section.schemaId === 'social') {
        return {
          ...section,
          enabled: socialLinks.length > 0,
          items: {
            ...section.items,
            links: socialLinks.map((link) => ({ platform: link.platform, url: link.url })),
          },
        }
      }
      if (!profile) return section

      // The Admin template supplies the layout, but the consumer's live
      // profile fills any field the template left empty, so the preview never
      // shows generic placeholders such as "Business Name".
      if (section.schemaId === 'profile') {
        const joined = new Date(profile.joined)
        return {
          ...section,
          values: {
            ...section.values,
            name: section.values.name?.trim() || profile.name,
            designation: section.values.designation?.trim() || profile.membership,
            description:
              section.values.description?.trim() ||
              `Member since ${Number.isNaN(joined.getTime()) ? profile.joined : joined.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })}${profile.primaryIssuingBusiness ? ` · ${profile.primaryIssuingBusiness}` : ''}`,
          },
        }
      }

      if (section.schemaId === 'contacts') {
        const cards = Array.isArray(section.items.cards) ? section.items.cards : []
        if (cards.some((card) => String(card.value || '').trim())) return section
        return {
          ...section,
          items: {
            ...section.items,
            cards: [
              { type: 'Email', label: 'Email', value: profile.email },
              { type: 'Phone', label: 'Phone', value: profile.phone },
              { type: 'Location', label: 'Location', value: profile.location },
              { type: 'Website', label: 'Website', value: profile.cardId ? publicCardUrl(profile.cardId) : '' },
            ].filter((card) => card.value),
          },
        }
      }

      return section
    })
  }, [assignedSections, profile, exchange, redeem, socialLinks])
  const centres = useMemo(() => {
    const generated = profile ? buildConsumerCentres(exchange, redeem, profile) : undefined
    if (!assignedCentres) return generated
    if (!generated) return assignedCentres

    // Admin template settings control labels/layout; the consumer's live
    // shares, exchange items and redeemable eCards supply the actual rows.
    const merged = { ...assignedCentres }
    for (const key of ['share', 'exchange', 'redeem'] as const) {
      const assigned = assignedCentres[key]
      const live = generated[key]
      if (!assigned || !live) continue
      if (!assigned.items?.length) {
        merged[key] = {
          ...assigned,
          contentMode: live.contentMode,
          contentTitle: assigned.contentTitle || live.contentTitle,
          items: live.items,
        }
      }
    }
    return merged
  }, [assignedCentres, profile, exchange, redeem])

  const currentMembership = progression?.current_tier?.name || profile?.membership || 'Member'
  const nextMembership = progression?.next_tier?.name || (progression ? 'Highest active tier reached' : 'Next tier')
  const businessCards = (profile?.savedCards ?? []).filter(card => card.source === 'Issuing Business')

  if (loading) {
    return <div className="flex justify-center py-20"><div className="w-8 h-8 border-2 border-accent-500 border-t-transparent rounded-full animate-spin" /></div>
  }

  if (error || !profile) {
    return (
      <div>
        <Helmet><title>My VCard - MCOM VCard</title></Helmet>
        <div className="lg:max-w-2xl">
          <ErrorState title="We couldn't load your VCard" message="Please try again in a moment." onRetry={loadVCard} />
        </div>
      </div>
    )
  }

  return (
    <div>
      <Helmet><title>My VCard - MCOM VCard</title></Helmet>

      <div className="mb-5">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400 mb-1">
              <Link to="/c/dashboard" className="hover:text-orange-600">Home</Link>
              <span>/</span>
              <span className="text-gray-900 dark:text-white">My VCard</span>
            </div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">My VCard</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
              This is how customers see your card. Use the action points to Share, Exchange and Redeem.
            </p>
          </div>
          <span className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-accent-50 dark:bg-accent-500/10 text-accent-600 dark:text-accent-400 text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-accent-500 animate-pulse" />
            Live preview
          </span>
        </div>
      </div>

      {assignedChecked && !assignedSections && (
        <div className="mb-4 rounded-2xl border border-amber-100 bg-amber-50 px-4 py-3 text-xs text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
          Your business has not assigned a custom VCard design yet. You are seeing the default card layout.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:items-start">
        <div className="flex justify-center">
          <ScrollingVCard sections={sections} centres={centres} heightClass="h-[62vh]" widthClass="w-full max-w-[300px] sm:max-w-[340px]" />
        </div>

        <div className="space-y-4">
            {/* Top Social Sharing Section */}
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-gray-900 dark:text-white">Social Sharing &amp; Public Link</h2>
                  <p className="text-xs text-gray-600 dark:text-gray-300 break-all">
                    {profile.cardId ? publicCardUrl(profile.cardId) : 'Your canonical Consumer VCard link'}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const url = profile.cardId ? publicCardUrl(profile.cardId) : window.location.href
                      await navigator.clipboard?.writeText(url).catch(() => {})
                      await consumerService.recordShare({ card_id: profile.savedCards?.[0]?.id, platform: 'clipboard', metadata: { url } }).catch(() => {})
                      toast.success('VCard link copied!')
                    }}
                    className="px-3.5 py-2 rounded-xl bg-accent-500 text-white text-xs font-bold hover:bg-accent-600"
                  >
                    Copy Share Link
                  </button>
                  <Link to="/c/actions" className="px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-700 dark:text-gray-200">
                    Actions Hub
                  </Link>
                </div>
              </div>
              {shareables.length > 0 && (
                <div className="pt-2 border-t border-gray-100 dark:border-gray-800 space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Shareable Local &amp; Business Content</p>
                  {shareables.slice(0, 3).map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-2 rounded-xl bg-gray-50 dark:bg-gray-800/60 px-3 py-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-gray-900 dark:text-white truncate">{item.title}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 capitalize">{item.content_type.replace('_', ' ')}</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await consumerService.recordShare({ shareable_content_id: item.id, platform: 'vcard', metadata: { title: item.title } }).catch(() => {})
                          toast.success(`Shared "${item.title}"`)
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-700 dark:text-gray-200"
                      >
                        Share
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-gray-100 dark:border-gray-800 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Your social profiles</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  These links appear in the top social hub of your public Consumer VCard.
                </p>
                {socialLinks.length > 0 && (
                  <div className="space-y-1.5">
                    {socialLinks.map((link) => (
                      <div key={link.id} className="flex items-center justify-between gap-2 rounded-xl bg-gray-50 dark:bg-gray-800/60 px-3 py-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-gray-900 dark:text-white capitalize">{link.platform}</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{link.url}</p>
                        </div>
                        <button
                          type="button"
                          disabled={socialBusy}
                          onClick={() => void removeSocialLink(link)}
                          className="shrink-0 px-2 py-1 rounded-lg border border-red-200 dark:border-red-900/40 text-xs font-semibold text-red-600 dark:text-red-300 disabled:opacity-50"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={socialPlatform}
                    onChange={(event) => setSocialPlatform(event.target.value)}
                    aria-label="Social platform"
                    className="h-10 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 text-xs text-gray-900 dark:text-white"
                  >
                    {['instagram', 'facebook', 'x', 'tiktok', 'linkedin', 'youtube', 'website', 'other'].map((platform) => (
                      <option key={platform} value={platform}>{platform}</option>
                    ))}
                  </select>
                  <input
                    value={socialUrl}
                    onChange={(event) => setSocialUrl(event.target.value)}
                    placeholder="https://instagram.com/yourname"
                    inputMode="url"
                    aria-label="Social profile URL"
                    className="flex-1 h-10 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 text-xs text-gray-900 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={socialBusy || !socialUrl.trim()}
                    onClick={() => void addSocialLink()}
                    className="h-10 px-4 rounded-xl bg-accent-500 text-white text-xs font-bold disabled:opacity-50"
                  >
                    Add link
                  </button>
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm p-5">
                <h2 className="text-base font-bold text-gray-900 dark:text-white mb-3">Share / Exchange / Redeem</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
                    These are your VCard action points. Tap one to see everything you can share, exchange or redeem and
                    complete it from here.
                </p>
                <div className="mt-4">
                    <VCardActions onAction={setModalAction} />
                </div>
            </div>

          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-base font-bold text-gray-900 dark:text-white">My Level &amp; Progress</h2>
              <Link to="/c/progress" className="text-xs font-bold text-accent-600 dark:text-accent-400 hover:underline">
                View all →
              </Link>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-amber-100 text-amber-900 px-2.5 py-1 text-xs font-bold dark:bg-amber-500/20 dark:text-amber-200">
                {progression?.current_tier?.name || profile.membership}
              </span>
              <span className="text-xs text-gray-500 dark:text-gray-400">{profile.membershipStatus}</span>
            </div>
            <div className="mt-3 rounded-xl bg-gray-50 p-3 dark:bg-gray-800/60">
              <p className="text-xs font-semibold text-gray-500 dark:text-gray-400">Next level</p>
              <p className="mt-0.5 text-sm font-extrabold text-gray-900 dark:text-white">
                {progression?.next_tier?.name || nextMembership}
              </p>
              {progression && progression.rules[0] && (
                <div className="mt-2 space-y-1">
                  <div className="flex justify-between text-xs text-gray-600 dark:text-gray-300">
                    <span className="capitalize">{progression.rules[0].metric.replace(/_/g, ' ')}</span>
                    <span>{progression.rules[0].current_value} / {progression.rules[0].threshold}</span>
                  </div>
                  <div className="h-2 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
                    <div className="h-full rounded-full bg-accent-500" style={{ width: `${Math.min(100, progression.rules[0].progress_percent)}%` }} />
                  </div>
                </div>
              )}
            </div>
            <button
              onClick={() => setProgressOpen(true)}
              className="mt-3 min-h-[42px] w-full rounded-xl border border-accent-200 px-3 py-2 text-xs font-bold text-accent-600 hover:bg-accent-50 dark:border-accent-500/30 dark:text-accent-400 dark:hover:bg-accent-500/10"
            >
              View progression
            </button>
          </div>

          {businessCards.length > 0 && (
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm p-5">
              <h2 className="text-base font-bold text-gray-900 dark:text-white mb-1">Business cards</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">Cards issued to you by businesses you connect with.</p>
              <div className="space-y-2">
                {businessCards.map((card) => (
                  <Link
                    key={card.id}
                    to={`/c/${card.slug}`}
                    className="flex items-center gap-3 rounded-xl border border-gray-100 px-3 py-2.5 hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-800/50"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-50 text-accent-600 dark:bg-accent-500/10 dark:text-accent-400">
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" /></svg>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-gray-900 dark:text-white">{card.name || card.business}</span>
                      <span className="block truncate text-xs text-gray-600 dark:text-gray-300">{card.business || card.type}</span>
                    </span>
                    <svg className="h-4 w-4 shrink-0 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                  </Link>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900 dark:text-white">Wallet &amp; eCards at a glance</h2>
              <Link to="/c/ecards" className="text-xs font-bold text-accent-600 dark:text-accent-400 hover:underline">My eCards →</Link>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { label: 'Points', value: profile.wallet.points.toString() },
                { label: 'Cashback', value: `£${profile.wallet.cashback.toFixed(0)}` },
                { label: 'eCards', value: profile.wallet.vouchers.toString() },
              ].map((w) => (
                <div key={w.label} className="rounded-xl bg-gray-50 dark:bg-gray-800/60 p-3 text-center">
                  <p className="text-lg font-extrabold text-gray-900 dark:text-white">{w.value}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">{w.label}</p>
                </div>
              ))}
            </div>
          </div>

          <ComingSoonSection audience="consumer" title="Coming Soon for Members" compact />
        </div>
      </div>

      <VCardActionModal
        open={!!modalAction}
        action={modalAction}
        onClose={() => setModalAction(null)}
        profile={profile}
        exchange={exchange}
        redeem={redeem}
      />

      <MembershipProgressionModal
        open={progressOpen}
        onClose={() => setProgressOpen(false)}
        profile={profile}
        progression={progression}
        current={currentMembership}
        target={progression?.next_tier?.name}
      />
    </div>
  )
}
