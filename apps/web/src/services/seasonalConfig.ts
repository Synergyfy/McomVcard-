import { loadSeasons, seasonStatus, getSeason, type Season } from './catalogStore'

/* ------------------------------------------------------------------ */
/*  Seasonal content framework — /features/seasonal, gifts and rewards. */
/*  Driven purely by `/seasons` from `catalogStore` (zero hardcoded    */
/*  demo campaign data).                                               */
/* ------------------------------------------------------------------ */

export type SeasonalEventType = 'gift' | 'reward' | 'promotion'

export interface SeasonalEvent {
  id: string
  name: string
  eventType: SeasonalEventType
  title: string
  message: string
  startDate?: string
  endDate?: string
  video?: { src: string; title: string; subtitle: string }
  image?: string
  eligibility?: string
  membershipNote?: string
  howItWorks?: string[]
  cta?: { label: string; to: string }
  relatedVCard?: string
  relatedCampaign?: string
}

export interface SeasonalContent {
  seasonId: string
  heroHeading: string
  heroTitle: string
  heroMessage: string
  video?: { src: string; title: string; subtitle: string }
  campaignName?: string
  purposeLabel?: string
  events?: SeasonalEvent[] | null
  primaryCta?: { label: string; to: string }
}

function placeholderContent(season: Season): SeasonalContent {
  return {
    seasonId: season.id,
    heroHeading: 'Current Season',
    heroTitle: season.name || 'Current Season',
    heroMessage:
      season.description ||
      'Seasonal gifts, rewards and promotions configured by MCOM appear here when a season is active.',
    campaignName: `${season.name} Programme`,
    purposeLabel: season.name,
    video: {
      src: '',
      title: `MCOM VCard — ${season.name}`,
      subtitle: 'The seasonal video for this period appears here once configured.',
    },
    events: null,
    primaryCta: { label: 'Find a participating business', to: '/find-a-business' },
  }
}

export function getActiveSeason(now = new Date()): Season | undefined {
  const seasons = loadSeasons()
  return seasons.find((s) => seasonStatus(s, now) === 'active')
}

export function getUpcomingSeason(now = new Date()): Season | undefined {
  const seasons = loadSeasons()
  return seasons.find((s) => seasonStatus(s, now) === 'upcoming')
}

export function getSeasonalContent(seasonId: string): SeasonalContent {
  const season = getSeason(seasonId)
  if (season) return placeholderContent(season)
  return placeholderContent({
    id: seasonId,
    name: 'Current Season',
    startDate: '',
    endDate: '',
    color: '#F97316',
    createdAt: '',
  })
}

export function getCurrentSeasonalContent(now = new Date()): SeasonalContent {
  const active = getActiveSeason(now)
  if (!active) {
    const upcoming = getUpcomingSeason(now)
    if (upcoming) {
      return {
        ...placeholderContent(upcoming),
        heroHeading: 'Next Up',
        heroMessage:
          `The next seasonal period on MCOM VCard is "${upcoming.name}". Gifts, rewards and campaigns for this season will be released here when the season begins.`,
      }
    }
    return placeholderContent({
      id: 'no-active-season',
      name: 'Seasonal Experiences',
      startDate: '',
      endDate: '',
      color: '#F97316',
      createdAt: '',
    })
  }
  return getSeasonalContent(active.id)
}

export function getSeasonalGiftEvents(content: SeasonalContent): SeasonalEvent[] {
  return (content.events ?? []).filter((e) => e.eventType === 'gift')
}

export function getSeasonalRewardEvents(content: SeasonalContent): SeasonalEvent[] {
  return (content.events ?? []).filter((e) => e.eventType === 'reward')
}

export function getSeasonalEvents(content: SeasonalContent): SeasonalEvent[] {
  return content.events ?? []
}

export function seasonalTypeLabel(kind: 'gift' | 'reward'): string {
  return kind === 'gift' ? 'Gifts' : 'Rewards'
}
