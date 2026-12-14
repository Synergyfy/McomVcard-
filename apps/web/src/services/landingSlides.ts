/* ------------------------------------------------------------------ */
/*  Landing page hero sliders.                                         */
/*  Dead `/register` CTAs fixed to `/onboarding/mcom-solutions`.       */
/*  Zero localStorage, zero Math.random().                             */
/* ------------------------------------------------------------------ */

export type LandingPageId = 'general' | 'business' | 'consumer'
export type SlideTheme = 'orange' | 'blue' | 'purple'
export type SlideMediaType = 'vector' | 'image' | 'gif' | 'video'

export interface LandingSlide {
  id: string
  badge: string
  title: string
  titleAccent: string
  description: string
  ctaLabel?: string
  ctaTo?: string
  secondaryLabel?: string
  secondaryTo?: string
  mediaType: SlideMediaType
  imageKey?: LandingPageId
  imageUrl?: string
  theme: SlideTheme
  enabled: boolean
  order: number
}

let slideSeq = 0
function uid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  slideSeq += 1
  return `slide-${Date.now()}-${slideSeq}`
}

const generalSlides: Omit<LandingSlide, 'id' | 'mediaType'>[] = [
  {
    badge: 'MCOM VCard — more than a digital card',
    title: 'One card that carries your business,',
    titleAccent: 'your rewards and your people.',
    description:
      'MCOM VCard is the digital card, vCard and reward platform. Businesses build and share them. Customers collect them from the businesses they trust — cashback, coupons, deals and family & friends all live on one card.',
    ctaLabel: 'Start Your Business',
    ctaTo: '/onboarding/mcom-solutions',
    secondaryLabel: "I'm a Consumer",
    secondaryTo: '/consumer',
    imageKey: 'general',
    theme: 'orange',
    enabled: true,
    order: 0,
  },
  {
    badge: 'For businesses',
    title: 'Create, publish and reward with',
    titleAccent: 'one digital card.',
    description:
      'Build digital business cards and vCards, issue them to your customers, and run rewards, cashback and campaigns on the cards they keep. One membership — Bronze, Silver, Gold or Platinum.',
    ctaLabel: 'Start Your Business',
    ctaTo: '/onboarding/mcom-solutions',
    secondaryLabel: 'View Memberships',
    secondaryTo: '/membership?audience=business',
    imageKey: 'business',
    theme: 'blue',
    enabled: true,
    order: 1,
  },
  {
    badge: 'For consumers',
    title: 'Collect cashback, coupons and rewards',
    titleAccent: 'from the businesses you trust.',
    description:
      'Get your card from a participating business you trust. Collect cashback, coupons, deals and rewards — and share Family & Friends cards with the people who matter. No subscription to enter.',
    ctaLabel: 'Find a Business',
    ctaTo: '/find-a-business',
    secondaryLabel: 'Explore Consumer Cards',
    secondaryTo: '/consumer',
    imageKey: 'consumer',
    theme: 'purple',
    enabled: true,
    order: 2,
  },
]

const businessSlides: Omit<LandingSlide, 'id' | 'mediaType'>[] = [
  {
    badge: 'For businesses',
    title: "Your customers' card.",
    titleAccent: 'Your rewards. Your brand.',
    description:
      'Create digital business cards and vCards, issue them to your customers, and put rewards, cashback and campaigns on the cards they keep. One membership — Bronze, Silver, Gold or Platinum — with Standard, Pro or Pro+ access.',
    ctaLabel: 'Start Your Business',
    ctaTo: '/onboarding/mcom-solutions',
    secondaryLabel: 'View Memberships',
    secondaryTo: '/membership?audience=business',
    imageKey: 'business',
    theme: 'blue',
    enabled: true,
    order: 0,
  },
  {
    badge: 'One membership',
    title: 'Bronze, Silver, Gold or Platinum',
    titleAccent: 'with Standard, Pro or Pro+ access.',
    description:
      'Pick the level that fits your goals. 90-day, 180-day and annual access — all configured by MCOM, always up to date. Grow from a single card to full reward, campaign and booking management.',
    ctaLabel: 'View Memberships',
    ctaTo: '/membership?audience=business',
    secondaryLabel: 'Start Your Business',
    secondaryTo: '/onboarding/mcom-solutions',
    imageKey: 'general',
    theme: 'orange',
    enabled: true,
    order: 1,
  },
  {
    badge: 'Keep customers coming back',
    title: 'Rewards, cashback and campaigns',
    titleAccent: 'on the cards they keep.',
    description:
      'Run seasonal campaigns, issue rewards, and track bookings and analytics — all from one membership. Every campaign is configurable and always up to date from the catalog.',
    ctaLabel: 'Start Your Business',
    ctaTo: '/onboarding/mcom-solutions',
    secondaryLabel: 'Explore Rewards',
    secondaryTo: '/features/seasonal',
    imageKey: 'consumer',
    theme: 'purple',
    enabled: true,
    order: 2,
  },
]

const consumerSlides: Omit<LandingSlide, 'id' | 'mediaType'>[] = [
  {
    badge: 'For consumers',
    title: 'Your MCOMVCard.',
    titleAccent: 'Cashback, rewards and your people — in one place.',
    description:
      'Get your card from a participating business you trust. Collect cashback, coupons, deals and rewards — and share Family & Friends cards with the people who matter.',
    ctaLabel: 'Find a Business',
    ctaTo: '/find-a-business',
    secondaryLabel: 'What You Can Collect',
    secondaryTo: '/features/consumer',
    imageKey: 'consumer',
    theme: 'purple',
    enabled: true,
    order: 0,
  },
  {
    badge: 'Family & Friends',
    title: 'Share cards with',
    titleAccent: 'the people who matter.',
    description:
      'Your membership includes family cards and friend cards. Allocate them from your wallet so the whole family collects cashback, vouchers and rewards together.',
    ctaLabel: 'Find a Business',
    ctaTo: '/find-a-business',
    secondaryLabel: 'Explore Consumer Cards',
    secondaryTo: '/consumer',
    imageKey: 'general',
    theme: 'orange',
    enabled: true,
    order: 1,
  },
  {
    badge: 'Free to collect',
    title: 'Cashback, vouchers, coupons and deals',
    titleAccent: 'collected from businesses you trust.',
    description:
      'No subscription to enter. Walk into a participating business, receive your consumer card, and explore your MCOMVCard wallet of cashback, rewards and family & friends.',
    ctaLabel: 'Find a Business',
    ctaTo: '/find-a-business',
    secondaryLabel: 'View Memberships',
    secondaryTo: '/membership?audience=consumer',
    imageKey: 'business',
    theme: 'blue',
    enabled: true,
    order: 2,
  },
]

const DEFAULT_SLIDES: Record<LandingPageId, Omit<LandingSlide, 'id' | 'mediaType'>[]> = {
  general: generalSlides,
  business: businessSlides,
  consumer: consumerSlides,
}

export function defaultLandingSlides(pageId: LandingPageId): LandingSlide[] {
  return DEFAULT_SLIDES[pageId].map((s) => ({ ...s, id: uid(), mediaType: 'vector' }))
}

let slidesMemory: Record<LandingPageId, LandingSlide[]> = {
  general: [],
  business: [],
  consumer: [],
}

export function loadLandingSlides(pageId: LandingPageId): LandingSlide[] {
  const slides = slidesMemory[pageId]
  if (slides.length === 0) return defaultLandingSlides(pageId)
  return slides.filter((s) => s.order >= 0 && s.enabled).sort((a, b) => a.order - b.order)
}

export function loadAllLandingSlides(): Record<LandingPageId, LandingSlide[]> {
  const result = {} as Record<LandingPageId, LandingSlide[]>
  for (const pageId of Object.keys(slidesMemory) as LandingPageId[]) {
    const list = slidesMemory[pageId].length ? slidesMemory[pageId] : defaultLandingSlides(pageId)
    result[pageId] = list.slice().sort((a, b) => a.order - b.order)
  }
  return result
}

export function saveLandingSlide(pageId: LandingPageId, slide: LandingSlide) {
  const list = slidesMemory[pageId]
  const idx = list.findIndex((s) => s.id === slide.id)
  slidesMemory = {
    ...slidesMemory,
    [pageId]: idx >= 0 ? list.map((s) => (s.id === slide.id ? slide : s)) : [...list, slide],
  }
}

export function deleteLandingSlide(pageId: LandingPageId, slideId: string) {
  slidesMemory = {
    ...slidesMemory,
    [pageId]: slidesMemory[pageId].filter((s) => s.id !== slideId),
  }
}

export function resetLandingSlides(pageId: LandingPageId): LandingSlide[] {
  const fresh = defaultLandingSlides(pageId)
  slidesMemory = { ...slidesMemory, [pageId]: fresh }
  return fresh
}

export function resetAllLandingSlides() {
  slidesMemory = { general: [], business: [], consumer: [] }
}
