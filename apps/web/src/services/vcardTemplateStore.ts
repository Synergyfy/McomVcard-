/* ------------------------------------------------------------------ */
/*  Business & Consumer VCard templates                                */
/*  Backed by `/admin/templates` & `/templates` with an in-memory      */
/*  working buffer (zero localStorage).                                */
/* ------------------------------------------------------------------ */

import { currentApi } from './serviceClient'

export interface StoredBlock {
  id: number
  type: string
  values: Record<string, string>
  options: string[]
  formats: string[]
}

export interface StoredSection {
  uid: string
  schemaId: string
  name: string
  enabled: boolean
  values: Record<string, string>
  items: Record<string, Record<string, string>[]>
  blocks: StoredBlock[]
  centre?: string
  order?: string[]
  locked?: boolean
  fieldAccess?: Record<string, boolean>
}

/* Centre-level configuration — name, visibility, title size, password,
   and per-centre content sources so each centre stays rich and never
   empty. Lives alongside `sections` so each centre can be toggled,
   renamed, titled on the card and password-protected independently. */
export interface StoredCentreConfig {
  id: string
  name: string
  enabled: boolean
  showTitle: boolean
  fontSize: number
  password: string
  hint: string
  lockedMessage: string
  /* Per-centre content source */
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

export interface StoredBuilder {
  templateName: string
  templateCategory: string
  layoutPreset: string
  templateUses?: string[]
  seasons?: string[]
  sectors?: string[]
  assignment?: {
    audience?: 'business' | 'consumer'
    requiredTierNames?: string[]
  }
  sections: StoredSection[]
  centres?: StoredCentreConfig[]
}

export interface StoredTemplate {
  id: number
  templateId: string
  name: string
  version: string
  description: string
  status: 'Published' | 'Draft' | 'Archived'
  targetType: 'business' | 'consumer'
  category: string
  industry: string
  layout: string
  lastUpdated: string
  createdDate: string
  updatedBy: string
  createdBy: string
  builder: StoredBuilder
}

let userTemplatesMemory: StoredTemplate[] = []

export async function fetchUserTemplates(type?: 'business' | 'consumer'): Promise<StoredTemplate[]> {
  try {
    const res = await currentApi().get<any[]>('/templates')
    const remote = Array.isArray(res.data) ? res.data : []
    const mapped: StoredTemplate[] = remote
      .filter((t) => (t.kind ?? 'vcard') === 'vcard')
      .map((t, index) => ({
        id: index + 21,
        templateId: t.code || t.slug || t.id,
        name: t.name,
        version: 'v1.0',
        description: t.description ?? '',
        status: t.status === 'published' ? 'Published' : t.status === 'archived' ? 'Archived' : 'Draft',
        targetType: t.is_consumer && !t.is_business ? 'consumer' : 'business',
        category: t.category ?? 'Standard',
        industry: 'General',
        layout: 'template',
        lastUpdated: 'Server',
        createdDate: 'Server',
        updatedBy: 'Admin',
        createdBy: 'Admin',
        builder: (t.content as StoredBuilder) ?? {
          templateName: t.name,
          templateCategory: t.category ?? 'Standard',
          layoutPreset: 'preset-1',
          sections: [],
        },
      }))
    userTemplatesMemory = mapped
  } catch {
    // ignore if unauthenticated
  }
  return type ? loadUserTemplatesByType(type) : loadUserTemplates()
}

export function loadUserTemplates(): StoredTemplate[] {
  return userTemplatesMemory
}

export function loadUserTemplatesByType(type: 'business' | 'consumer'): StoredTemplate[] {
  return loadUserTemplates().filter((t) => (t.targetType ?? 'business') === type)
}

function persist(list: StoredTemplate[]) {
  userTemplatesMemory = list
}

export function getUserTemplate(id: number): StoredTemplate | undefined {
  return loadUserTemplates().find((t) => t.id === id)
}

export function nextTemplateId(): number {
  const list = loadUserTemplates()
  return list.reduce((m, t) => Math.max(m, t.id), 20) + 1
}

export function nextTemplateNumber(prefix: string): string {
  const list = loadUserTemplates()
  const max = list.reduce((m, t) => {
    const n = parseInt(t.templateId.replace(prefix, ''), 10)
    return Number.isFinite(n) ? Math.max(m, n) : m
  }, 0)
  return String(Math.max(max + 1, 1)).padStart(6, '0')
}

export function upsertTemplate(input: StoredTemplate): StoredTemplate {
  const list = [...loadUserTemplates()]
  const idx = list.findIndex((t) => t.id === input.id)
  if (idx >= 0) list[idx] = input
  else list.unshift(input)
  persist(list)
  return input
}

export function archiveUserTemplate(id: number): boolean {
  const list = [...loadUserTemplates()]
  const idx = list.findIndex((t) => t.id === id)
  if (idx < 0) return false
  list.splice(idx, 1)
  persist(list)
  return true
}

export function deleteUserTemplate(id: number): boolean {
  const list = [...loadUserTemplates()]
  const idx = list.findIndex((t) => t.id === id)
  if (idx < 0) return false
  list.splice(idx, 1)
  persist(list)
  return true
}
