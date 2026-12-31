import type { LandingPageId } from './landingSlides'

/* ------------------------------------------------------------------ */
/*  Landing page content embeds.                                       */
/*  In-memory working buffer synced with `/admin/front-cms` (zero      */
/*  localStorage, zero Math.random()).                                 */
/* ------------------------------------------------------------------ */

export type EmbedType = 'iframe' | 'html'
export type EmbedRegion = 'hero' | 'body' | 'footer'
export type EmbedPlacement = 'top' | 'bottom'

export interface ContentEmbed {
  id: string
  pageId: LandingPageId
  label: string
  type: EmbedType
  region: EmbedRegion
  placement: EmbedPlacement
  url: string
  html: string
  height: number
  enabled: boolean
  order: number
}

let embedsMemory: ContentEmbed[] = []

export function loadContentEmbeds(pageId: LandingPageId): ContentEmbed[] {
  return embedsMemory
    .filter((e) => e.pageId === pageId && e.enabled)
    .sort((a, b) => a.order - b.order)
}

export function loadAllContentEmbeds(): ContentEmbed[] {
  return [...embedsMemory].sort((a, b) => a.order - b.order)
}

export function saveContentEmbed(embed: ContentEmbed) {
  const idx = embedsMemory.findIndex((e) => e.id === embed.id)
  embedsMemory =
    idx >= 0 ? embedsMemory.map((e) => (e.id === embed.id ? embed : e)) : [...embedsMemory, embed]
}

export function deleteContentEmbed(embedId: string) {
  embedsMemory = embedsMemory.filter((e) => e.id !== embedId)
}

export function resetContentEmbeds() {
  embedsMemory = []
}
