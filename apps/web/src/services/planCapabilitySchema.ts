import type { PlanAudience } from './plans'

/**
 * Structured plan configuration surfaced in the admin plan builder.
 *
 * - quota fields are stored in `configuration.quotas` as numbers (`-1` = unlimited)
 * - feature fields are stored in `configuration.featureFlags` as booleans
 *
 * Kept in sync with `apps/api/src/modules/plans/plan-capability-schema.ts`.
 */
export type CapabilityFieldAudience = 'both' | 'business' | 'consumer'

export interface PlanCapabilityField {
  key: string
  label: string
  description: string
  /** Example value shown in the empty numeric input. */
  placeholder?: number
  /** Numeric limits support the "Unlimited" toggle (-1). */
  unlimited?: boolean
  /** Canonical audience scope matching backend schema. */
  audience?: CapabilityFieldAudience
  /** Legacy array audience selector kept for compatibility. */
  audiences?: PlanAudience[]
}

export interface PlanCapabilitySchema {
  quotas: PlanCapabilityField[]
  featureFlags: PlanCapabilityField[]
}

export const PLAN_CAPABILITY_SCHEMA: PlanCapabilitySchema = {
  quotas: [
    {
      key: 'maxVCards',
      label: 'Business VCards',
      description: 'Business VCards the business can create and publish.',
      placeholder: 10,
      unlimited: true,
      audience: 'business',
      audiences: ['business'],
    },
    {
      key: 'maxBusinessCards',
      label: 'Business cards',
      description: 'Business cards the business can create.',
      placeholder: 25,
      unlimited: true,
      audience: 'business',
      audiences: ['business'],
    },
    {
      key: 'maxFriendsFamily',
      label: 'Friends & Family',
      description: 'Friends & Family allocations each member can use.',
      placeholder: 10,
      unlimited: true,
      audience: 'business',
      audiences: ['business'],
    },
    {
      key: 'maxAdditionalCards',
      label: 'Additional cards',
      description: 'Extra cards the business can issue on top of the plan.',
      placeholder: 2,
      unlimited: true,
      audience: 'business',
      audiences: ['business'],
    },
    {
      key: 'maxConsumerCardsIssued',
      label: 'Consumer VCards issued',
      description: 'Consumer VCards this business can issue to customers.',
      placeholder: 50,
      unlimited: true,
      audience: 'business',
      audiences: ['business'],
    },
    {
      key: 'maxECardsIssued',
      label: 'eCards issued',
      description: 'Live eCards this business can issue at once.',
      placeholder: 25,
      unlimited: true,
      audience: 'business',
      audiences: ['business'],
    },
    {
      key: 'maxECardValue',
      label: 'Max eCard face value',
      description: 'Maximum face value permitted for one eCard.',
      placeholder: 100,
      unlimited: true,
      audience: 'business',
      audiences: ['business'],
    },
  ],
  featureFlags: [
    {
      key: 'advancedAnalytics',
      label: 'Analytics',
      description: 'Access the business analytics dashboard.',
      audience: 'business',
      audiences: ['business'],
    },
    {
      key: 'customerCrm',
      label: 'Customers',
      description: 'Access customer records and customer history.',
      audience: 'business',
      audiences: ['business'],
    },
    {
      key: 'rewards',
      label: 'Rewards',
      description: 'Issue loyalty points and use the rewards ledger.',
      audience: 'both',
    },
    {
      key: 'campaigns',
      label: 'Campaigns',
      description: 'Activate, pause and manage business campaigns.',
      audience: 'business',
      audiences: ['business'],
    },
    {
      key: 'coupons',
      label: 'Coupons',
      description: 'Create and manage coupon offers for customers.',
      audience: 'business',
      audiences: ['business'],
    },
    {
      key: 'cashbackPrograms',
      label: 'Cashback programmes',
      description: 'Run cashback and loyalty programmes for customers.',
      audience: 'both',
    },
    {
      key: 'eCards',
      label: 'eCards',
      description: 'Issue value eCards with expiry and redemption rules.',
      audience: 'business',
      audiences: ['business'],
    },
    {
      key: 'giftCards',
      label: 'Gift cards',
      description: 'Issue and manage gift cards for customers.',
      audience: 'both',
    },
    {
      key: 'friendsFamily',
      label: 'Friends & Family',
      description: 'Allocate additional cards to family and friends.',
      audience: 'both',
    },
    {
      key: 'appointments',
      label: 'Appointments & bookings',
      description: 'Accept customer bookings and manage availability.',
      audience: 'business',
      audiences: ['business'],
    },
    {
      key: 'customQrCodes',
      label: 'QR codes',
      description: 'Create and manage business QR codes.',
      audience: 'business',
      audiences: ['business'],
    },
    {
      key: 'qrScanRules',
      label: 'QR scan rules',
      description: 'Configure how often the business QR code can be scanned.',
      audience: 'business',
      audiences: ['business'],
    },
    {
      key: 'wallet',
      label: 'Wallet / Smart Money',
      description: 'Access the wallet and smart-money module.',
      audience: 'both',
    },
    {
      key: 'reports',
      label: 'Reports',
      description: 'Generate and view business reports.',
      audience: 'business',
      audiences: ['business'],
    },
    {
      key: 'reportExports',
      label: 'Report exports',
      description: 'Download reports as CSV, PDF or Excel.',
      audience: 'business',
      audiences: ['business'],
    },
    {
      key: 'notifications',
      label: 'Notifications',
      description: 'Receive and manage business notifications.',
      audience: 'both',
    },
    {
      key: 'integrations',
      label: 'Integrations',
      description: 'Access MCOM ecosystem integrations.',
      audience: 'business',
      audiences: ['business'],
    },
    {
      key: 'share',
      label: 'Share',
      description: 'Share business VCards and cards with customers.',
      audience: 'both',
    },
    {
      key: 'exchange',
      label: 'Exchange',
      description: 'Use the exchange centre on business VCards.',
      audience: 'both',
    },
    {
      key: 'redeem',
      label: 'Redeem',
      description: 'Use the redeem centre on business VCards.',
      audience: 'both',
    },
    {
      key: 'passwordAccess',
      label: 'Password protection',
      description: 'Protect cards and VCards with a password.',
      audience: 'both',
    },
    {
      key: 'content',
      label: 'Content editing',
      description: 'Edit card and VCard content.',
      audience: 'both',
    },
  ],
}

export const CONSUMER_CAPABILITY_SCHEMA: PlanCapabilitySchema = {
  quotas: [
    {
      key: 'maxConsumerVCards',
      label: 'Consumer VCards',
      description: 'Consumer VCards a consumer can hold.',
      placeholder: 1,
      unlimited: true,
      audience: 'consumer',
      audiences: ['consumer'],
    },
    {
      key: 'maxConsumerCards',
      label: 'Consumer store cards',
      description: 'Business store cards a consumer can collect.',
      placeholder: 25,
      unlimited: true,
      audience: 'consumer',
      audiences: ['consumer'],
    },
    {
      key: 'maxFamilyCards',
      label: 'Family subcards',
      description: 'Family subcard allocations included in this tier.',
      placeholder: 3,
      unlimited: true,
      audience: 'consumer',
      audiences: ['consumer'],
    },
    {
      key: 'maxFriendCards',
      label: 'Friend subcards',
      description: 'Friend subcard allocations included in this tier.',
      placeholder: 2,
      unlimited: true,
      audience: 'consumer',
      audiences: ['consumer'],
    },
    {
      key: 'maxECardValue',
      label: 'Max eCard value',
      description: 'Maximum face value permitted per consumer eCard.',
      placeholder: 250,
      unlimited: true,
      audience: 'consumer',
      audiences: ['consumer'],
    },
  ],
  featureFlags: [
    {
      key: 'eCardsAllowed',
      label: 'eCards allowed',
      description: 'Allow receiving, holding and attaching eligible eCards.',
      audience: 'consumer',
      audiences: ['consumer'],
    },
  ],
}

export const ALL_PLAN_CAPABILITY_SCHEMA: PlanCapabilitySchema = {
  quotas: [...PLAN_CAPABILITY_SCHEMA.quotas, ...CONSUMER_CAPABILITY_SCHEMA.quotas],
  featureFlags: [...PLAN_CAPABILITY_SCHEMA.featureFlags, ...CONSUMER_CAPABILITY_SCHEMA.featureFlags],
}

/** Fields that apply to a specific plan audience. */
export function capabilityFieldsForAudience(
  schema: PlanCapabilitySchema,
  audience: PlanAudience,
): PlanCapabilitySchema {
  const applies = (field: PlanCapabilityField) => {
    if (field.audience) return field.audience === 'both' || field.audience === audience
    if (field.audiences) return field.audiences.includes(audience)
    return true
  }
  return {
    quotas: schema.quotas.filter(applies),
    featureFlags: schema.featureFlags.filter(applies),
  }
}

export function getCapabilitySchemaForAudience(audience?: 'business' | 'consumer' | 'all'): PlanCapabilitySchema {
  if (!audience || audience === 'all') return ALL_PLAN_CAPABILITY_SCHEMA
  return capabilityFieldsForAudience(ALL_PLAN_CAPABILITY_SCHEMA, audience)
}

export const PLAN_CAPABILITY_LABELS: Record<string, string> = Object.fromEntries(
  [...ALL_PLAN_CAPABILITY_SCHEMA.quotas, ...ALL_PLAN_CAPABILITY_SCHEMA.featureFlags].map((field) => [
    field.key,
    field.label,
  ]),
)
