import api from './api'
import type {
  User,
  SubcardRelationshipType,
  SubcardUnlockStatus,
  ShareableContentItem,
  ShareableContentType,
  ContactExchangeItem,
  ECardItem,
  ProgressionMetric,
} from '../types'

export interface ConsumerWalletECard {
  id: string
  code: string
  title: string
  description: string
  faceValue: number
  remainingBalance: number
  minimumSpend: number
  currency: string
  status: string
  validFrom: string | null
  expiresAt: string | null
  assignedAt: string | null
  businessId: string | null
  businessName: string
  allowedBusinessIds: string[]
  allowedProductIds: string[]
  allowedLocationIds: string[]
  allowFamilySubcard: boolean
  allowFriendSubcard: boolean
  assignedChildCardId: string | null
}

export interface ConsumerWalletSubcard {
  id: string
  cardId: string
  childId: string
  childName: string
  childEmail: string
  relationship: string
  relationshipType: SubcardRelationshipType
  canView: boolean
  canUseWallet: boolean
  canManage: boolean
  walletAllocation: number
  isLocked: boolean
  lockedAt: string | null
  unlockStatus: SubcardUnlockStatus
  unlockReason: string | null
  attachedECardsCount: number
  attachedECards: ConsumerWalletECard[]
}

export interface ConsumerWallet {
  balance: number
  available: number
  currency: string
  points: number
  cashback: number
  giftCards: number
  coupons: number
  vouchers: number
  eCardsBalance?: number
  eCards?: ConsumerWalletECard[]
  subcards?: ConsumerWalletSubcard[]
  unallocatedSubcardAllowance?: {
    familyLimit: number
    familyUsed: number
    familyRemaining: number
    friendLimit: number
    friendUsed: number
    friendRemaining: number
  }
  mainCard?: {
    id: string
    slug: string
    type: string
    status: string
    name: string
  } | null
  pending: number
  locked: number
  cardBalance: number
}

export interface ConsumerProgressionSummary {
  current_tier: {
    id: string
    name: string
    slug: string
    group_key?: string | null
    variant?: string
    family_card_limit: number
    friend_card_limit: number
    e_card_allowed: boolean
    max_e_cards: number
    e_card_max_value: number | null
  } | null
  next_tier: {
    id: string
    name: string
    slug: string
  } | null
  tiers: {
    id: string
    name: string
    slug: string
    group_key?: string | null
    variant?: string
    display_order: number
    family_card_limit: number
    friend_card_limit: number
    e_card_allowed: boolean
    max_e_cards: number
    e_card_max_value: number | null
  }[]
  metrics: Record<string, number>
  rules: {
    id: string
    source_tier_id: string | null
    source_tier_name: string | null
    target_tier_id: string
    target_tier_name: string | null
    metric: ProgressionMetric
    threshold: number
    current_value: number
    progress_percent: number
    met: boolean
    applicable: boolean
    auto_upgrade: boolean
  }[]
  events: {
    id: string
    from_tier_id: string | null
    from_tier_name: string | null
    to_tier_id: string
    to_tier_name: string | null
    method: string
    reason: string | null
    created_at: string
  }[]
}

export interface ConsumerProgressionEvalResult {
  upgraded: boolean
  previous_tier: ConsumerProgressionSummary['current_tier']
  current_tier: ConsumerProgressionSummary['current_tier']
  event: {
    id: string
    from_tier_id: string | null
    to_tier_id: string
    method: string
    reason: string | null
    created_at: string
  } | null
  progression: ConsumerProgressionSummary
}

export interface ConsumerUserSettings {
  language: string
  theme_mode: 'light' | 'dark' | string
  notifications?: Record<string, boolean>
  notification_prefs?: Record<string, boolean>
}

export interface RedeemVerifyResult {
  valid: boolean
  type?: 'ecard' | 'coupon' | string
  code?: string
  title?: string
  remaining_balance?: number
  discount_type?: string
  discount_value?: number
  minimum_spend?: number
  reason?: string
}

export interface SavedCard {
  id: string
  slug: string
  name: string
  business: string
  type: string
  source: string
  editable: boolean
  status: string
  audience?: string
  template?: string | null
  views?: number
  scans?: number
  shares?: number
  created_at: string
  updated_at: string
}

export interface RewardHistoryItem {
  id: string
  reward: string
  points: number
  date: string
  status: string
  type?: string
  balance_after?: number
}

export interface Referral {
  id: string
  name: string
  email: string
  joined: string
  reward: string
  status?: string
  source?: string
}

export interface ExchangeItem {
  id: string
  title: string
  type: string
  business: string
  value: string
  expires: string
  icon: string
  color: string
}

export interface NearbyOffer {
  id: string
  business: string
  category: string
  offer: string
  description?: string
  discount: string
  discount_type?: string
  discount_value?: number
  starts_at?: string | null
  ends_at?: string | null
  icon: string
  gradient: string
  distance?: string
}

export interface ConsumerNotification {
  id: string
  title: string
  message: string
  time: string
  type: 'cashback' | 'reward' | 'offer' | 'voucher' | 'family'
  read: boolean
  icon: string
  color: string
  action: { label: string; to: string }
}

export interface ConsumerBooking {
  id: string
  business: string
  business_id: string
  service: string
  date: string
  time: string
  status: string
  notes: string | null
  created_at: string
}

export interface FamilyInvitation {
  id: string
  name: string
  email: string
  phone: string | null
  relationship: string
  kind: 'Family' | 'Friend'
  status: 'pending' | 'accepted' | 'revoked' | 'expired'
  token: string
  invite_url: string
  expires_at: string
  accepted_at: string
  created_at: string
  inviter_name?: string | null
  can_accept?: boolean
  signed_in_email?: string
}

export interface ConsumerActivityItem {
  id?: string
  action: string
  time: string
  type: string
  status?: string
  value?: string
  source?: string
  detailTo?: string
}

export interface ConsumerPlan {
  id: string
  name: string
  level: string | null
  audience: string | null
  status: string
  started_at: string | null
  expires_at: string | null
  quotas: Record<string, number | boolean>
  feature_flags: Record<string, boolean>
  features: string[]
}

export interface ConsumerMembershipInfo {
  active: ConsumerPlan | null
  tier: { id: string; name: string; discount_type?: string; discount_value?: number } | null
  history: { id: string; state: string; status: string; started_at: string; expires_at: string | null }[]
  central: { level: string | null; tier: string | null; status: string | null; can_access_vcard: boolean }
}

export interface ConsumerWishItem {
  id: string
  title: string
  price?: string
  image?: string
  emoji: string
  gradient: string
  created_at: string
}

export interface ConsumerProfile {
  id: string
  name: string
  email: string
  phone: string
  location: string
  status: 'active' | 'inactive' | 'suspended'
  joined: string
  consumerId: string
  centralUserId: string
  membership: string
  membershipStatus: string
  vcardStatus: string
  cardStatus: string
  additionalEntitlements: number
  familyCardLimit: number
  friendCardLimit: number
  allocatedAdditionalCards: number
  familyAllocations: number
  friendAllocations: number
  unallocatedEntitlements: number
  primaryIssuingBusiness: string
  primaryIssuingBusinessId: string
  businessCount: number
  registrationSource: string
  lastActivityAt: string
  allocationType: string
  wallet: ConsumerWallet
  cardBalance: number
  stats: { cards: number; rewards: number; referrals: number; scans: number }
  savedCards: SavedCard[]
  rewardHistory: RewardHistoryItem[]
  referrals: Referral[]
  recentActivity: ConsumerActivityItem[]
  cardId: string
  cardTemplate: string
  cardCreated: string
  cardUpdated: string
  cardSource: string
  cardAcquisitionMethod: string
  cardSourcePlatform: string
  qrStatus: string
  qrId: string
  qrLastScanned: string
  qrUpdateFrequency: string
  qrLastContentUpdate: string
  eCardStatus: string
  eCardFaceValue: string
  eCardSource: string
  eCardId: string
  eCardIssueDate: string
  eCardExpiryDate: string
  additionalCards: { id: string; name: string; relationship: string; status: string; locked: boolean; allocatedAt: string }[]
  shareContent: { id: string; title: string; source: string; status: string; availableUntil: string }[]
  cardActivity: { action: string; time: string; type: string; actor: string; source: string; status: string }[]
  membershipHistory?: { state: string; date: string }[]
  plan?: ConsumerPlan | null
  expiresAt?: string | null
  /** Live card sections shown on the public shared card. */
  sharedSections?: { id: string; name: string; schema_id: string; enabled: boolean; sort_order?: number; content: Record<string, unknown> }[]
}

export interface Paginated<T> {
  items: T[]
  meta: { page: number; limit: number; total: number; totalPages: number }
}

function unwrap<T>(response: { data: unknown }): T {
  const body = response.data as { data?: T } | T
  return (body && typeof body === 'object' && 'data' in (body as Record<string, unknown>)
    ? (body as { data: T }).data
    : body) as T
}

export const consumerService = {
  async getProfile(): Promise<ConsumerProfile> {
    const res = await api.get('/consumer/profile')
    return unwrap<ConsumerProfile>(res)
  },

  async getDashboard(): Promise<{
    profile: ConsumerProfile
    wallet: ConsumerWallet
    stats: ConsumerProfile['stats']
    saved_cards: SavedCard[]
    recent_activity: ConsumerActivityItem[]
    nearby_offers: NearbyOffer[]
    membership: string
    membership_status: string
  }> {
    const res = await api.get('/consumer/dashboard')
    return unwrap(res)
  },

  async getProfileByEmail(_email: string): Promise<ConsumerProfile | null> {
    try {
      return await this.getProfile()
    } catch {
      return null
    }
  },

  async createProfile(data: { name: string; email?: string; phone?: string; location?: string }): Promise<ConsumerProfile> {
    // The account already exists (Central SSO JIT-provisions it). Setup only
    // completes the editable customer profile fields.
    return this.updateProfile(data)
  },

  async updateProfile(data: { name?: string; email?: string; phone?: string; location?: string }): Promise<ConsumerProfile> {
    const parts = (data.name || '').trim().split(/\s+/)
    const payload: Record<string, string> = {}
    if (data.name !== undefined) {
      payload.first_name = parts[0] || ''
      payload.last_name = parts.slice(1).join(' ')
    }
    if (data.email !== undefined) payload.email = data.email
    if (data.phone !== undefined) payload.phone = data.phone
    if (data.location !== undefined) payload.address = data.location

    const res = await api.patch('/consumer/profile', payload)
    return unwrap<ConsumerProfile>(res)
  },

  async getSavedCards(page = 1, limit = 100): Promise<SavedCard[]> {
    const res = await api.get('/consumer/cards', { params: { page, limit } })
    return unwrap<Paginated<SavedCard>>(res).items
  },

  async getRewardHistory(page = 1, limit = 100, status?: string): Promise<RewardHistoryItem[]> {
    const res = await api.get('/consumer/rewards', { params: { page, limit, status } })
    return unwrap<Paginated<RewardHistoryItem>>(res).items
  },

  async getReferrals(page = 1, limit = 100): Promise<Referral[]> {
    const res = await api.get('/consumer/referrals', { params: { page, limit } })
    return unwrap<Paginated<Referral>>(res).items
  },

  async inviteReferral(email: string): Promise<{ message: string; email: string }> {
    const res = await api.post('/consumer/referrals/invite', { email })
    return unwrap<{ message: string; email: string }>(res)
  },

  async getWallet(): Promise<ConsumerWallet> {
    const res = await api.get('/consumer/wallet')
    return unwrap<ConsumerWallet>(res)
  },

  async getWalletTransactions(page = 1, limit = 20) {
    const res = await api.get('/consumer/wallet/transactions', { params: { page, limit } })
    return unwrap<Paginated<{
      id: string
      type: 'CREDIT' | 'DEBIT'
      amount: number
      balance_after: number
      description: string | null
      created_at: string
    }>>(res)
  },

  async getMembership(): Promise<ConsumerMembershipInfo> {
    const res = await api.get('/consumer/membership')
    return unwrap<ConsumerMembershipInfo>(res)
  },

  async getStats(): Promise<ConsumerProfile['stats']> {
    const profile = await this.getProfile()
    return profile.stats
  },

  async getRecentActivity(filter = 'all', page = 1, limit = 100): Promise<ConsumerActivityItem[]> {
    const res = await api.get('/consumer/activity', { params: { page, limit, type: filter } })
    return unwrap<Paginated<ConsumerActivityItem>>(res).items
  },

  async getFamilyCards(): Promise<ConsumerProfile['additionalCards']> {
    const profile = await this.getProfile()
    return profile.additionalCards
  },

  async getShareContent(): Promise<ConsumerProfile['shareContent']> {
    const profile = await this.getProfile()
    return profile.shareContent
  },

  async getCardActivity(): Promise<ConsumerProfile['cardActivity']> {
    const profile = await this.getProfile()
    return profile.cardActivity
  },

  async getNearbyOffers(page = 1, limit = 20, category?: string): Promise<NearbyOffer[]> {
    const res = await api.get('/consumer/offers', { params: { page, limit, category } })
    return unwrap<Paginated<NearbyOffer>>(res).items
  },

  async getExchangeItems(page = 1, limit = 100): Promise<ExchangeItem[]> {
    const res = await api.get('/consumer/exchange-items', { params: { page, limit } })
    return unwrap<Paginated<ExchangeItem>>(res).items
  },

  async getRedeemItems(page = 1, limit = 100): Promise<ExchangeItem[]> {
    const res = await api.get('/consumer/redeem-items', { params: { page, limit } })
    return unwrap<Paginated<ExchangeItem>>(res).items
  },

  async getNotifications(page = 1, limit = 100, filter: 'all' | 'unread' | 'read' = 'all'): Promise<{
    items: ConsumerNotification[]
    unread: number
  }> {
    const res = await api.get('/consumer/notifications', { params: { page, limit, filter } })
    const body = unwrap<{ items: ConsumerNotification[]; unread: number }>(res)
    return { items: body.items || [], unread: body.unread || 0 }
  },

  async getUnreadNotificationCount(): Promise<number> {
    const { unread } = await this.getNotifications(1, 1, 'unread')
    return unread
  },

  async markNotification(id: string, read: boolean): Promise<ConsumerNotification> {
    const res = await api.patch(`/consumer/notifications/${id}`, { read })
    return unwrap<ConsumerNotification>(res)
  },

  async markAllNotificationsRead(): Promise<{ message: string }> {
    const res = await api.patch('/consumer/notifications/read-all')
    return unwrap<{ message: string }>(res)
  },

  async dismissNotification(id: string): Promise<{ message: string }> {
    const res = await api.delete(`/consumer/notifications/${id}`)
    return unwrap<{ message: string }>(res)
  },

  async getBookings(page = 1, limit = 100): Promise<Paginated<ConsumerBooking>> {
    const res = await api.get('/consumer/bookings', { params: { page, limit } })
    return unwrap<Paginated<ConsumerBooking>>(res)
  },

  async cancelBooking(id: string): Promise<ConsumerBooking> {
    const res = await api.patch(`/consumer/bookings/${id}/cancel`)
    return unwrap<ConsumerBooking>(res)
  },

  async rescheduleBooking(id: string, payload: { date: string; start_time: string }): Promise<ConsumerBooking> {
    const res = await api.patch(`/consumer/bookings/${id}/reschedule`, payload)
    return unwrap<ConsumerBooking>(res)
  },

  async getFamilyInvitations(): Promise<FamilyInvitation[]> {
    const res = await api.get('/consumer/family-invitations')
    return unwrap<FamilyInvitation[]>(res)
  },

  async createFamilyInvitation(payload: { name: string; email: string; phone?: string; relationship: string; kind: 'Family' | 'Friend' }): Promise<FamilyInvitation> {
    const res = await api.post('/consumer/family-invitations', payload)
    return unwrap<FamilyInvitation>(res)
  },

  async revokeFamilyInvitation(id: string): Promise<void> {
    await api.delete(`/consumer/family-invitations/${id}`)
  },

  async getFamilyInvitationByToken(token: string): Promise<FamilyInvitation> {
    const res = await api.get(`/consumer/family-invitations/token/${token}`)
    return unwrap<FamilyInvitation>(res)
  },

  async acceptFamilyInvitation(token: string): Promise<{ accepted: boolean; relationship: string; inviter_name: string }> {
    const res = await api.post(`/consumer/family-invitations/token/${token}/accept`)
    return unwrap<{ accepted: boolean; relationship: string; inviter_name: string }>(res)
  },

  async getWishlist(): Promise<ConsumerWishItem[]> {
    const res = await api.get('/consumer/wishlist')
    return unwrap<ConsumerWishItem[]>(res)
  },

  async addWish(data: { title: string; price?: string; image?: string; emoji?: string; gradient?: string }): Promise<ConsumerWishItem> {
    const res = await api.post('/consumer/wishlist', data)
    return unwrap<ConsumerWishItem>(res)
  },

  async updateWish(id: string, data: { title?: string; price?: string; image?: string; emoji?: string; gradient?: string }): Promise<ConsumerWishItem> {
    const res = await api.patch(`/consumer/wishlist/${id}`, data)
    return unwrap<ConsumerWishItem>(res)
  },

  async removeWish(id: string): Promise<{ message: string }> {
    const res = await api.delete(`/consumer/wishlist/${id}`)
    return unwrap<{ message: string }>(res)
  },

  async associateCard(cardId: string, business?: string): Promise<SavedCard> {
    const res = await api.post('/consumer/cards/claim', {
      card_id: cardId,
      business_id: business,
    })
    return unwrap<SavedCard>(res)
  },

  async getCardIssuance(token: string): Promise<{
    id: string
    email: string
    status: string
    expires_at: string
    can_claim: boolean
    business: { id: string; name: string; slug: string } | null
    template: { id: string; name: string } | null
  }> {
    const res = await api.get(`/consumer/card-issuances/${encodeURIComponent(token)}`)
    return unwrap(res)
  },

  async claimCardIssuance(token: string): Promise<{ card: SavedCard; issuance: { id: string; status: string } }> {
    const res = await api.post('/consumer/cards/claim-issuance', { token })
    return unwrap(res)
  },

  async getCardBalance(): Promise<number> {
    const wallet = await this.getWallet()
    return wallet.cardBalance
  },

  // ── Progression ──

  async getProgression(): Promise<ConsumerProgressionSummary> {
    const res = await api.get('/consumer/progression')
    return unwrap<ConsumerProgressionSummary>(res)
  },

  async evaluateProgression(): Promise<ConsumerProgressionEvalResult> {
    const res = await api.post('/consumer/progression/evaluate')
    return unwrap<ConsumerProgressionEvalResult>(res)
  },

  // ── eCards & Subcard Attachment ──

  async getMyECards(status?: string): Promise<ECardItem[]> {
    const res = await api.get('/ecards', { params: status ? { status } : undefined })
    return unwrap<ECardItem[]>(res)
  },

  async claimECard(id: string, idempotencyKey?: string): Promise<ECardItem> {
    const res = await api.post(
      `/ecards/${id}/claim`,
      idempotencyKey ? { idempotency_key: idempotencyKey } : {},
      idempotencyKey ? { headers: { 'idempotency-key': idempotencyKey } } : undefined,
    )
    return unwrap<ECardItem>(res)
  },

  async claimECardByCode(payload: {
    code?: string
    token?: string
    idempotency_key?: string
  }): Promise<ECardItem> {
    const res = await api.post(
      '/ecards/claim',
      payload,
      payload.idempotency_key ? { headers: { 'idempotency-key': payload.idempotency_key } } : undefined,
    )
    return unwrap<ECardItem>(res)
  },

  async redeemECard(
    id: string,
    payload?: { amount?: number; order_amount?: number; business_id?: string; product_id?: string; location_id?: string; idempotency_key?: string },
    idempotencyKey?: string,
  ): Promise<unknown> {
    const res = await api.post(
      `/ecards/${id}/redeem`,
      payload ?? {},
      idempotencyKey ? { headers: { 'idempotency-key': idempotencyKey } } : undefined,
    )
    return unwrap(res)
  },

  async attachECardToSubcard(ecardId: string, childCardId: string): Promise<ConsumerWalletECard> {
    const res = await api.post(`/consumer/ecards/${ecardId}/attach-subcard`, {
      child_card_id: childCardId,
    })
    return unwrap<ConsumerWalletECard>(res)
  },

  async detachECardFromSubcard(ecardId: string): Promise<ConsumerWalletECard> {
    const res = await api.delete(`/consumer/ecards/${ecardId}/attach-subcard`)
    return unwrap<ConsumerWalletECard>(res)
  },

  // ── User Settings (persisted by the API) ──

  async getUserSettings(): Promise<ConsumerUserSettings> {
    const res = await api.get('/users/me/settings')
    return unwrap<ConsumerUserSettings>(res)
  },

  async updateUserSettings(settings: {
    language?: string
    theme_mode?: 'light' | 'dark'
    notifications?: Record<string, boolean>
    notification_prefs?: Record<string, boolean>
  }): Promise<ConsumerUserSettings> {
    const payload: {
      language?: string
      theme_mode?: 'light' | 'dark'
      notification_prefs?: Record<string, boolean>
    } = {}
    if (settings.language !== undefined) payload.language = settings.language
    if (settings.theme_mode !== undefined) payload.theme_mode = settings.theme_mode
    const prefs = settings.notification_prefs ?? settings.notifications
    if (prefs !== undefined) payload.notification_prefs = prefs

    const res = await api.patch('/users/me/settings', payload)
    return unwrap<ConsumerUserSettings>(res)
  },

  // ── Share ──

  async listShareableContent(params?: { business_id?: string; content_type?: ShareableContentType }): Promise<ShareableContentItem[]> {
    const res = await api.get('/shares/content', { params })
    return unwrap<ShareableContentItem[]>(res)
  },

  async recordShare(payload: { card_id?: string; shareable_content_id?: string; platform: string; metadata?: Record<string, unknown> }): Promise<unknown> {
    const res = await api.post('/shares', payload)
    return unwrap(res)
  },

  // ── Contact Exchange ──

  async listExchanges(): Promise<ContactExchangeItem[]> {
    const res = await api.get('/exchanges')
    return unwrap<ContactExchangeItem[]>(res)
  },

  async initiateExchange(payload?: {
    initiator_card_id?: string
    business_id?: string
    channel?: 'qr' | 'link' | 'nfc' | 'code'
    ttl_minutes?: number
  }): Promise<ContactExchangeItem> {
    const res = await api.post('/exchanges/initiate', payload ?? {})
    return unwrap<ContactExchangeItem>(res)
  },

  async acceptExchange(payload: { exchange_code: string; recipient_card_id?: string }): Promise<ContactExchangeItem> {
    const res = await api.post('/exchanges/accept', payload)
    return unwrap<ContactExchangeItem>(res)
  },

  async cancelExchange(id: string): Promise<void> {
    await api.delete(`/exchanges/${id}`)
  },

  // ── Unified Redeem ──

  async verifyRedeem(payload: {
    code: string
    business_id?: string
    product_id?: string
    location_id?: string
    order_amount?: number
  }): Promise<RedeemVerifyResult> {
    const res = await api.post('/redeem/verify', payload)
    return unwrap<RedeemVerifyResult>(res)
  },

  async confirmRedeem(
    payload: {
      code: string
      business_id?: string
      product_id?: string
      location_id?: string
      order_amount?: number
      amount?: number
      idempotency_key?: string
    },
    idempotencyKey?: string,
  ): Promise<unknown> {
    const res = await api.post(
      '/redeem/confirm',
      payload,
      idempotencyKey ? { headers: { 'idempotency-key': idempotencyKey } } : undefined,
    )
    return unwrap(res)
  },
}

/** @deprecated kept for callers that imported the old user-shaped helper. */
export type { User }
