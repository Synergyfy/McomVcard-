/* ------------------------------------------------------------------ */
/*  System-generated QR customization (the QR Customizer page).        */
/*  In-memory working state (zero localStorage).                       */
/* ------------------------------------------------------------------ */

export interface QrCustomization {
  qrType: string
  qrDestination: string
  qrDynamic: string
  qrColor: string
  qrBgColor: string
  qrLogo: string
  qrStyle: string
  pending?: boolean
}

export const DEFAULT_QR_CUSTOMIZATION: QrCustomization = {
  qrType: 'Open this VCard',
  qrDestination: '',
  qrDynamic: 'true',
  qrColor: '#111827',
  qrBgColor: '#ffffff',
  qrLogo: '',
  qrStyle: 'square',
  pending: false,
}

let memoryQrCustomization: QrCustomization = { ...DEFAULT_QR_CUSTOMIZATION }

export async function fetchQrCustomization(): Promise<QrCustomization> {
  return { ...memoryQrCustomization }
}

export function getQrCustomization(): QrCustomization {
  return { ...memoryQrCustomization }
}

export function setQrCustomization(c: QrCustomization) {
  memoryQrCustomization = { ...DEFAULT_QR_CUSTOMIZATION, ...c, pending: true }
}

export function consumeQrCustomization(): QrCustomization | null {
  if (!memoryQrCustomization.pending) return null
  memoryQrCustomization = { ...memoryQrCustomization, pending: false }
  return { ...memoryQrCustomization }
}

/* ------------------------------------------------------------------ */
/*  Builder draft — keeps the template builder state across navigation */
/*  to the QR Customizer page (in-memory only, zero localStorage).     */
/* ------------------------------------------------------------------ */

export interface BuilderDraftCentre {
  id: string
  name: string
  enabled: boolean
  showTitle: boolean
  fontSize: number
  password: string
  hint: string
  lockedMessage: string
  contentMode?: 'items' | 'webhook' | 'link' | 'integration'
  contentTitle?: string
  items?: Record<string, string | undefined>[]
  webhookUrl?: string
  description?: string
  linkLabel?: string
  linkUrl?: string
  integrationPlatform?: string
  integrationEnabled?: boolean
}

export interface BuilderDraft {
  editingId: number | null
  templateName: string
  templateType: 'business' | 'consumer'
  templateCategory: string
  layoutPreset: string
  templateUses?: string[]
  seasons?: string[]
  sectors?: string[]
  assignment?: {
    audience?: 'business' | 'consumer'
    requiredTierNames?: string[]
  }
  activeStep: string
  sections: Array<{
    uid: string
    schemaId: string
    name: string
    enabled: boolean
    values: Record<string, string>
    items: Record<string, Record<string, string>[]>
    blocks: Array<{ id: number; type: string; values: Record<string, string>; options: string[]; formats: string[] }>
    fontSize?: number
    order?: string[]
    locked?: boolean
    fieldAccess?: Record<string, boolean>
  }>
  centres?: BuilderDraftCentre[]
}

let memoryBuilderDraft: BuilderDraft | null = null

export function saveBuilderDraft(d: BuilderDraft) {
  memoryBuilderDraft = d
}

export function loadBuilderDraft(): BuilderDraft | null {
  return memoryBuilderDraft
}

export function clearBuilderDraft() {
  memoryBuilderDraft = null
}
