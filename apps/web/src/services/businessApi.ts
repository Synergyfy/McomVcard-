import api from './api'
import {
  CardType,
  CardProduct,
  CardAudience,
  type DynamicQrCodeItem,
  type ShareableContentItem,
  type ShareableContentType,
  type ECardItem,
} from '../types'

function unwrap<T>(res: { data: unknown }): T {
  const d = res.data as Record<string, unknown> | null
  if (d && typeof d === 'object' && 'success' in d && 'data' in d) {
    return d.data as T
  }
  return res.data as T
}

// ── Business ──

export interface BusinessCategory {
  id: string
  name: string
  description: string | null
}

export interface BusinessLocation {
  id: string
  business_id: string
  address: string | null
  city: string | null
  state: string | null
  country: string | null
  postcode: string | null
  latitude: number | null
  longitude: number | null
}

export interface BusinessHour {
  id: string
  business_id: string
  day_of_week: number
  opens_at: string | null
  closes_at: string | null
  is_closed: boolean
}

export interface Brand {
  id: string
  business_id: string
  name: string
  description: string | null
  logo_url: string | null
}

export interface Business {
  id: string
  owner_id: string
  category_id: string | null
  category: BusinessCategory | null
  /** Central Hub taxonomy labels (canonical source of truth). */
  sector?: string | null
  category_name?: string | null
  sub_category?: string | null
  name: string
  slug: string
  description: string | null
  email: string | null
  phone: string | null
  website: string | null
  status: string
  locations: BusinessLocation[]
  hours: BusinessHour[]
  brands: Brand[]
  created_at: string
  updated_at: string
}

// ── Notification ──

export interface Notification {
  id: string
  user_id: string
  type: string
  title: string
  message: string | null
  data: Record<string, unknown> | null
  read_at: string | null
  created_at?: string
  createdAt?: string
}

// ── Wallet ──

export interface Wallet {
  id: string | null
  user_id: string
  balance: number
  available_balance?: number
  currency: string
  status: string
  created_at: string | null
  updated_at?: string | null
}

export interface WalletTransaction {
  id: string
  wallet_id: string | null
  type: string
  amount: number
  balance_after: number
  description: string | null
  reference?: string | null
  category?: string | null
  created_at: string
}

// ── Membership ──

export interface MembershipTierSummary {
  id: string
  name: string
  discount_type: string
  discount_value: number
}

export interface Membership {
  id: string
  user_id: string
  membership_tier_id: string
  tier: MembershipTierSummary
  status: string
  started_at: string
  expires_at: string | null
  created_at: string
}

// ── Dashboard Stats ──

export interface DashboardStats {
  totalCards: number
  totalShares: number
  totalAppointments: number
  pendingAppointments: number
  completedAppointments: number
  activeCampaigns: number
  totalReviews: number
  avgRating: number
  totalWalletCredits: number
  totalRewardsRedeemed: number
  activeMemberships: number
}

// ── Activity ──

export interface ActivityItem {
  id: string
  business_id: string
  user_id: string | null
  type: string
  title: string
  description: string | null
  metadata: Record<string, unknown> | null
  /** Persisted API payload uses camelCase; older consumers read snake_case. */
  created_at?: string
  createdAt?: string
}

// ── Analytics ──

export interface AnalyticsOverview {
  [eventType: string]: number
}

// ── Customers ──

export interface Customer {
  name: string
  email: string
  phone: string | null
  userId: string | null
  status: 'active' | 'new' | 'at-risk'
  tier: string | null
  memberSince: string | null
  firstActivity: string
  lastActivity: string
  totalAppointments: number
  totalReviews: number
  totalShares: number
  totalNotes?: number
}

// ── Customer Detail ──

export interface CustomerMembershipInfo {
  tier: string | null
  status: string
  startedAt: string
  expiresAt: string | null
}

export interface CustomerAppointmentItem {
  id: string
  service: string | null
  date: string
  start_time: string
  end_time: string
  status: string
  created_at: string
}

export interface CustomerReviewItem {
  id: string
  rating: number
  comment: string | null
  status: string
  created_at: string
}

export interface CustomerShareItem {
  id: string
  platform: string
  created_at: string
}

export interface CustomerActivityItem {
  id: string
  type: string
  title: string
  description: string | null
  created_at: string
}

export interface CustomerNoteItem {
  id: string
  customer_email: string
  note: string
  author_id: string | null
  author_name: string | null
  created_at: string
  updated_at: string
}

export interface CustomerDetail {
  customer: Customer
  membership: CustomerMembershipInfo | null
  appointments: CustomerAppointmentItem[]
  reviews: CustomerReviewItem[]
  shares: CustomerShareItem[]
  activity: CustomerActivityItem[]
  notes: CustomerNoteItem[]
}

// ── Rewards ──

export interface RewardBalance {
  id: string
  user_id: string
  balance: number
  status: string
  created_at: string
  updated_at?: string
}

export interface RewardTransaction {
  id: string
  reward_balance_id: string
  type: 'EARN' | 'REDEEM' | 'EXPIRE' | 'ADJUST'
  amount: number
  balance_after: number
  description: string | null
  created_at: string
}

// ── Campaigns / Offers / Coupons ──

export interface CampaignTemplate {
  id: string
  name: string
  type: string
  description: string | null
  suggested_reward: string | null
  status: string
  created_at: string
  updated_at: string
}

export interface Campaign {
  id: string
  business_id: string
  season_id: string | null
  name: string
  type: string
  status: 'draft' | 'active' | 'paused' | 'ended'
  description: string | null
  budget: number | null
  starts_at: string | null
  ends_at: string | null
  created_at: string
  updated_at: string
  offers?: Offer[]
}

export interface Offer {
  id: string
  campaign_id: string
  business_id: string
  title: string
  description: string | null
  discount_type: 'PERCENT' | 'FIXED'
  discount_value: number
  is_active: boolean
  created_at: string
  updated_at: string
  coupons?: Coupon[]
}

export interface Coupon {
  id: string
  offer_id: string
  business_id: string
  code: string
  discount_type: 'PERCENT' | 'FIXED'
  discount_value: number
  max_uses: number
  used_count: number
  expires_at: string | null
  status: 'draft' | 'active' | 'expired'
  created_at: string
  updated_at: string
}

// ── Gift Cards ──

export interface GiftCard {
  id: string
  business_id: string
  title: string
  value: number
  price: number
  status: 'active' | 'paused'
  sold: number
  created_at: string
  updated_at: string
}

// ── Cashback Programs ──

export interface CashbackProgram {
  id: string
  business_id: string
  title: string
  rate: number
  status: 'active' | 'off'
  earned: number
  created_at: string
  updated_at: string
}

// ── VCard (Card) ──

export interface VCardProfile {
  id: string
  card_id: string
  display_name: string
  bio: string | null
  job_title: string | null
  email: string | null
  phone: string | null
  avatar: string | null
  cover_image: string | null
  location: string | null
  website: string | null
}

export interface VCardCustomization {
  id: string
  card_id: string
  logo: string | null
  hero_image: string | null
  primary_color: string | null
  secondary_color: string | null
  font: string | null
  layout: string | null
  configuration: Record<string, unknown> | null
}

export interface VCardSocialLink {
  id: string
  card_id: string
  platform: string
  url: string
  display_order: number
  is_active: boolean
}

export interface VCardAccess {
  id: string
  card_id: string
  is_enabled: boolean
  hint: string | null
  protected_section_ids: string[] | null
  access_expiry: string
  expires_at: string | null
}

export interface VCardSection {
  id: string
  card_id: string
  schema_id: string
  face?: 'front' | 'back'
  name: string
  locked: boolean
  enabled: boolean
  sort_order: number
  content: Record<string, unknown>
}

export interface VCardCentreControl {
  id: string
  card_id: string
  centre_id: string
  enabled: boolean
  edit_allowed: boolean
  settings: Record<string, unknown>
}

export interface VCard {
  id: string
  owner_id: string
  business_id: string | null
  template_id: string | null
  type: string
  slug: string
  status: string
  name: string | null
  description: string | null
  category: string | null
  url_slug: string | null
  views: number
  scans: number
  shares: number
  assigned_at: string | null
  last_admin_update: string | null
  profile: VCardProfile | null
  customization: VCardCustomization | null
  social_links: VCardSocialLink[]
  access: VCardAccess | null
  sections: VCardSection[]
  centre_controls: VCardCentreControl[]
  template: Template | null
  owner?: { id: string; first_name: string | null; last_name: string | null; email: string } | null
  business?: { id: string; name: string; slug: string; email: string | null; phone: string | null; website: string | null } | null
  /** Public consumer level for the badge (e.g. "Bronze"). */
  membership_level?: string | null
  personalization?: Record<string, string>
  created_at: string
  updated_at: string
}

export interface VCardStats {
  card_id: string
  views: number
  scans: number
  shares: number
  events: Record<string, number>
}

export interface ConsumerCardIssuanceItem {
  id: string
  business_id: string
  email: string
  template_id: string | null
  status: 'pending' | 'claimed' | 'revoked' | 'expired' | string
  token: string
  claim_url: string
  expires_at: string
  claimed_by_user_id: string | null
  claimed_card_id: string | null
  created_at: string
  updated_at: string
}

export interface Template {
  id: string
  name: string
  slug: string
  code?: string | null
  content?: Record<string, unknown> | null
  kind?: 'vcard' | 'card' | string | null
  path: string | null
  preview_url: string | null
  category: string | null
  status: string
  is_business: boolean
  is_consumer: boolean
  font_family: string | null
  primary_color: string | null
  secondary_color: string | null
  button_style: string | null
  logo_position: string | null
  bg_style: string | null
  sections: Record<string, boolean> | null
  required_membership_level?: string | null
  usage: number
  fields: TemplateField[]
}

export interface TemplateField {
  id: string
  field_key: string
  label: string
  field_type: string
  is_editable: boolean
  is_required: boolean
  display_order: number
  options: Record<string, unknown> | null
}

// ── Business Permissions ──

export interface BusinessPermissions {
  business: { id: string; name: string } | null
  has_membership: boolean
  tier_name: string | null
  plan_level: 'Bronze' | 'Silver' | 'Gold' | 'Platinum'
  plan_tier: 'Normal' | 'Pro' | 'Pro+'
  limits: {
    vcards: number | null
    business_cards: number | null
    friends_family: number | null
    qr_routing_rules: number | null
  }
  allocated: {
    vcards: number
    business_cards: number
  }
  remaining: {
    vcards: number | null
    business_cards: number | null
  }
}

// ── Seasons ──

export interface Season { id: string; name: string; description: string | null; starts_at: string; ends_at: string; status: string; color: string | null }

// ── Membership benefits ──

export interface MembershipBenefit { id: string; name: string; description: string | null; status: string }

// ── Business family / Friends & Family ──

export type BusinessFamilyStatus = 'allocated' | 'active' | 'suspended' | 'removed'

export interface BusinessFamilyMember {
  id: string
  business_id: string
  name: string
  email: string | null
  phone: string | null
  relationship: string
  avatar: string | null
  status: BusinessFamilyStatus
  created_at: string
  updated_at: string
}

// ── Services ──

export interface BusinessService {
  id: string
  business_id: string
  name: string
  description: string | null
  price: number
  currency: string
  duration: number | null
  status: string
}

// ── Appointments ──

export interface AppointmentItem {
  id: string
  business_id: string
  service_id: string | null
  service: { id: string; name: string; price: number; currency: string } | null
  customer_name: string
  customer_email: string
  customer_phone: string | null
  date: string
  start_time: string
  end_time: string
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed'
  notes: string | null
  is_paid: boolean
  created_at: string
  updated_at: string
}

export interface BookingRule {
  id: string | null
  business_id: string | null
  enabled: boolean
  default_duration: number
  buffer: number
  lead_time_hours: number
  advance_window_days: number
  require_payment: boolean
  confirmation_message: string | null
  cancellation_policy: string | null
}

export interface AvailabilitySlot {
  id: string | null
  business_id: string
  day_of_week: number
  start_time: string
  end_time: string
  is_closed: boolean
}

// ── Reports ──

export interface ReportChartPoint { label: string; value: number }

export interface BusinessReport {
  range: string
  metrics: { label: string; value: string; change?: string; trend?: 'up' | 'down' | 'flat' }[]
  dailyViews: ReportChartPoint[]
  dailyScans: ReportChartPoint[]
  topLocations: { country: string; count: number }[]
  deviceBreakdown: { device: string; count: number }[]
  customerActivity: { action: string; count: number }[]
  membershipUsage: { resource: string; used: number; limit: string }[]
}

export interface QrStats {
  totalScans: number
  todayScans: number
  uniqueScanners: number
  series: ReportChartPoint[]
  devices: { label: string; pct: number }[]
}

export interface QrCodeItem {
  id: string
  card_id: string
  business_id?: string | null
  title?: string | null
  destination_type: string
  destination: string
  is_active: boolean
  content_payload?: Record<string, unknown>
  active_from?: string | null
  active_until?: string | null
  schedule_rules?: Record<string, unknown>
  enable_social_share_on_scan?: boolean
  share_payload?: Record<string, unknown>
  max_scans?: number | null
  scans?: number
  url: string
  created_at: string
  updated_at: string
}

export interface CreateQrCodePayload {
  card_id: string
  business_id?: string
  title?: string
  destination_type: 'VCARD' | 'BUSINESS_PROFILE' | 'OFFER' | 'CAMPAIGN'
  destination: string
  content_payload?: Record<string, unknown>
  active_from?: string | null
  active_until?: string | null
  schedule_rules?: Record<string, unknown>
  enable_social_share_on_scan?: boolean
  share_payload?: Record<string, unknown>
  max_scans?: number | null
}

export interface UpdateQrCodePayload {
  business_id?: string | null
  title?: string | null
  destination_type?: 'VCARD' | 'BUSINESS_PROFILE' | 'OFFER' | 'CAMPAIGN'
  destination?: string
  is_active?: boolean
  content_payload?: Record<string, unknown>
  active_from?: string | null
  active_until?: string | null
  schedule_rules?: Record<string, unknown>
  enable_social_share_on_scan?: boolean
  share_payload?: Record<string, unknown>
  max_scans?: number | null
}

export interface CreateShareableContentPayload {
  business_id?: string
  content_type: ShareableContentType
  title: string
  summary?: string
  media_url?: string
  target_url?: string
  active_from?: string | null
  active_until?: string | null
  is_active?: boolean
}

export interface CreateECardPayload {
  vendor_id?: string
  business_id?: string
  assigned_to_user_id?: string
  assigned_child_card_id?: string
  recipient_email?: string
  open_claim?: boolean
  code?: string
  title: string
  description?: string
  value: number
  currency?: string
  minimum_spend?: number
  valid_from?: string
  expires_at?: string
  allowed_business_ids?: string[]
  allowed_product_ids?: string[]
  allowed_location_ids?: string[]
  allow_family_subcard?: boolean
  allow_friend_subcard?: boolean
}

export interface VerifyECardPayload {
  code: string
  business_id: string
  order_amount?: number
  product_id?: string
  location_id?: string
}

export interface RedeemECardPayload extends VerifyECardPayload {
  amount?: number
  idempotency_key?: string
}

export interface ECardVerification {
  eligible: boolean
  reason: string | null
  eCard: {
    id: string
    code: string
    title: string
    description: string | null
    currency: string
    value: number
    remaining_balance: number
    minimum_spend: number
    status: string
    expires_at: string | null
  }
  holder: { id: string; name: string; email: string } | null
}

export interface ECardRedemptionItem {
  id: string
  voucher_id: string
  code: string | null
  title: string | null
  type: string
  order_amount: number | null
  note: string | null
  created_at: string | null
}

export interface IssueGiftCardECardPayload {
  title?: string
  assigned_to_user_id?: string
  code?: string
  minimum_spend?: number
  valid_from?: string
  expires_at?: string
  allowed_business_ids?: string[]
  allowed_product_ids?: string[]
  allowed_location_ids?: string[]
  allow_family_subcard?: boolean
  allow_friend_subcard?: boolean
}

export interface PublicBusinessItem {
  id: string
  name: string
  slug: string
  description: string | null
  email: string | null
  phone: string | null
  website: string | null
  status: string
  is_featured?: boolean
  category: BusinessCategory | null
  sector?: string | null
  category_name?: string | null
  sub_category?: string | null
  locations: BusinessLocation[]
  hours?: BusinessHour[]
  brands?: Brand[]
  created_at: string
}

// ── API Service ──

export const businessService = {
  async getMyBusinesses(): Promise<Business[]> {
    const res = await api.get('/users/me/businesses')
    return unwrap<Business[]>(res)
  },

  async getBusiness(id: string): Promise<Business> {
    const res = await api.get(`/businesses/${id}`)
    return unwrap<Business>(res)
  },

  async getBusinessBySlug(slug: string): Promise<Business> {
    const res = await api.get(`/businesses/by-slug/${slug}`)
    return unwrap<Business>(res)
  },

  async getPublicDirectory(params?: { search?: string; category?: string; featured?: boolean }): Promise<PublicBusinessItem[]> {
    const query: Record<string, string> = {}
    if (params?.search) query.search = params.search
    if (params?.category) query.category = params.category
    if (params?.featured !== undefined) query.featured = String(params.featured)
    const res = await api.get('/businesses/directory', { params: query })
    return unwrap<PublicBusinessItem[]>(res)
  },

  async getPublicBusinessBySlug(slug: string): Promise<PublicBusinessItem | null> {
    try {
      const res = await api.get(`/businesses/public/${encodeURIComponent(slug)}`)
      return unwrap<PublicBusinessItem>(res)
    } catch {
      return null
    }
  },

  async getCategories(): Promise<BusinessCategory[]> {
    const res = await api.get('/catalog/categories')
    const rows = unwrap<Array<{ id: string; name: string; description?: string | null }>>(res)
    return Array.isArray(rows)
      ? rows.map((category) => ({
          id: category.id,
          name: category.name,
          description: category.description ?? null,
        }))
      : []
  },

  // ── Notifications ──

  async getNotifications(unreadOnly = false): Promise<Notification[]> {
    const params = unreadOnly ? { unread: 'true' } : {}
    const res = await api.get('/notifications', { params })
    return unwrap<Notification[]>(res)
  },

  async getUnreadCount(): Promise<number> {
    const res = await api.get('/notifications/unread-count')
    return unwrap<{ unread_count: number }>(res).unread_count
  },

  // ── Wallet ──

  async getWallet(): Promise<Wallet | null> {
    try {
      const res = await api.get('/wallet')
      return unwrap<Wallet>(res)
    } catch {
      return null
    }
  },

  async getWalletTransactions(): Promise<WalletTransaction[]> {
    try {
      const res = await api.get('/wallet/transactions')
      return unwrap<WalletTransaction[]>(res)
    } catch {
      return []
    }
  },

  // ── Membership ──

  async getMyMemberships(): Promise<Membership[]> {
    try {
      const res = await api.get('/memberships')
      return unwrap<Membership[]>(res)
    } catch {
      return []
    }
  },

  // ── Dashboard Stats ──

  async getDashboardStats(): Promise<DashboardStats | null> {
    try {
      const res = await api.get('/dashboard/stats')
      return unwrap(res)
    } catch {
      return null
    }
  },

  // ── Activity Feed ──

  async getActivity(limit = 20, offset = 0): Promise<{ items: ActivityItem[]; total: number }> {
    try {
      const res = await api.get('/activity', { params: { limit, offset } })
      return unwrap(res)
    } catch {
      return { items: [], total: 0 }
    }
  },

  // ── Analytics ──

  async getAnalyticsOverview(): Promise<AnalyticsOverview> {
    try {
      const res = await api.get('/analytics/overview')
      return unwrap(res)
    } catch {
      return {}
    }
  },

  // ── Customers ──

  async getCustomers(limit = 50, offset = 0): Promise<{ items: Customer[]; total: number }> {
    try {
      const res = await api.get('/customers', { params: { limit, offset } })
      return unwrap(res)
    } catch {
      return { items: [], total: 0 }
    }
  },

  async getCustomerDetail(email: string): Promise<CustomerDetail | null> {
    try {
      const res = await api.get(`/customers/${encodeURIComponent(email)}/detail`)
      return unwrap(res)
    } catch (err: unknown) {
      // 404 = customer genuinely not found; surface null so the page can show its not-found state
      if (err && typeof err === 'object' && 'response' in err) {
        const status = (err as { response?: { status?: number } }).response?.status
        if (status === 404) return null
      }
      throw err
    }
  },

  async getCustomerNotes(email: string): Promise<{ items: CustomerNoteItem[]; total: number }> {
    try {
      const res = await api.get(`/customers/${encodeURIComponent(email)}/notes`)
      return unwrap(res)
    } catch {
      return { items: [], total: 0 }
    }
  },

  async createCustomerNote(email: string, note: string): Promise<CustomerNoteItem | null> {
    try {
      const res = await api.post(`/customers/${encodeURIComponent(email)}/notes`, { note })
      return unwrap(res)
    } catch {
      return null
    }
  },

  async updateCustomerNote(noteId: string, note: string): Promise<CustomerNoteItem | null> {
    try {
      const res = await api.patch(`/customers/notes/${noteId}`, { note })
      return unwrap(res)
    } catch {
      return null
    }
  },

  async deleteCustomerNote(noteId: string): Promise<boolean> {
    try {
      await api.delete(`/customers/notes/${noteId}`)
      return true
    } catch {
      return false
    }
  },

  // ── VCards (Cards) ──

  async getMyVCards(): Promise<VCard[]> {
    try {
      const res = await api.get('/users/me/cards')
      return unwrap(res)
    } catch {
      return []
    }
  },

  async getVCardsByBusiness(businessId: string): Promise<VCard[]> {
    try {
      const res = await api.get(`/businesses/${businessId}/cards`)
      return unwrap(res)
    } catch {
      return []
    }
  },

  async getIssuedConsumerCards(businessId: string): Promise<VCard[]> {
    try {
      const res = await api.get(`/businesses/${businessId}/consumer-cards`)
      return unwrap(res)
    } catch {
      return []
    }
  },

  async getConsumerCardIssuances(businessId: string): Promise<ConsumerCardIssuanceItem[]> {
    try {
      const res = await api.get(`/businesses/${businessId}/consumer-card-issuances`)
      return unwrap(res)
    } catch {
      return []
    }
  },

  async issueConsumerCard(businessId: string, data: { email: string; template_id?: string }): Promise<ConsumerCardIssuanceItem | null> {
    const { issuance } = await this.issueConsumerCardWithError(businessId, data)
    return issuance
  },

  async issueConsumerCardWithError(
    businessId: string,
    data: { email: string; template_id?: string },
  ): Promise<{ issuance: ConsumerCardIssuanceItem | null; error: string | null }> {
    try {
      const res = await api.post(`/businesses/${businessId}/consumer-cards/issue`, data)
      return { issuance: unwrap<ConsumerCardIssuanceItem>(res), error: null }
    } catch (caught) {
      const error = caught as { response?: { data?: { message?: string | string[] } }; message?: string }
      const raw = error.response?.data?.message
      const message = Array.isArray(raw) ? raw.join(' ') : raw
      return { issuance: null, error: message || error.message || 'Could not issue this card invitation' }
    }
  },

  async resendConsumerCardIssuance(businessId: string, issuanceId: string): Promise<ConsumerCardIssuanceItem | null> {
    try {
      const res = await api.post(`/businesses/${businessId}/consumer-card-issuances/${issuanceId}/resend`)
      return unwrap(res)
    } catch {
      return null
    }
  },

  async revokeConsumerCardIssuance(businessId: string, issuanceId: string): Promise<ConsumerCardIssuanceItem | null> {
    try {
      const res = await api.post(`/businesses/${businessId}/consumer-card-issuances/${issuanceId}/revoke`)
      return unwrap(res)
    } catch {
      return null
    }
  },

  async getVCard(cardId: string): Promise<VCard | null> {
    try {
      const res = await api.get(`/cards/${cardId}`)
      return unwrap(res)
    } catch {
      return null
    }
  },

  async getVCardResolved(cardId: string): Promise<VCard | null> {
    try {
      const res = await api.get(`/cards/${cardId}/resolved`)
      return unwrap(res)
    } catch {
      return null
    }
  },

  async getPublicVCardResolved(slug: string): Promise<VCard | null> {
    try {
      const res = await api.get(`/cards/public/${encodeURIComponent(slug)}/resolved`)
      return unwrap(res)
    } catch {
      return null
    }
  },

  async getVCardStats(cardId: string): Promise<VCardStats | null> {
    try {
      const res = await api.get(`/cards/${cardId}/stats`)
      return unwrap(res)
    } catch {
      return null
    }
  },

  async getVCardSections(cardId: string): Promise<VCardSection[]> {
    try {
      const res = await api.get(`/cards/${cardId}/sections`)
      return unwrap(res)
    } catch {
      return []
    }
  },

  async upsertVCardSections(cardId: string, sections: { schema_id: string; face?: 'front' | 'back'; name?: string; locked?: boolean; enabled?: boolean; sort_order?: number; content?: Record<string, unknown> }[]): Promise<VCardSection[]> {
    try {
      const res = await api.patch(`/cards/${cardId}/sections`, sections)
      return unwrap(res)
    } catch {
      return []
    }
  },

  async getVCardCentreControls(cardId: string): Promise<VCardCentreControl[]> {
    try {
      const res = await api.get(`/cards/${cardId}/centre-controls`)
      return unwrap(res)
    } catch {
      return []
    }
  },

  async upsertVCardCentreControls(cardId: string, controls: { centre_id: string; enabled?: boolean; edit_allowed?: boolean; settings?: Record<string, unknown> }[]): Promise<VCardCentreControl[]> {
    try {
      const res = await api.patch(`/cards/${cardId}/centre-controls`, controls)
      return unwrap(res)
    } catch {
      return []
    }
  },

  async updateCard(cardId: string, dto: { slug?: string; type?: CardType; template_id?: string | null; business_id?: string | null; name?: string; description?: string; category?: string; status?: string }): Promise<VCard | null> {
    try {
      const res = await api.patch(`/cards/${cardId}`, dto)
      return unwrap(res)
    } catch {
      return null
    }
  },

  async trackCardEvent(slug: string, event: 'view' | 'scan' | 'share'): Promise<void> {
    try {
      await api.post(`/cards/public/${encodeURIComponent(slug)}/track`, { event })
    } catch {
      // tracking is best-effort — never block the UI
    }
  },

  async applyTemplate(cardId: string, templateId: string): Promise<VCard | null> {
    try {
      const res = await api.post(`/cards/${cardId}/apply-template`, { template_id: templateId })
      return unwrap(res)
    } catch {
      return null
    }
  },

  async duplicateCard(cardId: string): Promise<VCard | null> {
    try {
      const res = await api.post(`/cards/${cardId}/duplicate`)
      return unwrap(res)
    } catch {
      return null
    }
  },

  async getBusinessPermissions(): Promise<BusinessPermissions | null> {
    try {
      const res = await api.get('/users/me/business-permissions')
      return unwrap(res)
    } catch {
      return null
    }
  },

  async createCard(dto: { slug?: string; type?: CardType; card_product?: CardProduct; audience?: CardAudience; template_id?: string; business_id?: string }): Promise<VCard | null> {
    try {
      const res = await api.post('/cards', dto)
      return unwrap(res)
    } catch {
      return null
    }
  },

  async getCardAccess(cardId: string): Promise<VCardAccess | null> {
    try {
      const res = await api.get(`/cards/${cardId}/access`)
      return unwrap(res)
    } catch {
      return null
    }
  },

  async createCardAccess(cardId: string, dto: { is_enabled?: boolean; password?: string; hint?: string; protected_section_ids?: string[] }): Promise<VCardAccess | null> {
    try {
      const res = await api.post(`/cards/${cardId}/access`, dto)
      return unwrap(res)
    } catch {
      return null
    }
  },

  async updateCardAccess(cardId: string, dto: { is_enabled?: boolean; password?: string; hint?: string; protected_section_ids?: string[] }): Promise<VCardAccess | null> {
    try {
      const res = await api.patch(`/card-access/${cardId}`, dto)
      return unwrap(res)
    } catch {
      return null
    }
  },

  async claimTemplate(businessId: string, templateId: string, customSlug?: string, type?: 'BUSINESS_VCARD' | 'BUSINESS_CARD'): Promise<VCard | null> {
    const { card } = await this.claimTemplateWithError(businessId, templateId, customSlug, type)
    return card
  },

  /* Same as claimTemplate but keeps the API message so the UI can explain
     exactly why a claim was rejected (quota, membership, missing business…). */
  async claimTemplateWithError(
    businessId: string,
    templateId: string,
    customSlug?: string,
    type?: 'BUSINESS_VCARD' | 'BUSINESS_CARD',
  ): Promise<{ card: VCard | null; error: string | null }> {
    try {
      const res = await api.post('/cards/claim', { business_id: businessId, template_id: templateId, custom_slug: customSlug, type })
      return { card: unwrap<VCard>(res), error: null }
    } catch (caught) {
      const error = caught as { response?: { data?: { message?: string | string[] } }; message?: string }
      const raw = error.response?.data?.message
      const message = Array.isArray(raw) ? raw.join(' ') : raw
      return { card: null, error: message || error.message || 'Failed to claim template' }
    }
  },

  async listTemplates(): Promise<Template[]> {
    try {
      const res = await api.get('/templates')
      return unwrap(res)
    } catch {
      return []
    }
  },

  // ── Rewards ──

  async getRewardBalance(): Promise<RewardBalance | null> {
    try {
      const res = await api.get('/rewards/balance')
      return unwrap(res)
    } catch {
      return null
    }
  },

  async createRewardBalance(): Promise<RewardBalance | null> {
    try {
      const res = await api.post('/rewards/balance')
      return unwrap(res)
    } catch {
      return null
    }
  },

  async getRewardTransactions(): Promise<RewardTransaction[]> {
    try {
      const res = await api.get('/rewards/transactions')
      return unwrap(res)
    } catch {
      return []
    }
  },

  async createRewardTransaction(dto: { type: 'EARN' | 'REDEEM' | 'EXPIRE' | 'ADJUST'; amount: number; description?: string }): Promise<RewardTransaction | null> {
    try {
      const res = await api.post('/rewards/transactions', dto)
      return unwrap(res)
    } catch {
      return null
    }
  },

  // ── Campaigns ──

  async getCampaignTemplates(): Promise<CampaignTemplate[]> {
    try {
      const res = await api.get('/campaigns/templates')
      return unwrap(res)
    } catch {
      return []
    }
  },

  async getCampaigns(): Promise<Campaign[]> {
    try {
      const res = await api.get('/campaigns')
      return unwrap(res)
    } catch {
      return []
    }
  },

  async createCampaign(dto: { business_id: string; name: string; type?: string; description?: string; budget?: number; starts_at?: string; ends_at?: string }): Promise<Campaign | null> {
    try {
      const res = await api.post('/campaigns', dto)
      return unwrap(res)
    } catch {
      return null
    }
  },

  async updateCampaign(id: string, dto: { name?: string; type?: string; status?: string; description?: string; budget?: number }): Promise<Campaign | null> {
    try {
      const res = await api.patch(`/campaigns/${id}`, dto)
      return unwrap(res)
    } catch {
      return null
    }
  },

  async deleteCampaign(id: string): Promise<boolean> {
    try {
      await api.delete(`/campaigns/${id}`)
      return true
    } catch {
      return false
    }
  },

  // ── Offers ──

  async listOffers(campaignId: string): Promise<Offer[]> {
    try {
      const res = await api.get(`/campaigns/${campaignId}/offers`)
      return unwrap(res)
    } catch {
      return []
    }
  },

  async createOffer(campaignId: string, dto: { title: string; description?: string; discount_type: string; discount_value: number }): Promise<Offer | null> {
    try {
      const res = await api.post(`/campaigns/${campaignId}/offers`, dto)
      return unwrap(res)
    } catch {
      return null
    }
  },

  // ── Coupons ──

  async listCoupons(offerId: string): Promise<Coupon[]> {
    try {
      const res = await api.get(`/campaigns/offers/${offerId}/coupons`)
      return unwrap(res)
    } catch {
      return []
    }
  },

  async createCoupon(offerId: string, dto: { code: string; discount_type: string; discount_value: number; max_uses?: number; expires_at?: string }): Promise<Coupon | null> {
    try {
      const res = await api.post(`/campaigns/offers/${offerId}/coupons`, dto)
      return unwrap(res)
    } catch {
      return null
    }
  },

  async updateCoupon(couponId: string, dto: { code?: string; discount_type?: string; discount_value?: number; max_uses?: number; expires_at?: string; status?: string }): Promise<Coupon | null> {
    try {
      const res = await api.patch(`/campaigns/coupons/${couponId}`, dto)
      return unwrap(res)
    } catch {
      return null
    }
  },

  // ── Gift Cards ──

  async getGiftCards(): Promise<GiftCard[]> {
    try {
      const res = await api.get('/gift-cards')
      return unwrap(res)
    } catch {
      return []
    }
  },

  async createGiftCard(dto: { business_id: string; title: string; value: number; price: number }): Promise<GiftCard | null> {
    try {
      const res = await api.post('/gift-cards', dto)
      return unwrap(res)
    } catch {
      return null
    }
  },

  async updateGiftCard(id: string, dto: { title?: string; value?: number; price?: number; status?: string }): Promise<GiftCard | null> {
    try {
      const res = await api.patch(`/gift-cards/${id}`, dto)
      return unwrap(res)
    } catch {
      return null
    }
  },

  async deleteGiftCard(id: string): Promise<boolean> {
    try {
      await api.delete(`/gift-cards/${id}`)
      return true
    } catch {
      return false
    }
  },

  // ── Cashback Programs ──

  async getCashbackPrograms(): Promise<CashbackProgram[]> {
    try {
      const res = await api.get('/cashback-programs')
      return unwrap(res)
    } catch {
      return []
    }
  },

  async createCashbackProgram(dto: { business_id: string; title: string; rate: number }): Promise<CashbackProgram | null> {
    try {
      const res = await api.post('/cashback-programs', dto)
      return unwrap(res)
    } catch {
      return null
    }
  },

  async updateCashbackProgram(id: string, dto: { title?: string; rate?: number; status?: string }): Promise<CashbackProgram | null> {
    try {
      const res = await api.patch(`/cashback-programs/${id}`, dto)
      return unwrap(res)
    } catch {
      return null
    }
  },

  async deleteCashbackProgram(id: string): Promise<boolean> {
    try {
      await api.delete(`/cashback-programs/${id}`)
      return true
    } catch {
      return false
    }
  },

  // ── Seasons / benefits ──

  async getSeasons(): Promise<Season[]> {
    try { const res = await api.get('/seasons'); return unwrap(res) } catch { return [] }
  },

  async getBenefits(): Promise<MembershipBenefit[]> {
    try { const res = await api.get('/benefits'); return unwrap(res) } catch { return [] }
  },

  async getTierBenefits(tierId: string): Promise<MembershipBenefit[]> {
    try { const res = await api.get(`/membership-tiers/${tierId}/benefits`); return unwrap(res) } catch { return [] }
  },

  // ── Family / Friends & Family ──

  async getFamilyMembers(businessId: string): Promise<BusinessFamilyMember[]> {
    try { const res = await api.get(`/businesses/${businessId}/family-members`); return unwrap(res) } catch { return [] }
  },

  async createFamilyMember(businessId: string, dto: { name: string; email?: string; phone?: string; relationship?: string; avatar?: string }): Promise<BusinessFamilyMember | null> {
    try { const res = await api.post(`/businesses/${businessId}/family-members`, dto); return unwrap(res) } catch { return null }
  },

  async updateFamilyMemberStatus(memberId: string, status: BusinessFamilyStatus): Promise<BusinessFamilyMember | null> {
    try { const res = await api.patch(`/family-members/${memberId}`, { status }); return unwrap(res) } catch { return null }
  },

  async removeFamilyMember(memberId: string): Promise<boolean> {
    try { await api.delete(`/family-members/${memberId}`); return true } catch { return false }
  },

  // ── Services / appointments ──

  async getServices(businessId: string): Promise<BusinessService[]> {
    try { const res = await api.get(`/businesses/${businessId}/services`); return unwrap(res) } catch { return [] }
  },

  async createService(businessId: string, dto: { name: string; description?: string; price?: number; currency?: string; duration?: number }): Promise<BusinessService | null> {
    try { const res = await api.post(`/businesses/${businessId}/services`, dto); return unwrap(res) } catch { return null }
  },

  async updateService(id: string, dto: { name?: string; description?: string; price?: number; currency?: string; duration?: number }): Promise<BusinessService | null> {
    try { const res = await api.patch(`/services/${id}`, dto); return unwrap(res) } catch { return null }
  },

  async removeService(id: string): Promise<boolean> {
    try { await api.delete(`/services/${id}`); return true } catch { return false }
  },

  async getBookingRules(businessId: string): Promise<BookingRule | null> {
    try { const res = await api.get(`/businesses/${businessId}/booking-rules`); return unwrap(res) } catch { return null }
  },

  async saveBookingRules(businessId: string, rule: BookingRule, dto: Partial<BookingRule>): Promise<BookingRule | null> {
    try {
      const res = rule.id
        ? await api.patch(`/booking-rules/${rule.id}`, dto)
        : await api.post(`/businesses/${businessId}/booking-rules`, dto)
      return unwrap(res)
    } catch { return null }
  },

  async getAvailability(businessId: string): Promise<AvailabilitySlot[]> {
    try { const res = await api.get(`/businesses/${businessId}/availability`); return unwrap(res) } catch { return [] }
  },

  async saveAvailability(businessId: string, slots: Array<{ day_of_week: number; start_time: string; end_time: string; is_closed: boolean }>): Promise<AvailabilitySlot[]> {
    try { const res = await api.patch(`/businesses/${businessId}/availability`, slots); return unwrap(res) } catch { return [] }
  },

  async getAppointments(businessId: string): Promise<AppointmentItem[]> {
    try { const res = await api.get(`/businesses/${businessId}/appointments`); return unwrap(res) } catch { return [] }
  },

  async rescheduleAppointment(id: string, dto: { date: string; start_time: string }): Promise<AppointmentItem | null> {
    try { const res = await api.patch(`/appointments/${id}/reschedule`, dto); return unwrap(res) } catch { return null }
  },

  async createAppointment(businessId: string, dto: { customer_name: string; customer_email: string; customer_phone?: string; date: string; start_time: string; notes?: string; service_id?: string; is_paid?: boolean }): Promise<AppointmentItem | null> {
    try { const res = await api.post(`/businesses/${businessId}/appointments`, dto); return unwrap(res) } catch { return null }
  },

  async updateAppointmentStatus(id: string, dto: { status: AppointmentItem['status']; is_paid?: boolean }): Promise<AppointmentItem | null> {
    try { const res = await api.patch(`/appointments/${id}/status`, dto); return unwrap(res) } catch { return null }
  },

  // ── Reports / analytics / QR ──

  async getReports(range: '7d' | '30d' | '90d' = '7d'): Promise<BusinessReport | null> {
    try { const res = await api.get('/dashboard/reports', { params: { range } }); return unwrap<BusinessReport>(res) } catch { return null }
  },

  async getAnalyticsTimeseries(days = 30): Promise<{ date: string; eventType: string; count: number }[]> {
    try { const res = await api.get('/analytics/timeseries', { params: { days } }); return unwrap(res) } catch { return [] }
  },

  async getQrStats(days = 7): Promise<QrStats | null> {
    try { const res = await api.get('/dashboard/qr-stats', { params: { days } }); return unwrap<QrStats>(res) } catch { return null }
  },

  async getQrCodes(): Promise<QrCodeItem[]> {
    try { const res = await api.get('/qr-codes'); return unwrap<QrCodeItem[]>(res) } catch { return [] }
  },

  async getCardQrCodes(cardId: string): Promise<DynamicQrCodeItem[]> {
    try { const res = await api.get(`/qr-codes/cards/${cardId}`); return unwrap<DynamicQrCodeItem[]>(res) } catch { return [] }
  },

  async createQrCode(dto: CreateQrCodePayload): Promise<QrCodeItem | null> {
    try { const res = await api.post('/qr-codes', dto); return unwrap<QrCodeItem>(res) } catch { return null }
  },

  async updateQrCode(id: string, dto: UpdateQrCodePayload): Promise<DynamicQrCodeItem | null> {
    try { const res = await api.patch(`/qr-codes/${id}`, dto); return unwrap<DynamicQrCodeItem>(res) } catch { return null }
  },

  async deleteQrCode(id: string): Promise<boolean> {
    try { await api.delete(`/qr-codes/${id}`); return true } catch { return false }
  },

  async resolveQrCode(id: string): Promise<Record<string, unknown> | null> {
    try { const res = await api.get(`/qr-codes/${id}/resolve`); return unwrap<Record<string, unknown>>(res) } catch { return null }
  },

  // ── Shareable Content & Shares ──

  async listShareableContent(params?: { business_id?: string; content_type?: ShareableContentType; include_inactive?: boolean }): Promise<ShareableContentItem[]> {
    try {
      const res = await api.get('/shares/content', { params })
      return unwrap<ShareableContentItem[]>(res)
    } catch {
      return []
    }
  },

  async createShareableContent(dto: CreateShareableContentPayload): Promise<ShareableContentItem | null> {
    try {
      const res = await api.post('/shares/content', dto)
      return unwrap<ShareableContentItem>(res)
    } catch {
      return null
    }
  },

  async updateShareableContent(id: string, dto: Partial<CreateShareableContentPayload>): Promise<ShareableContentItem | null> {
    try {
      const res = await api.patch(`/shares/content/${id}`, dto)
      return unwrap<ShareableContentItem>(res)
    } catch {
      return null
    }
  },

  async deleteShareableContent(id: string): Promise<boolean> {
    try {
      await api.delete(`/shares/content/${id}`)
      return true
    } catch {
      return false
    }
  },

  async recordShare(dto: { card_id?: string; shareable_content_id?: string; platform: string; metadata?: Record<string, unknown> }): Promise<unknown> {
    const res = await api.post('/shares', dto)
    return unwrap(res)
  },

  async listMyShares(): Promise<unknown[]> {
    try {
      const res = await api.get('/shares')
      return unwrap<unknown[]>(res)
    } catch {
      return []
    }
  },

  async getCardShareStats(cardId: string): Promise<Record<string, unknown> | null> {
    try {
      const res = await api.get(`/shares/cards/${cardId}/stats`)
      return unwrap<Record<string, unknown>>(res)
    } catch {
      return null
    }
  },

  // ── eCards & Vouchers ──

  async listECards(params?: { status?: string; business_id?: string }): Promise<ECardItem[]> {
    try {
      const res = await api.get('/ecards', { params })
      return unwrap<ECardItem[]>(res)
    } catch {
      return []
    }
  },

  async createECard(dto: CreateECardPayload): Promise<ECardItem | null> {
    const res = await api.post('/ecards', dto)
    return unwrap<ECardItem>(res)
  },

  async getECard(id: string): Promise<ECardItem | null> {
    try {
      const res = await api.get(`/ecards/${id}`)
      return unwrap<ECardItem>(res)
    } catch {
      return null
    }
  },

  async cancelECard(id: string): Promise<ECardItem | null> {
    const res = await api.post(`/ecards/${id}/cancel`)
    return unwrap<ECardItem>(res)
  },

  async getECardTransactions(id: string): Promise<unknown[]> {
    try {
      const res = await api.get(`/ecards/${id}/transactions`)
      return unwrap<unknown[]>(res)
    } catch {
      return []
    }
  },

  async getECardClaimLink(id: string): Promise<{ claim_url: string | null; recipient_email: string | null; status: string } | null> {
    try {
      const res = await api.get(`/ecards/${id}/claim-link`)
      return unwrap(res)
    } catch {
      return null
    }
  },

  async resendECardClaim(id: string): Promise<{ claim_url: string | null; recipient_email: string } | null> {
    try {
      const res = await api.post(`/ecards/${id}/resend-claim`)
      return unwrap(res)
    } catch {
      return null
    }
  },

  async verifyECard(payload: VerifyECardPayload): Promise<ECardVerification> {
    const res = await api.post('/ecards/redeem/verify', payload)
    return unwrap<ECardVerification>(res)
  },

  async redeemECardByCode(payload: RedeemECardPayload): Promise<unknown> {
    const res = await api.post('/ecards/redeem/confirm', payload, {
      headers: payload.idempotency_key ? { 'idempotency-key': payload.idempotency_key } : undefined,
    })
    return unwrap(res)
  },

  async getECardRedemptions(businessId: string): Promise<ECardRedemptionItem[]> {
    try {
      const res = await api.get('/ecards/redemptions', { params: { business_id: businessId } })
      return unwrap<ECardRedemptionItem[]>(res)
    } catch {
      return []
    }
  },

  async issueGiftCardECard(giftCardId: string, dto: IssueGiftCardECardPayload): Promise<ECardItem | null> {
    const res = await api.post(`/gift-cards/${giftCardId}/issue`, dto)
    return unwrap<ECardItem>(res)
  },

  async listVouchers(params?: { status?: string; business_id?: string }): Promise<ECardItem[]> {
    try {
      const res = await api.get('/vouchers', { params })
      return unwrap<ECardItem[]>(res)
    } catch {
      return []
    }
  },

  async createVoucher(dto: CreateECardPayload): Promise<ECardItem | null> {
    const res = await api.post('/vouchers', dto)
    return unwrap<ECardItem>(res)
  },

  async redeemVoucher(
    id: string,
    dto?: { amount?: number; order_amount?: number; business_id?: string; product_id?: string; location_id?: string; idempotency_key?: string },
    idempotencyKey?: string,
  ): Promise<unknown> {
    const headers = idempotencyKey ? { 'idempotency-key': idempotencyKey } : undefined
    const res = await api.post(`/vouchers/${id}/redeem`, dto ?? {}, { headers })
    return unwrap(res)
  },

  // ── Products & Events ──

  async getProducts(businessId: string): Promise<unknown[]> {
    try {
      const res = await api.get(`/businesses/${businessId}/products`)
      return unwrap<unknown[]>(res)
    } catch {
      return []
    }
  },

  async getEvents(businessId: string): Promise<unknown[]> {
    try {
      const res = await api.get(`/events/businesses/${businessId}`)
      const payload = unwrap<unknown[] | { data?: unknown[] }>(res)
      if (Array.isArray(payload)) return payload
      if (payload && Array.isArray(payload.data)) return payload.data
      return []
    } catch {
      return []
    }
  },

  // ── Support / business / profile ──

  async sendSupportMessage(dto: { name: string; email: string; subject: string; message: string }): Promise<boolean> {
    try { await api.post('/contact', dto); return true } catch { return false }
  },

  async updateProfile(dto: { first_name?: string; last_name?: string; phone?: string }): Promise<{ id: string } | null> {
    try { const res = await api.patch('/users/me', dto); return unwrap(res) } catch { return null }
  },

  async createBusiness(dto: { name: string; description?: string; email?: string; phone?: string; website?: string; category_id?: string }): Promise<Business | null> {
    try { const res = await api.post('/businesses', dto); return unwrap(res) } catch { return null }
  },

  async updateBusiness(id: string, dto: { name?: string; description?: string; email?: string; phone?: string; website?: string; category_id?: string; status?: string }): Promise<Business | null> {
    try { const res = await api.patch(`/businesses/${id}`, dto); return unwrap(res) } catch { return null }
  },

  async upsertLocation(businessId: string, locationId: string | null, dto: { address?: string; city?: string; state?: string; country?: string; postcode?: string; latitude?: number; longitude?: number }): Promise<BusinessLocation | null> {
    try {
      const res = locationId ? await api.patch(`/locations/${locationId}`, dto) : await api.post(`/businesses/${businessId}/locations`, dto)
      return unwrap(res)
    } catch { return null }
  },

  async upsertHour(businessId: string, hourId: string | null, dto: { day_of_week: number; opens_at?: string; closes_at?: string; is_closed?: boolean }): Promise<BusinessHour | null> {
    try {
      const res = hourId ? await api.patch(`/business-hours/${hourId}`, dto) : await api.post(`/businesses/${businessId}/hours`, dto)
      return unwrap(res)
    } catch { return null }
  },

}
