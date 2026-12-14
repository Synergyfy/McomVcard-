import api from './api'
import {
  resetAllLandingSlides,
  saveLandingSlide,
  type LandingPageId,
  type LandingSlide,
} from './landingSlides'
import { resetContentEmbeds, saveContentEmbed, type ContentEmbed } from './contentEmbeds'

interface CmsEntry {
  key?: string
  value?: string
}

let loaded = false
let inFlight: Promise<void> | null = null

function applySlides(raw: string) {
  try {
    const parsed = JSON.parse(raw) as Partial<Record<LandingPageId, LandingSlide[]>>
    if (!parsed || typeof parsed !== 'object') return
    resetAllLandingSlides()
    for (const pageId of ['general', 'business', 'consumer'] as LandingPageId[]) {
      const list = Array.isArray(parsed[pageId]) ? parsed[pageId] : []
      for (const slide of list) saveLandingSlide(pageId, slide)
    }
  } catch {
    // ignore malformed CMS payload; defaults stay in place
  }
}

function applyEmbeds(raw: string) {
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return
    resetContentEmbeds()
    for (const embed of parsed) saveContentEmbed(embed as ContentEmbed)
  } catch {
    // ignore malformed CMS payload; defaults stay in place
  }
}

/**
 * Load Admin-managed landing slides and embeds once per browser session.
 * Public pages render the in-memory stores, so they must hydrate them from
 * the CMS before rendering. Admin pages use their own authenticated loader.
 */
export function ensureLandingCmsLoaded(): Promise<void> {
  if (loaded) return Promise.resolve()
  if (inFlight) return inFlight

  inFlight = api
    .get<CmsEntry[]>('/cms/landing')
    .then((res) => {
      const entries = Array.isArray(res.data) ? res.data : []
      for (const entry of entries) {
        if (entry?.key === 'hero_sliders' && typeof entry.value === 'string') applySlides(entry.value)
        if (entry?.key === 'content_embeds' && typeof entry.value === 'string') applyEmbeds(entry.value)
      }
      loaded = true
    })
    .catch(() => {
      // Keep defaults if the public CMS endpoint is unavailable.
    })
    .finally(() => {
      inFlight = null
    })

  return inFlight
}
