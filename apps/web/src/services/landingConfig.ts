/* ------------------------------------------------------------------ */
/*  Landing page configuration.                                        */
/*  Dead `/register` CTAs removed; routes point to real onboarding     */
/*  and discovery routes.                                              */
/* ------------------------------------------------------------------ */

export interface LandingVideoConfig {
  src: string
  title: string
  subtitle: string
  durationLabel?: string
}

export const LANDING_VIDEO: LandingVideoConfig = {
  src: '',
  title: 'Meet the MCOM VCard',
  subtitle:
    'One card that carries your business, your rewards and your family & friends — digital first, physical when you want it.',
  durationLabel: '2 min',
}

export interface CampaignOffer {
  active: boolean
  badge: string
  title: string
  description: string
  ctaLabel: string
  ctaTo: string
  entryPrice: number
  note: string
}

export const CAMPAIGN_OFFER: CampaignOffer = {
  active: false,
  badge: 'Campaign',
  title: 'Seasonal Business Campaigns',
  description:
    'Active campaign offers are configured in the MCOM catalog and appear here while live.',
  ctaLabel: 'Start your business',
  ctaTo: '/onboarding/mcom-solutions',
  entryPrice: 0,
  note: 'Configured from the backend campaign catalog.',
}

export interface SeasonalOffer {
  active: boolean
  badge: string
  title: string
  description: string
}

export const SEASONAL_OFFER: SeasonalOffer = {
  active: true,
  badge: 'Seasonal',
  title: 'Seasonal campaigns are configured by MCOM',
  description:
    'Businesses can run seasonal card and vCard campaigns with their own dates, colours and offers — administered from the catalog.',
}

export const LANDING_DURATIONS = ['90 days', '180 days', 'Annual'] as const
