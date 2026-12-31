/* ------------------------------------------------------------------ */
/*  Participating businesses — consumer acquisition.                   */
/*                                                                     */
/*  Backed by GET /api/businesses/directory and                        */
/*  PATCH /api/admin/businesses/:id/featured (zero localStorage, zero  */
/*  hardcoded featured IDs, zero localhost:3001 fallback).             */
/* ------------------------------------------------------------------ */

import api from './api'
import { adminApi } from './adminAuth'
import { PLAN_LEVELS, type PlanLevel } from '../types/business'

export type MembershipTier = 'Standard' | 'Pro' | 'Pro+'

const MEMBERSHIP_TIERS: MembershipTier[] = ['Standard', 'Pro', 'Pro+']

function parseMembership(membership: string): { level: PlanLevel; tier: MembershipTier } {
  const lower = membership.toLowerCase()
  const level = PLAN_LEVELS.find((l) => lower.includes(l.toLowerCase())) ?? 'Bronze'
  const tier = MEMBERSHIP_TIERS.find((t) => lower.includes(t.toLowerCase())) ?? 'Standard'
  return { level, tier }
}

export interface ParticipatingBusiness {
  id: string
  slug?: string
  name: string
  industry: string
  address: string
  city: string
  description: string
  website: string
  logo?: string
  phone: string
  email: string
  verified: boolean
  initials: string
  membership: string
  membershipLevel: PlanLevel
  membershipTier: MembershipTier
  featured: boolean
  scans: number
  cards: number
  joined: string
}

export const PARTICIPATING_LEVELS: PlanLevel[] = ['Bronze', 'Silver', 'Gold', 'Platinum']
export const PARTICIPATING_TIERS: MembershipTier[] = ['Standard', 'Pro', 'Pro+']

let featuredMemoryIds = new Set<string>()

export function getFeaturedIds(): Set<string> {
  return new Set(featuredMemoryIds)
}

export function toggleFeatured(id: string): boolean {
  const on = !featuredMemoryIds.has(id)
  if (on) featuredMemoryIds.add(id)
  else featuredMemoryIds.delete(id)
  adminApi.patch(`/admin/businesses/${id}/featured`, { is_featured: on }).catch(() => {
    // revert on failure handled on next directory refresh
  })
  invalidateCache()
  return on
}

export async function toggleFeaturedAsync(id: string, isFeatured: boolean): Promise<boolean> {
  const res = await adminApi.patch<{ id: string; is_featured: boolean }>(`/admin/businesses/${id}/featured`, {
    is_featured: isFeatured,
  })
  if (res.data.is_featured) featuredMemoryIds.add(id)
  else featuredMemoryIds.delete(id)
  invalidateCache()
  return Boolean(res.data.is_featured)
}

function toCity(address: string): string {
  const parts = address.split(',').map((p) => p.trim())
  return parts.length > 1 ? parts[parts.length - 2] : parts[0] || ''
}

function toInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter((w) => /^[A-Za-z]/.test(w))
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('') || '?'
  )
}

function formatJoined(dateStr: string): string {
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return ''
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${months[d.getMonth()]} ${d.getFullYear()}`
}

interface ApiCategory {
  id: string
  name: string
}

interface ApiLocation {
  address: string | null
  city: string | null
}

interface ApiBusiness {
  id: string
  name: string
  slug: string
  description: string | null
  email: string | null
  phone: string | null
  website: string | null
  logo_url?: string | null
  status: string
  is_featured?: boolean
  membership?: string | null
  membership_level?: string | null
  membership_tier?: string | null
  scans?: number
  cards?: number
  category: ApiCategory | null
  sector?: string | null
  category_name?: string | null
  sub_category?: string | null
  locations: ApiLocation[]
  created_at: string
}

function mapApiBusiness(b: ApiBusiness): ParticipatingBusiness {
  const membership = [
    b.membership,
    [b.membership_level, b.membership_tier].filter(Boolean).join(' '),
  ]
    .find((v) => typeof v === 'string' && v.trim().length > 0)
    ?.trim() ?? ''
  const { level, tier } = parseMembership(membership)
  const address = b.locations?.[0]?.address || ''
  const city = b.locations?.[0]?.city || toCity(address)
  const featured = Boolean(b.is_featured)
  if (featured) featuredMemoryIds.add(b.id)

  return {
    id: b.id,
    slug: b.slug,
    name: b.name,
    industry: b.sector || b.category?.name || '',
    address,
    city,
    description: b.description || '',
    website: b.website || '',
    logo: b.logo_url ?? undefined,
    phone: b.phone || '',
    email: b.email || '',
    verified: b.status === 'active',
    initials: toInitials(b.name),
    membership,
    membershipLevel: level,
    membershipTier: tier,
    featured,
    scans: Number(b.scans ?? 0),
    cards: Number(b.cards ?? 0),
    joined: formatJoined(b.created_at),
  }
}

let cachedBusinesses: ParticipatingBusiness[] | null = null

async function fetchDirectory(): Promise<ParticipatingBusiness[]> {
  if (cachedBusinesses) return cachedBusinesses

  const res = await api.get<ApiBusiness[]>('/businesses/directory')
  const rows = Array.isArray(res.data) ? res.data : []
  featuredMemoryIds = new Set(rows.filter((r) => Boolean(r.is_featured)).map((r) => r.id))
  cachedBusinesses = rows.map(mapApiBusiness)
  return cachedBusinesses
}

function invalidateCache(): void {
  cachedBusinesses = null
}

export const participatingBusinessService = {
  async getAll(): Promise<ParticipatingBusiness[]> {
    return fetchDirectory()
  },

  async getById(idOrSlug: string): Promise<ParticipatingBusiness | undefined> {
    const businesses = await fetchDirectory()
    const match = businesses.find((x) => x.id === idOrSlug || x.slug === idOrSlug)
    if (match) return match
    try {
      const res = await api.get<ApiBusiness>(`/businesses/public/${encodeURIComponent(idOrSlug)}`)
      return res.data ? mapApiBusiness(res.data) : undefined
    } catch {
      return undefined
    }
  },

  async search(
    query: string,
    industry?: string,
    level?: PlanLevel,
    tier?: MembershipTier,
  ): Promise<ParticipatingBusiness[]> {
    const q = query.trim().toLowerCase()
    const res = await api.get<ApiBusiness[]>('/businesses/directory', {
      params: q ? { search: q } : undefined,
    })
    const businesses = (Array.isArray(res.data) ? res.data : []).map(mapApiBusiness)

    return businesses.filter((b) => {
      if (industry && b.industry !== industry) return false
      if (level && b.membershipLevel !== level) return false
      if (tier && b.membershipTier !== tier) return false
      return true
    })
  },

  refresh(): void {
    invalidateCache()
  },
}

export async function getParticipatingIndustries(): Promise<string[]> {
  const businesses = await fetchDirectory()
  return Array.from(new Set(businesses.map((b) => b.industry).filter(Boolean))).sort()
}

export async function getParticipatingCities(): Promise<string[]> {
  const businesses = await fetchDirectory()
  return Array.from(new Set(businesses.map((b) => b.city).filter(Boolean))).sort()
}

export async function getParticipatingBusinesses(): Promise<ParticipatingBusiness[]> {
  return participatingBusinessService.getAll()
}

export function joinedToDate(joined: string): Date {
  const match = joined.match(/^([A-Za-z]{3})\s+(\d{4})$/)
  if (!match) return new Date(0)
  const months: Record<string, number> = {
    Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
    Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11,
  }
  const month = months[match[1]]
  if (month === undefined) return new Date(0)
  return new Date(Number(match[2]), month, 1)
}
