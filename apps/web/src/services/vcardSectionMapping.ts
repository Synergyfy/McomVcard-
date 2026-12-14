import type { VCardSection, VCardCentreControl } from './businessApi'
import type { BizSectionState } from './businessVCardEditorStore'
import { BIZ_SECTIONS, BIZ_SECTION_CENTRES } from './businessVCardEditorStore'
import { BIZ_CARD_SECTIONS } from './businessCardEditorStore'
import type { CardFaces, CardSectionState } from './cardTemplateStore'
import { buildDefaultCentreConfigs, type CentreConfig } from '../pages/admin/card-management/TemplateBuilderPage'

/**
 * Shared mapping between API card sections and the two preview models used by
 * the business dashboard and the public card page.
 *
 * Keeping this in one place means My VCard, My Card, the admin preview and the
 * customer-facing page all render the same Admin-authored content.
 */

export interface SectionMappingOptions {
  /** Public URL used by QR sections inside the card. */
  publicUrl?: string
}

export function apiSectionsToBizStates(
  sections: VCardSection[] | undefined,
  options: SectionMappingOptions = {},
): BizSectionState[] {
  return (sections ?? []).map((section) => {
    const raw = (section.content ?? {}) as Record<string, unknown>
    const values = { ...(((raw.values ?? raw) as Record<string, string>) || {}) }
    const items = { ...(((raw.items ?? {}) as Record<string, Record<string, string>[]>) || {}) }
    const fieldAccess = raw.fieldAccess && typeof raw.fieldAccess === 'object'
      ? Object.fromEntries(
          Object.entries(raw.fieldAccess as Record<string, unknown>).map(([key, allowed]) => [key, allowed === true]),
        )
      : undefined
    const defaultLocked = BIZ_SECTIONS.find(d => d.id === section.schema_id)?.locked === true

    if (section.schema_id === 'qr' && options.publicUrl) {
      values.qrDestination = options.publicUrl
      if (!values.qrType) values.qrType = 'Open this VCard'
    }

    return {
      uid: section.id,
      schemaId: section.schema_id,
      name: section.name,
      enabled: section.enabled,
      values,
      items,
      blocks: (Array.isArray(raw.blocks) ? raw.blocks : []) as BizSectionState['blocks'],
      order: Array.isArray(raw.order) ? (raw.order as string[]) : undefined,
      /* Older cards stored no field access — keep the original schema lock
         for those. Newer templates carry explicit per-field access. */
      locked: section.locked || (fieldAccess == null && defaultLocked),
      blocksAllowed: !section.locked,
      fieldAccess,
      centre: (raw.centre as string | undefined) ?? BIZ_SECTION_CENTRES[section.schema_id] ?? 'other',
    }
  })
}

function faceOf(schemaId: string, content?: Record<string, unknown>): 'front' | 'back' {
  const explicit = content?.face
  if (explicit === 'front' || explicit === 'back') return explicit
  return BIZ_CARD_SECTIONS.find((definition) => definition.id === schemaId)?.face ?? 'front'
}

export function apiSectionsToFaces(
  sections: VCardSection[] | undefined,
  options: SectionMappingOptions = {},
): CardFaces {
  const toState = (section: VCardSection): CardSectionState => {
    const raw = (section.content ?? {}) as Record<string, unknown>
    const values = { ...(((raw.values ?? raw) as Record<string, string>) || {}) }
    const items = { ...(((raw.items ?? {}) as Record<string, Record<string, string>[]>) || {}) }

    if (section.schema_id === 'qr' && options.publicUrl) {
      values.url = options.publicUrl
    }

    return {
      uid: section.id,
      face: faceOf(section.schema_id, raw),
      schemaId: section.schema_id,
      name: section.name,
      enabled: section.enabled,
      values,
      items,
      blocks: (Array.isArray(raw.blocks) ? raw.blocks : []) as CardSectionState['blocks'],
      layout: raw.layout as CardSectionState['layout'],
      fontSize: typeof raw.fontSize === 'number' ? raw.fontSize : undefined,
    }
  }

  const enabled = (sections ?? []).filter((section) => section.enabled !== false)
  return {
    front: enabled.filter((section) => faceOf(section.schema_id, section.content as Record<string, unknown>) === 'front').map(toState),
    back: enabled.filter((section) => faceOf(section.schema_id, section.content as Record<string, unknown>) === 'back').map(toState),
  }
}

export function apiCentreControlsToConfigs(
  controls: VCardCentreControl[] | undefined,
): Record<string, CentreConfig> {
  const defaults = buildDefaultCentreConfigs()
  // `buildDefaultCentreConfigs()` supplies authoring starter content for the
  // Admin template builder. That content must never be rendered as if it were
  // real customer data, so public and preview surfaces start empty and only
  // apply settings that were actually saved on the card/template.
  for (const centre of Object.values(defaults)) {
    centre.items = []
  }
  for (const control of controls ?? []) {
    const current = defaults[control.centre_id] ?? defaults.other
    const settings = (control.settings ?? {}) as Partial<CentreConfig>
    defaults[control.centre_id] = {
      ...current,
      ...settings,
      id: control.centre_id,
      enabled: control.enabled !== false && settings.enabled !== false,
      items: Array.isArray(settings.items) ? settings.items : [],
    }
  }
  return defaults
}
