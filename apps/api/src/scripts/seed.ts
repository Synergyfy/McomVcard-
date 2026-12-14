import 'reflect-metadata'
import { appDataSource } from '../data-source'
import * as bcrypt from 'bcryptjs'
import crypto from 'crypto'

import { User } from '../modules/users/entities/user.entity'
import { Role } from '../modules/roles/entities/role.entity'
import { UserRole } from '../modules/roles/entities/user-role.entity'
import { BusinessCategory } from '../modules/businesses/entities/business-category.entity'
import { Template } from '../modules/cards/entities/template.entity'
import { TemplateField } from '../modules/cards/entities/template-field.entity'
import { Plan, PlanLevel, PlanTierPricingMap, PlanFeature, PricingSections, AnnualDiscount, PlanConfiguration } from '../modules/plans/entities/plan.entity'
import { MembershipTier } from '../modules/memberships/entities/membership-tier.entity'
import { ProgressionRule } from '../modules/consumer/entities/progression-rule.entity'
import { ComingSoonModuleEntity } from '../modules/admin/entities/coming-soon-module.entity'

const DEFAULT_ROLES = [
  { name: 'USER', description: 'Standard authenticated user' },
  { name: 'CUSTOMER', description: 'MCOM customer / consumer dashboard account' },
  { name: 'ADMIN', description: 'Administrator with full access' },
  { name: 'BUSINESS_OWNER', description: 'Owns and manages a business on the platform' },
  { name: 'STAFF', description: 'Staff member with limited business access' },
]

const DEFAULT_CATEGORIES = [
  { name: 'Restaurant', description: 'Restaurants, cafes, and food services' },
  { name: 'Retail', description: 'Retail stores and shops' },
  { name: 'Health & Fitness', description: 'Gyms, clinics, and wellness services' },
  { name: 'Beauty & Salon', description: 'Hair, nails, and beauty services' },
  { name: 'Services', description: 'Professional and home services' },
  { name: 'Entertainment', description: 'Events, venues, and leisure' },
  { name: 'Education', description: 'Schools, tutors, and training' },
  { name: 'Other', description: 'Anything else' },
]

const DEFAULT_TEMPLATES: Array<Record<string, unknown>> = []

const DEFAULT_TEMPLATE_FIELDS: Record<string, Array<Record<string, unknown>>> = {}

const BUSINESS_PLANS: Array<{
  level: PlanLevel
  sortOrder: number
  tagline: string
  popular: boolean
  isDefault: boolean
  monthly: number
  features: string[]
  quotas: Record<string, number | boolean>
  featureFlags: Record<string, boolean>
}> = [
  {
    level: 'Bronze',
    sortOrder: 0,
    tagline: 'The essential start for small businesses building their digital presence.',
    popular: false,
    isDefault: true,
    monthly: 49,
    features: ['10 Business VCards', 'Standard QR codes', 'Email support'],
    quotas: { maxVCards: 10, maxBusinessCards: 10, maxCards: 10, maxFriendsFamily: 5, maxTeamMembers: 1, maxConsumerCardsIssued: 25, maxECardsIssued: 0, maxECardValue: 0 },
    featureFlags: { allowNfc: false, customDomains: false, share: true, exchange: true, redeem: true, dynamicQr: true, eCards: false },
  },
  {
    level: 'Silver',
    sortOrder: 1,
    tagline: 'Mid-tier growth with more cards, consumer VCards and QR power.',
    popular: false,
    isDefault: false,
    monthly: 149,
    features: ['50 Business VCards', 'Custom QR codes', 'Priority support'],
    quotas: { maxVCards: 50, maxBusinessCards: 50, maxCards: 50, maxFriendsFamily: 15, maxTeamMembers: 5, maxConsumerCardsIssued: 100, maxECardsIssued: 100, maxECardValue: 500 },
    featureFlags: { allowNfc: true, customDomains: false, share: true, exchange: true, redeem: true, dynamicQr: true, eCards: true },
  },
  {
    level: 'Gold',
    sortOrder: 2,
    tagline: 'High-tier access with the full VCard suite and premium QR features.',
    popular: true,
    isDefault: false,
    monthly: 449,
    features: ['Unlimited Business VCards', 'Analytics dashboard', 'Custom domains'],
    quotas: { maxVCards: 999, maxBusinessCards: 999, maxCards: 999, maxFriendsFamily: 50, maxTeamMembers: 20, maxConsumerCardsIssued: 500, maxECardsIssued: -1, maxECardValue: -1 },
    featureFlags: { allowNfc: true, customDomains: true, share: true, exchange: true, redeem: true, dynamicQr: true, eCards: true },
  },
]

function buildTiers(monthly: number): PlanTierPricingMap {
  const createTier = (m: number, annual: number) => ({
    monthly: m,
    quarterly: Math.round(m * 2.7),
    semiannual: Math.round(m * 5.4),
    annual,
    description: '',
    scope: 'All' as const,
  })

  return {
    Normal: createTier(0, 0),
    Pro: createTier(monthly, monthly * 10),
    'Pro+': createTier(Math.round(monthly * 1.5), Math.round(monthly * 1.5) * 10),
  }
}

const DEFAULT_SECTIONS: PricingSections = {
  price: { description: 'Prices for the selected tier, per billing cycle.' },
  feature: { description: 'Check-list items shown on the plan cards.' },
  rule: { description: 'Limits enforced across admin setup, business usage and consumer usage, and shown in the public comparison table.' },
}

const DEFAULT_ANNUAL_DISCOUNT: AnnualDiscount = { type: 'months', value: 2 }

const DEFAULT_COMING_SOON_MODULES = [
  {
    key: 'mcom_rewards',
    title: 'MCOM Rewards / 247GBS Rewards',
    badgeText: 'Coming Soon',
    customMessage: 'Earn and sync MCOM Rewards and 247GBS loyalty points directly with your VCard wallet.',
    ctaLabel: 'Notify Me',
    isVisible: true,
    targetAudiences: ['consumer', 'business'],
    sortOrder: 1,
  },
  {
    key: 'mcommall_cashback',
    title: 'MCOMMall Cashback',
    badgeText: 'Coming Soon',
    customMessage: 'Connect your MCOMMall Cashback account to track and redeem cashback across partner stores.',
    ctaLabel: 'Notify Me',
    isVisible: true,
    targetAudiences: ['consumer', 'business'],
    sortOrder: 2,
  },
  {
    key: 'mcom_spin',
    title: 'MCOMSpin Gamification',
    badgeText: 'Coming Soon',
    customMessage: 'Interactive spin-to-win loyalty campaigns and instant reward drops for your customers.',
    ctaLabel: 'Notify Me',
    isVisible: true,
    targetAudiences: ['consumer', 'business'],
    sortOrder: 3,
  },
  {
    key: 'fund_or_donate',
    title: 'FundOrDonate',
    badgeText: 'Coming Soon',
    customMessage: 'Support community causes and charitable pledges directly from your VCard profile.',
    ctaLabel: 'Notify Me',
    isVisible: true,
    targetAudiences: ['consumer', 'business'],
    sortOrder: 4,
  },
  {
    key: 'audit_247gbs',
    title: '247GBS Business Audit',
    badgeText: 'Coming Soon',
    customMessage: 'Automated business health, digital presence, and audit score insights powered by 247GBS.',
    ctaLabel: 'Learn More',
    isVisible: true,
    targetAudiences: ['business'],
    sortOrder: 5,
  },
]

const DEFAULT_MEMBERSHIP_TIERS = [
  {
    name: 'Bronze',
    slug: 'bronze',
    groupKey: 'bronze',
    variant: 'standard',
    description: 'Entry consumer VCard level with core sharing, wallet, and starter subcard allowances.',
    discountType: 'percentage',
    discountValue: 5,
    sortOrder: 0,
    displayOrder: 0,
    status: 'active',
    isActive: true,
    familyCardLimit: 2,
    friendCardLimit: 1,
    eCardAllowed: true,
    maxECards: 3,
    eCardMaxValue: 50,
    permissionsJson: { share: true, exchange: true, redeem: true },
  },
  {
    name: 'Silver',
    slug: 'silver',
    groupKey: 'silver',
    variant: 'standard',
    description: 'Growing consumer level with expanded Friends & Family subcards and higher eCard limits.',
    discountType: 'percentage',
    discountValue: 10,
    sortOrder: 1,
    displayOrder: 1,
    status: 'active',
    isActive: true,
    familyCardLimit: 4,
    friendCardLimit: 3,
    eCardAllowed: true,
    maxECards: 6,
    eCardMaxValue: 150,
    permissionsJson: { share: true, exchange: true, redeem: true },
  },
  {
    name: 'Gold',
    slug: 'gold',
    groupKey: 'gold',
    variant: 'standard',
    description: 'Premium consumer level with generous subcard allocations and priority offers.',
    discountType: 'percentage',
    discountValue: 15,
    sortOrder: 2,
    displayOrder: 2,
    status: 'active',
    isActive: true,
    familyCardLimit: 6,
    friendCardLimit: 5,
    eCardAllowed: true,
    maxECards: 12,
    eCardMaxValue: 500,
    permissionsJson: { share: true, exchange: true, redeem: true },
  },
  {
    name: 'Platinum',
    slug: 'platinum',
    groupKey: 'platinum',
    variant: 'standard',
    description: 'Top-tier consumer membership level with maximum subcards and VIP eCard privileges.',
    discountType: 'percentage',
    discountValue: 20,
    sortOrder: 3,
    displayOrder: 3,
    status: 'active',
    isActive: true,
    familyCardLimit: 10,
    friendCardLimit: 10,
    eCardAllowed: true,
    maxECards: 25,
    eCardMaxValue: 1000,
    permissionsJson: { share: true, exchange: true, redeem: true },
  },
]

async function seed() {
  await appDataSource.initialize()

  const queryRunner = appDataSource.createQueryRunner()
  await queryRunner.connect()
  await queryRunner.startTransaction()

  try {
    // Upsert default roles
    for (const role of DEFAULT_ROLES) {
      await queryRunner.manager.upsert(Role, role, ['name'])
    }

    // Upsert default business categories
    for (const category of DEFAULT_CATEGORIES) {
      await queryRunner.manager.upsert(BusinessCategory, category, ['name'])
    }

    // Upsert default templates + their fields (idempotent by template slug)
    // No default templates — templates are created by Admin at runtime.
    // This section is intentionally left empty.

    const adminRole = await queryRunner.manager.findOneBy(Role, { name: 'ADMIN' })
    const userRole = await queryRunner.manager.findOneBy(Role, { name: 'USER' })
    const customerRole = await queryRunner.manager.findOneBy(Role, { name: 'CUSTOMER' })
    const ownerRole = await queryRunner.manager.findOneBy(Role, { name: 'BUSINESS_OWNER' })
    const staffRole = await queryRunner.manager.findOneBy(Role, { name: 'STAFF' })

    // Seed users for each role (idempotent — skips existing emails)
    const seedUsers = [
      { email: 'admin@centralhubsolution.com', password: 'AdminPass2026!', firstName: 'Central Hub', lastName: 'Administrator', roles: [adminRole] },
      { email: 'user@example.com', password: 'user123', firstName: 'Regular', lastName: 'User', roles: [userRole, customerRole] },
      { email: 'owner@example.com', password: 'owner123', firstName: 'Business', lastName: 'Owner', roles: [ownerRole] },
      { email: 'staff@example.com', password: 'staff123', firstName: 'Staff', lastName: 'Member', roles: [staffRole] },
    ]

    for (const seed of seedUsers) {
      let user = await queryRunner.manager.findOneBy(User, { email: seed.email })

      const hashed = await bcrypt.hash(seed.password, 10)

      if (!user) {
        user = await queryRunner.manager.save(
          queryRunner.manager.create(User, {
            email: seed.email,
            passwordHash: hashed,
            firstName: seed.firstName,
            lastName: seed.lastName,
            status: 'active',
            isVerified: true,
            emailVerifiedAt: new Date(),
          }),
        )
      } else {
        // Always sync password hash so the seed credentials stay valid.
        user.passwordHash = hashed
        await queryRunner.manager.save(user)
      }

      for (const role of seed.roles) {
        if (role) {
          await queryRunner.manager.upsert(
            UserRole,
            { userId: user.id, roleId: role.id },
            ['userId', 'roleId'],
          )
        }
      }
    }

    // Seed business plans (guarded — only when the plans table is empty)
    const existingPlans = await queryRunner.manager.count(Plan)
    if (existingPlans > 0) {
      console.log('  Plans already present — skipping plan seed')
    } else {
      for (const spec of BUSINESS_PLANS) {
        const features: PlanFeature[] = spec.features.map((text) => ({
          text,
          description: '',
          scope: 'All' as const,
        }))
        const configuration: PlanConfiguration = {
          quotas: spec.quotas,
          featureFlags: spec.featureFlags,
        }
        const plan = queryRunner.manager.create(Plan, {
          level: spec.level,
          audience: 'business',
          name: spec.level,
          tagline: spec.tagline,
          popular: spec.popular,
          sortOrder: spec.sortOrder,
          features,
          rules: [],
          tiers: buildTiers(spec.monthly),
          sections: DEFAULT_SECTIONS,
          annualDiscount: DEFAULT_ANNUAL_DISCOUNT,
          currency: 'GBP',
          status: 'active',
          configuration,
          isDefault: spec.isDefault,
        })
        await queryRunner.manager.save(plan)
      }
    }

    // Seed consumer membership tiers (guarded — only when empty to avoid duplicating Admin tiers)
    let orderedTiers = await queryRunner.manager.find(MembershipTier, {
      order: { displayOrder: 'ASC', sortOrder: 'ASC', createdAt: 'ASC' },
    })
    if (orderedTiers.length === 0) {
      for (const tierSpec of DEFAULT_MEMBERSHIP_TIERS) {
        const tier = queryRunner.manager.create(MembershipTier, tierSpec)
        await queryRunner.manager.save(tier)
      }
      orderedTiers = await queryRunner.manager.find(MembershipTier, {
        order: { displayOrder: 'ASC', sortOrder: 'ASC', createdAt: 'ASC' },
      })
    }

    // Seed default progression rules (guarded — only when empty)
    const existingRulesCount = await queryRunner.manager.count(ProgressionRule)
    if (existingRulesCount === 0 && orderedTiers.length >= 2) {
      const thresholds = [250, 1000, 2500]
      for (let i = 0; i < orderedTiers.length - 1; i++) {
        const rule = queryRunner.manager.create(ProgressionRule, {
          sourceTierId: orderedTiers[i].id,
          targetTierId: orderedTiers[i + 1].id,
          metric: 'points',
          threshold: thresholds[i] ?? (i + 1) * 1000,
          autoUpgrade: true,
          isActive: true,
        })
        await queryRunner.manager.save(rule)
      }
    }

    // Seed default Coming Soon modules (idempotent by key; preserves existing Admin edits)
    for (const modSpec of DEFAULT_COMING_SOON_MODULES) {
      const existingMod = await queryRunner.manager.findOneBy(ComingSoonModuleEntity, { key: modSpec.key })
      if (!existingMod) {
        await queryRunner.manager.save(queryRunner.manager.create(ComingSoonModuleEntity, modSpec))
      }
    }

    await queryRunner.commitTransaction()

    console.log('\n=== Seeded users ===')
    for (const seed of seedUsers) {
      console.log(`  ${seed.email} / ${seed.password}  [${seed.roles.filter(Boolean).map((r) => r!.name).join(', ')}]`)
    }
    console.log('\n=== Seeded business plans ===')
    if (existingPlans > 0) {
      console.log(`  (skipped — ${existingPlans} plan(s) already in the plans table)`)
    } else {
      for (const spec of BUSINESS_PLANS) {
        console.log(`  ${spec.level} / business  [GBP ${spec.monthly}/mo, default=${spec.isDefault}]`)
      }
    }
    console.log('')
  } catch (err) {
    await queryRunner.rollbackTransaction()
    // eslint-disable-next-line no-console
    console.error('Seed failed', err)
    process.exit(1)
  } finally {
    await queryRunner.release()
    await appDataSource.destroy()
  }
}

seed().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Seed failed', err)
  process.exit(1)
})