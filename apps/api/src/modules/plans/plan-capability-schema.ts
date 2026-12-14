/**
 * Standard plan configuration fields exposed to MCOM Solutions.
 *
 * Every field maps to a real business-dashboard area or an existing business
 * plan entitlement. Do not add speculative features here.
 *
 * Quotas are stored in `PlanConfiguration.quotas` (number, `-1` = unlimited)
 * and feature flags in `PlanConfiguration.featureFlags` (boolean).
 *
 * Keep the keys in sync with the admin UI schema at
 * `apps/web/src/services/planCapabilitySchema.ts`.
 */
export type CapabilityFieldAudience = 'both' | 'business' | 'consumer'

export interface PlanCapabilityField {
  key: string
  label: string
  description: string
  placeholder?: number
  unlimited?: boolean
  audience?: CapabilityFieldAudience
}

export interface PlanCapabilitySchema {
  quotas: PlanCapabilityField[]
  featureFlags: PlanCapabilityField[]
}

/**
 * Business + shared capability fields exposed to MCOM Solutions via
 * `VCARD_PLAN_SCHEMA` (`maxVCards` remains canonical).
 */
export const PLAN_CAPABILITY_SCHEMA: PlanCapabilitySchema = {
  quotas: [
    { key: 'maxVCards', label: 'Business VCards', description: 'Business VCards the business can create and publish.', placeholder: 10, unlimited: true, audience: 'business' },
    { key: 'maxBusinessCards', label: 'Business cards', description: 'Business cards the business can create.', placeholder: 25, unlimited: true, audience: 'business' },
    { key: 'maxFriendsFamily', label: 'Friends & Family', description: 'Friends & Family allocations each member can use.', placeholder: 10, unlimited: true, audience: 'business' },
    { key: 'maxAdditionalCards', label: 'Additional cards', description: 'Extra cards the business can issue on top of the plan.', placeholder: 2, unlimited: true, audience: 'business' },
    { key: 'maxConsumerCardsIssued', label: 'Consumer VCards issued', description: 'Consumer VCards this business can issue to customers.', placeholder: 50, unlimited: true, audience: 'business' },
    { key: 'maxECardsIssued', label: 'eCards issued', description: 'Live eCards this business can issue at once.', placeholder: 25, unlimited: true, audience: 'business' },
    { key: 'maxECardValue', label: 'Max eCard face value', description: 'Maximum face value permitted for one eCard.', placeholder: 100, unlimited: true, audience: 'business' },
  ],
  featureFlags: [
    { key: 'advancedAnalytics', label: 'Analytics', description: 'Access the business analytics dashboard.', audience: 'business' },
    { key: 'customerCrm', label: 'Customers', description: 'Access customer records and customer history.', audience: 'business' },
    { key: 'rewards', label: 'Rewards', description: 'Issue loyalty points and use the rewards ledger.', audience: 'both' },
    { key: 'campaigns', label: 'Campaigns', description: 'Activate, pause and manage business campaigns.', audience: 'business' },
    { key: 'coupons', label: 'Coupons', description: 'Create and manage coupon offers for customers.', audience: 'business' },
    { key: 'cashbackPrograms', label: 'Cashback programmes', description: 'Run cashback and loyalty programmes for customers.', audience: 'both' },
    { key: 'eCards', label: 'eCards', description: 'Issue value eCards with expiry and redemption rules.', audience: 'business' },
    { key: 'giftCards', label: 'Gift cards', description: 'Issue and manage gift cards for customers.', audience: 'both' },
    { key: 'friendsFamily', label: 'Friends & Family', description: 'Allocate additional cards to family and friends.', audience: 'both' },
    { key: 'appointments', label: 'Appointments & bookings', description: 'Accept customer bookings and manage availability.', audience: 'business' },
    { key: 'customQrCodes', label: 'QR codes', description: 'Create and manage business QR codes.', audience: 'business' },
    { key: 'qrScanRules', label: 'QR scan rules', description: 'Configure how often the business QR code can be scanned.', audience: 'business' },
    { key: 'wallet', label: 'Wallet / Smart Money', description: 'Access the wallet and smart-money module.', audience: 'both' },
    { key: 'reports', label: 'Reports', description: 'Generate and view business reports.', audience: 'business' },
    { key: 'reportExports', label: 'Report exports', description: 'Download reports as CSV, PDF or Excel.', audience: 'business' },
    { key: 'notifications', label: 'Notifications', description: 'Receive and manage business notifications.', audience: 'both' },
    { key: 'integrations', label: 'Integrations', description: 'Access MCOM ecosystem integrations.', audience: 'business' },
    { key: 'share', label: 'Share', description: 'Share business VCards and cards with customers.', audience: 'both' },
    { key: 'exchange', label: 'Exchange', description: 'Use the exchange centre on business VCards.', audience: 'both' },
    { key: 'redeem', label: 'Redeem', description: 'Use the redeem centre on business VCards.', audience: 'both' },
    { key: 'passwordAccess', label: 'Password protection', description: 'Protect cards and VCards with a password.', audience: 'both' },
    { key: 'content', label: 'Content editing', description: 'Edit card and VCard content.', audience: 'both' },
  ],
}

export const CONSUMER_CAPABILITY_SCHEMA: PlanCapabilitySchema = {
  quotas: [
    { key: 'maxConsumerVCards', label: 'Consumer VCards', description: 'Consumer VCards a consumer can hold.', placeholder: 1, unlimited: true, audience: 'consumer' },
    { key: 'maxConsumerCards', label: 'Consumer store cards', description: 'Business store cards a consumer can collect.', placeholder: 25, unlimited: true, audience: 'consumer' },
    { key: 'maxFamilyCards', label: 'Family subcards', description: 'Family subcard allocations included in this tier.', placeholder: 3, unlimited: true, audience: 'consumer' },
    { key: 'maxFriendCards', label: 'Friend subcards', description: 'Friend subcard allocations included in this tier.', placeholder: 2, unlimited: true, audience: 'consumer' },
    { key: 'maxECardValue', label: 'Max eCard value', description: 'Maximum face value permitted per consumer eCard.', placeholder: 250, unlimited: true, audience: 'consumer' },
  ],
  featureFlags: [
    { key: 'eCardsAllowed', label: 'eCards allowed', description: 'Allow receiving, holding and attaching eligible eCards.', audience: 'consumer' },
  ],
}

export const ALL_PLAN_CAPABILITY_SCHEMA: PlanCapabilitySchema = {
  quotas: [...PLAN_CAPABILITY_SCHEMA.quotas, ...CONSUMER_CAPABILITY_SCHEMA.quotas],
  featureFlags: [...PLAN_CAPABILITY_SCHEMA.featureFlags, ...CONSUMER_CAPABILITY_SCHEMA.featureFlags],
}

export function getCapabilitySchemaForAudience(audience?: 'business' | 'consumer' | 'all'): PlanCapabilitySchema {
  if (!audience || audience === 'all') return ALL_PLAN_CAPABILITY_SCHEMA
  return {
    quotas: ALL_PLAN_CAPABILITY_SCHEMA.quotas.filter((f) => !f.audience || f.audience === 'both' || f.audience === audience),
    featureFlags: ALL_PLAN_CAPABILITY_SCHEMA.featureFlags.filter((f) => !f.audience || f.audience === 'both' || f.audience === audience),
  }
}
