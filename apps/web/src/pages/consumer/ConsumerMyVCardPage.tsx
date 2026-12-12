import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import { consumerService } from '../../services/consumer'
import type { ConsumerProfile, ExchangeItem } from '../../services/consumer'
import { businessService } from '../../services/businessApi'
import type { BizSectionState } from '../../services/businessVCardEditorStore'
import { apiCentreControlsToConfigs, apiSectionsToBizStates } from '../../services/vcardSectionMapping'
import { publicCardUrl } from '../../services/publicUrls'
import MembershipProgressionModal, { buildLadder, parseMembership } from '../../components/consumer/MembershipProgressionModal'
import ScrollingVCard from '../../components/common/ScrollingVCard'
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
    { type: 'Website', label: 'Website', value: p.cardId ? `${window.location.origin}/c/${p.cardId}` : '' },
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

  const loadVCard = () => {
    setLoading(true)
    setError(false)
    Promise.all([consumerService.getProfile(), consumerService.getExchangeItems(), consumerService.getRedeemItems()])
      .then(([p, ex, rd]) => {
        setProfile(p)
        setExchange(ex)
        setRedeem(rd)
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadVCard()
  }, [])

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

  const sections = useMemo(
    () => assignedSections ?? (profile ? buildConsumerSections(profile, exchange) : []),
    [assignedSections, profile, exchange, redeem]
  )
  const centres = useMemo(
    () => assignedCentres ?? (profile ? buildConsumerCentres(exchange, redeem, profile) : undefined),
    [assignedCentres, profile, exchange, redeem]
  )

  const membershipLadder = buildLadder()
  const parsedMembership = profile ? parseMembership(profile.membership) : { level: 'Bronze', tier: 'Standard' }
  const currentMembership = `${parsedMembership.level} ${parsedMembership.tier}`
  const currentMembershipIndex = Math.max(
    0,
    membershipLadder.findIndex((entry) => entry.toLowerCase() === currentMembership.toLowerCase()),
  )
  const nextMembership = membershipLadder[Math.min(currentMembershipIndex + 1, membershipLadder.length - 1)]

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
              <h2 className="text-base font-bold text-gray-900 dark:text-white">Membership</h2>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-accent-50 px-2.5 py-1 text-[11px] font-bold text-accent-600 dark:bg-accent-500/10 dark:text-accent-400">
                {profile.membership}
              </span>
              <span className="text-xs text-gray-500 dark:text-gray-400">{profile.membershipStatus}</span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-gray-50 p-3 dark:bg-gray-800/60">
                <p className="text-[10px] font-semibold text-gray-400">Current</p>
                <p className="mt-0.5 text-sm font-extrabold text-gray-900 dark:text-white">{parsedMembership.level}</p>
              </div>
              <div className="rounded-xl bg-gray-50 p-3 dark:bg-gray-800/60">
                <p className="text-[10px] font-semibold text-gray-400">Next level</p>
                <p className="mt-0.5 text-sm font-extrabold text-gray-900 dark:text-white">{nextMembership}</p>
              </div>
            </div>
            <button
              onClick={() => setProgressOpen(true)}
              className="mt-3 min-h-[42px] w-full rounded-xl border border-accent-200 px-3 py-2 text-xs font-bold text-accent-600 hover:bg-accent-50 dark:border-accent-500/30 dark:text-accent-400 dark:hover:bg-accent-500/10"
            >
              View progression
            </button>
          </div>

          {(profile.savedCards ?? []).length > 0 && (
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm p-5">
              <h2 className="text-base font-bold text-gray-900 dark:text-white mb-1">Business cards</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">Cards issued to you by businesses you connect with.</p>
              <div className="space-y-2">
                {(profile.savedCards ?? []).map((card) => (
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
                      <span className="block truncate text-[11px] text-gray-500 dark:text-gray-400">{card.business || card.type}</span>
                    </span>
                    <svg className="h-4 w-4 shrink-0 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                  </Link>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm p-5">
            <h2 className="text-base font-bold text-gray-900 dark:text-white mb-3">Wallet at a glance</h2>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { label: 'Points', value: profile.wallet.points.toString() },
                { label: 'Cashback', value: `£${profile.wallet.cashback.toFixed(0)}` },
                { label: 'Vouchers', value: profile.wallet.vouchers.toString() },
              ].map((w) => (
                <div key={w.label} className="rounded-xl bg-gray-50 dark:bg-gray-800/60 p-3 text-center">
                  <p className="text-lg font-extrabold text-gray-900 dark:text-white">{w.value}</p>
                  <p className="text-[10px] text-gray-500 dark:text-gray-400 font-medium">{w.label}</p>
                </div>
              ))}
            </div>
          </div>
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
        current={currentMembership}
        target={nextMembership}
      />
    </div>
  )
}
