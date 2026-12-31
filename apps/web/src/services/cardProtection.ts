import api from './api'

export type ProtectedSectionKey = 'services' | 'appointments' | 'wallet' | 'rewards' | 'exchange' | 'redeem' | 'offers'

export type AccessExpiry = 'never' | 'today' | 'week' | 'month'

export interface CardProtectionState {
  enabled: boolean
  hasPassword: boolean
  protectedSections: Record<ProtectedSectionKey, boolean>
  accessExpiry: AccessExpiry
  expiresAt: string | null
  hint?: string | null
}

export interface UnlockPublicCardResult {
  unlocked: boolean
  unlock_token?: string
  expires_in?: number
  sections?: unknown[]
}

export const PROTECTED_SECTION_LABELS: Record<ProtectedSectionKey, string> = {
  services: 'Services',
  appointments: 'Appointments',
  wallet: 'Wallet',
  rewards: 'Rewards',
  exchange: 'Exchange',
  redeem: 'Redeem',
  offers: 'Offers',
}

export const PASSCODE_LENGTH = 6

export function isValidPasscode(value: string): boolean {
  return /^\d{6}$/.test(value)
}

export const ACCESS_EXPIRY_LABELS: Record<AccessExpiry, string> = {
  never: 'Never',
  today: 'Today',
  week: '1 Week',
  month: '1 Month',
}

const DEFAULT_SECTIONS: Record<ProtectedSectionKey, boolean> = {
  services: true,
  appointments: true,
  wallet: true,
  rewards: true,
  exchange: true,
  redeem: true,
  offers: true,
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const slugByCardId = new Map<string, string>()

function defaultState(): CardProtectionState {
  return {
    enabled: false,
    hasPassword: false,
    protectedSections: { ...DEFAULT_SECTIONS },
    accessExpiry: 'never',
    expiresAt: null,
    hint: null,
  }
}

function computeExpiryIso(accessExpiry: AccessExpiry): string | null {
  if (accessExpiry === 'never') return null
  const now = new Date()
  if (accessExpiry === 'today') now.setHours(23, 59, 59, 999)
  else if (accessExpiry === 'week') now.setDate(now.getDate() + 7)
  else if (accessExpiry === 'month') now.setMonth(now.getMonth() + 1)
  return now.toISOString()
}

function inferAccessExpiry(accessExpiryRaw: string | undefined, expiresAt: string | null): AccessExpiry {
  if (!accessExpiryRaw || accessExpiryRaw === 'never' || !expiresAt) return 'never'
  const diffMs = new Date(expiresAt).getTime() - Date.now()
  if (diffMs <= 24 * 60 * 60 * 1000) return 'today'
  if (diffMs <= 8 * 24 * 60 * 60 * 1000) return 'week'
  return 'month'
}

function mapApiAccessToState(raw: Record<string, any> | null | undefined): CardProtectionState {
  if (!raw) return defaultState()
  const sectionIds = Array.isArray(raw.protected_section_ids) ? (raw.protected_section_ids as string[]) : null
  const sectionMapRaw = (raw.protected_sections as Record<string, boolean> | null) ?? null

  const protectedSections: Record<ProtectedSectionKey, boolean> = { ...DEFAULT_SECTIONS }
  for (const key of Object.keys(DEFAULT_SECTIONS) as ProtectedSectionKey[]) {
    if (sectionMapRaw && typeof sectionMapRaw[key] === 'boolean') {
      protectedSections[key] = sectionMapRaw[key]
    } else if (sectionIds) {
      protectedSections[key] = sectionIds.includes(key)
    }
  }

  const expiresAt = raw.expires_at ? new Date(raw.expires_at).toISOString() : null
  return {
    enabled: Boolean(raw.is_enabled),
    hasPassword: Boolean(raw.is_enabled || raw.has_password),
    protectedSections,
    accessExpiry: inferAccessExpiry(raw.access_expiry, expiresAt),
    expiresAt,
    hint: raw.hint ?? null,
  }
}

function toProtectedSectionIds(sections: Record<ProtectedSectionKey, boolean>): string[] {
  return (Object.keys(sections) as ProtectedSectionKey[]).filter((k) => sections[k])
}

async function resolveSlug(cardIdOrSlug: string): Promise<string> {
  if (!UUID_RE.test(cardIdOrSlug)) return cardIdOrSlug
  const cached = slugByCardId.get(cardIdOrSlug)
  if (cached) return cached
  try {
    const res = await api.get<{ slug?: string }>(`/cards/${cardIdOrSlug}`)
    const slug = res.data?.slug
    if (slug) {
      slugByCardId.set(cardIdOrSlug, slug)
      return slug
    }
  } catch {
    // ignore
  }
  return cardIdOrSlug
}

export const cardProtectionService = {
  async getState(cardIdOrSlug: string): Promise<CardProtectionState> {
    if (UUID_RE.test(cardIdOrSlug)) {
      try {
        const res = await api.get(`/cards/${cardIdOrSlug}/access`)
        return mapApiAccessToState(res.data)
      } catch (err: any) {
        const status = err?.response?.status
        if (status === 404) return defaultState()
        // If unauthenticated/forbidden on private endpoint, fall back to public resolved view if possible
      }
    }

    try {
      const res = await api.get<{ id?: string; slug?: string; access?: Record<string, any> | null }>(
        `/cards/public/${encodeURIComponent(cardIdOrSlug)}/resolved`,
      )
      if (res.data?.id && res.data?.slug) {
        slugByCardId.set(res.data.id, res.data.slug)
      }
      return mapApiAccessToState(res.data?.access ?? null)
    } catch {
      return defaultState()
    }
  },

  async enable(cardId: string, password: string, accessExpiry: AccessExpiry = 'never'): Promise<CardProtectionState> {
    const expiresAt = computeExpiryIso(accessExpiry)
    const payload = {
      is_enabled: true,
      password,
      access_expiry: accessExpiry === 'never' ? 'never' : 'until',
      ...(expiresAt ? { expires_at: expiresAt } : {}),
    }

    try {
      const res = await api.patch(`/card-access/${cardId}`, payload)
      return mapApiAccessToState(res.data)
    } catch (err: any) {
      if (err?.response?.status === 404) {
        const res = await api.post(`/cards/${cardId}/access`, {
          ...payload,
          protected_sections: { ...DEFAULT_SECTIONS },
          protected_section_ids: toProtectedSectionIds(DEFAULT_SECTIONS),
        })
        return mapApiAccessToState(res.data)
      }
      throw err
    }
  },

  async updateAccess(cardId: string, accessExpiry: AccessExpiry): Promise<CardProtectionState> {
    const expiresAt = computeExpiryIso(accessExpiry)
    const payload = {
      access_expiry: accessExpiry === 'never' ? 'never' : 'until',
      expires_at: expiresAt,
    }
    const res = await api.patch(`/card-access/${cardId}`, payload)
    return mapApiAccessToState(res.data)
  },

  async disable(cardId: string): Promise<CardProtectionState> {
    try {
      await api.delete(`/card-access/${cardId}`)
    } catch (err: any) {
      if (err?.response?.status !== 404) throw err
    }
    return defaultState()
  },

  async changePassword(cardId: string, newPassword: string): Promise<CardProtectionState> {
    const res = await api.patch(`/card-access/${cardId}`, { password: newPassword })
    return mapApiAccessToState(res.data)
  },

  async setSections(cardId: string, patch: Partial<Record<ProtectedSectionKey, boolean>>): Promise<CardProtectionState> {
    const current = await this.getState(cardId)
    const nextSections = { ...current.protectedSections, ...patch }
    const res = await api.patch(`/card-access/${cardId}`, {
      protected_sections: nextSections,
      protected_section_ids: toProtectedSectionIds(nextSections),
    })
    return mapApiAccessToState(res.data)
  },

  async unlockPublicCard(slugOrCardId: string, password: string): Promise<UnlockPublicCardResult> {
    const slug = await resolveSlug(slugOrCardId)
    const res = await api.post<UnlockPublicCardResult>(`/cards/public/${encodeURIComponent(slug)}/unlock`, {
      password,
    })
    return res.data
  },

  async verify(slugOrCardId: string, password: string): Promise<boolean> {
    try {
      const result = await this.unlockPublicCard(slugOrCardId, password)
      return Boolean(result?.unlocked)
    } catch {
      return false
    }
  },

  async isExpired(cardIdOrSlug: string): Promise<boolean> {
    const s = await this.getState(cardIdOrSlug)
    if (!s.enabled || !s.expiresAt) return false
    return Date.now() > new Date(s.expiresAt).getTime()
  },
}
