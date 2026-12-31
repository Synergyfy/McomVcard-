import type { EntityManager, Repository } from 'typeorm'
import { MembershipTier } from '../entities/membership-tier.entity'
import { Membership } from '../entities/membership.entity'
import { SubscribedPlan } from '../../subscriptions/entities/subscribed-plan.entity'
import { User } from '../../users/entities/user.entity'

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

export type EffectiveLevelSource = 'plan' | 'membership' | 'central'

export interface EffectiveLevel {
  /** Display name used for template-assignment matching, e.g. "Gold Pro". */
  name: string
  source: EffectiveLevelSource
  /** Present only when source is 'membership'. */
  tier?: MembershipTier
}

/**
 * Resolve a user's effective membership level name for template assignment.
 * Mirrors the capabilities service priority: an active plan subscription
 * wins, then a legacy membership tier, then the Central Hub level mirrored
 * onto the user record. Plan subscriptions produce "<Plan name>" for the
 * Standard variant and "<Plan name> Pro"/"<Plan name> Pro+" for the others,
 * matching the names the template builder stores in requiredTierNames.
 */
export async function resolveEffectiveLevel(
  manager: EntityManager,
  userId: string,
  audience?: 'business' | 'consumer' | null,
): Promise<EffectiveLevel | null> {
  const subscriptions = await manager.getRepository(SubscribedPlan).find({
    where: { userId, status: 'active' },
    relations: { plan: true },
    order: { expiresAt: 'DESC', startedAt: 'DESC' },
  })
  const now = Date.now()
  const active = subscriptions.filter(
    (sub) => !sub.expiresAt || new Date(sub.expiresAt).getTime() > now,
  )
  const subscription =
    (audience ? active.find((sub) => sub.plan?.audience === audience) : undefined) ??
    active[0]
  const planName = subscription?.plan?.name?.trim()
  if (planName) {
    const variant = normalizeVariant(subscription?.variant)
    const suffix = variant === 'pro_plus' ? ' Pro+' : variant === 'pro' ? ' Pro' : ''
    return { name: `${planName}${suffix}`, source: 'plan' }
  }

  const membership = await manager.getRepository(Membership).findOne({
    where: { userId, status: 'active' },
    relations: { tier: true },
    order: { startedAt: 'DESC' },
  })
  if (membership?.tier && isMembershipActive(membership)) {
    return { name: membership.tier.name.trim(), source: 'membership', tier: membership.tier }
  }

  const user = await manager.getRepository(User).findOne({
    where: { id: userId },
    select: ['id', 'mcomMembershipTier', 'mcomMembershipLevel'],
  })
  const central = (user?.mcomMembershipTier || user?.mcomMembershipLevel || '').trim()
  if (central) return { name: central, source: 'central' }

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
