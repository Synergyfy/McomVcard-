import api from './api'
import { adminApi } from './adminAuth'
import type { StoredBuilder } from './vcardTemplateStore'

/* ------------------------------------------------------------------ */
/*  VCard builder templates — persisted in the backend so published     */
/*  templates, public previews and issued cards all share the same      */
/*  source of truth.                                                    */
/* ------------------------------------------------------------------ */

export interface RemoteVCardTemplate {
  id: string
  name: string
  slug: string
  code: string | null
  status: string
  category: string | null
  is_business: boolean
  is_consumer: boolean
  kind: 'vcard' | 'card' | string | null
  sections: Record<string, boolean> | null
  content: StoredBuilder | null
  usage: number
  fields: unknown[]
}

export interface SyncVCardTemplatePayload {
  code: string
  name: string
  description?: string
  category?: string
  status: 'published' | 'draft'
  target_type: 'business' | 'consumer'
  kind?: 'vcard' | 'card'
  content: StoredBuilder
}

function unwrap<T>(response: { data: { data?: T } }): T {
  return (response.data.data ?? response.data) as T
}

export const vcardTemplateApi = {
  async sync(payload: SyncVCardTemplatePayload): Promise<RemoteVCardTemplate> {
    const res = await adminApi.post('/admin/templates/sync', payload)
    return unwrap<RemoteVCardTemplate>(res)
  },

  async getByCode(code: string): Promise<RemoteVCardTemplate | null> {
    const res = await adminApi.get(`/admin/templates/by-code/${encodeURIComponent(code)}`)
    return unwrap<RemoteVCardTemplate>(res)
  },

  async getPublicByCode(code: string): Promise<RemoteVCardTemplate | null> {
    const res = await api.get(`/cards/public/templates/${encodeURIComponent(code)}`)
    return unwrap<RemoteVCardTemplate>(res)
  },
}
