import type { Repository } from 'typeorm'
import { MembershipTier } from '../entities/membership-tier.entity'

export type TierVariant = 'standard' | 'pro' | 'pro_plus'

/** A membership only grants tier allowances while active and unexpired. */
export function isMembershipActive(
  membership: { status?: string | null; expiresAt?: Date | string | null } | null | undefined,
  now = Date.now(),
): boolean {
  if (!membership) return false
  if (String(membership.status || '').toLowerCase() !== 'active') return false
  if (!membership.expiresAt) return true
  const expiry = membership.expiresAt instanceof Date ? membership.expiresAt.getTime() : new Date(membership.expiresAt).getTime()
  return Number.isFinite(expiry) && expiry > now
}

const KNOWN_GROUPS = ['bronze', 'silver', 'gold', 'platinum'] as const

export function normalizeVariant(value: string | null | undefined): TierVariant {
  const text = String(value || '').trim().toLowerCase()
  if (text === 'pro+' || text === 'pro_plus' || text === 'pro plus') return 'pro_plus'
  if (text === 'pro') return 'pro'
  return 'standard'
}

export function variantLabel(variant: string | null | undefined): string {
  const normalized = normalizeVariant(variant)
  if (normalized === 'pro_plus') return 'Pro+'
  if (normalized === 'pro') return 'Pro'
  return 'Standard'
}

/** Split Central Hub's level/tier values or a free-form name into group + variant. */
export function parseTierIdentity(...sources: (string | null | undefined)[]): {
  groupKey: string | null
  variant: TierVariant
} {
  const text = sources.filter(Boolean).join(' ').trim().toLowerCase()
  const variant: TierVariant =
    text.includes('pro+') || text.includes('pro plus')
      ? 'pro_plus'
      : /\bpro\b/.test(text)
        ? 'pro'
        : 'standard'
  const groupKey = KNOWN_GROUPS.find((group) => text.includes(group)) ?? null
  return { groupKey, variant }
}

/**
 * Resolve a consumer tier from Central Hub level/tier hints or a display name.
 * Prefers the explicit (group_key, variant) identity, then falls back to a
 * case-insensitive name match for older tiers that predate the variant model.
 */
export async function findTierByIdentity(
  repo: Repository<MembershipTier>,
  ...hints: (string | null | undefined)[]
): Promise<MembershipTier | null> {
  const identity = parseTierIdentity(...hints)
  if (identity.groupKey) {
    const byVariant = await repo.findOne({
      where: { groupKey: identity.groupKey, variant: identity.variant },
    })
    if (byVariant) return byVariant
    // A Central Hub user can arrive on a variant the Admin has not created yet.
    // Fall back to the group's Standard tier so they keep the base allowances.
    if (identity.variant !== 'standard') {
      const standard = await repo.findOne({
        where: { groupKey: identity.groupKey, variant: 'standard' },
      })
      if (standard) return standard
    }
  }

  const candidates = hints
    .map((value) => String(value ?? '').trim())
    .filter((value) => value.length > 0)
  for (const candidate of candidates) {
    const byName = await repo
      .createQueryBuilder('tier')
      .where('LOWER(tier.name) = LOWER(:name)', { name: candidate })
      .getOne()
    if (byName) return byName
  }

  // Last resort: a combined display string such as "Gold Pro".
  const combined = candidates.join(' ').trim()
  if (combined) {
    return repo.findOne({ where: { name: combined } as never })
  }
  return null
}

/**
 * The entry-level consumer tier. Consumers receive their VCard through a
 * business rather than buying a plan, so a consumer with no explicit
 * membership still needs a base level for family allowances, eCards and
 * progression. Admin controls which tier is first via `display_order`.
 */
export async function findDefaultTier(
  repo: Repository<MembershipTier>,
): Promise<MembershipTier | null> {
  return repo.findOne({
    where: { isActive: true } as never,
    order: { displayOrder: 'ASC', sortOrder: 'ASC', createdAt: 'ASC' } as never,
  })
}
