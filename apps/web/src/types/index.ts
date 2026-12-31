import type { McomAccessDecision } from '../services/mcom'

export interface Feature {
  id: string
  name: string
  description: string
  profile_image: string
}

export interface FrontTestimonial {
  id: string
  name: string
  description: string
  testimonial_url: string
}

export interface AboutUs {
  id: string
  title: string
  description: string
  about_url: string
}

export interface Plan {
  id: string
  name: string
  currency_id: number
  price: number
  frequency: number
  is_default: number
  trial_days: number
  no_of_vcards: number
  status: number
  currency?: Currency
  plan_feature?: PlanFeature
}

export interface Currency {
  id: string
  currency_name: string
  currency_icon: string
  currency_code: string
}

export interface PlanFeature {
  id: string
  plan_id: number
  products_services: number
  testimonials: number
  hide_branding: number
  enquiry_form: number
  social_links: number
  password: number
  custom_css: number
  custom_js: number
  custom_fonts: number
  products: number
  appointments: number
  gallery: number
  analytics: number
  seo: number
  blog: number
  affiliation: number
  custom_qrcode: number
}

export interface Template {
  id: string
  name: string
  path: string
  template_url: string
  category?: string
  status?: string
  usage?: number
  created?: string
  is_business?: boolean
  is_consumer?: boolean
  font_family?: string
  primary_color?: string
  secondary_color?: string
  sections?: Record<string, boolean>
}

export interface AdminTemplate {
  id: string
  name: string
  path: string
  template_url: string
  category: string
  status: 'published' | 'draft' | 'archived'
  usage: number
  created: string
  font_family: string
  primary_color: string
  secondary_color: string
  button_style: string
  logo_position: string
  bg_style: string
  sections: Record<string, boolean>
  is_business: boolean
  is_consumer: boolean
}

export interface ContactFormData {
  name: string
  email: string
  subject: string
  message: string
}

export interface Meta {
  site_title: string
  home_title: string
  meta_keyword: string
  meta_description: string
  google_analytics: string
}

export interface Setting {
  key: string
  value: string
  logo_url: string
  favicon_url: string
}

export interface User {
  id: string
  email: string
  first_name: string | null
  last_name: string | null
  phone: string | null
  status: string
  is_verified: boolean
  email_verified_at?: string | null
  language?: string
  theme_mode?: 'light' | 'dark'
  created_at?: string
  updated_at?: string
  /** Computed display name — derived from first_name + last_name */
  name?: string
  /** @deprecated Use phone instead */
  contact?: string
  /** @deprecated No longer returned by API */
  profile_image?: string
  /** @deprecated No longer returned by API */
  referral_code?: string
  /** @deprecated Use status === 'active' */
  is_active?: boolean
  /** Dynamic platform access permissions synchronized from MCOM Solutions */
  permissions?: { can_access_vcard?: boolean } | null
  /** MCOM Solutions user ID when linked to Central Hub */
  mcom_user_id?: string | null
  /** MCOM membership level (Central) or null for local accounts */
  membership_level?: string | null
  /** MCOM membership status (Central) or null for local accounts */
  membership_status?: string | null
  /** Why Central denied platform access (e.g. TRIAL_EXPIRED) */
  access_reason?: string | null
  /** Central Hub Solution page where the user can buy a membership */
  upgrade_url?: string | null
  /** Normalized Central entitlement decision (source, plan, expiry, trial tasks). */
  access?: McomAccessDecision | null
  /** Canonical Central Hub Solution role (BUSINESS | CUSTOMER | AGENT | ...) */
  role?: string | null
  /** Local dashboard roles returned by the admin API (e.g. CUSTOMER, ADMIN) */
  roles?: string[]
  /** Admin override for the consumer's family-card allowance (null = membership default) */
  family_card_limit?: number | null
  /** Admin override for the consumer's friend-card allowance (null = membership default) */
  friend_card_limit?: number | null
  /** Admin consumer profile: status of the consumer's VCard (Active / Issued / Not Assigned) */
  vcard_status?: string | null
  /** Admin consumer profile: id of the consumer's VCard */
  vcard_id?: string | null
  /** Admin consumer profile: display name of the consumer's VCard */
  vcard_name?: string | null
  /** Admin consumer profile: slug of the consumer's VCard */
  vcard_slug?: string | null
  /** Admin consumer profile: status of the consumer's store card */
  card_status?: string | null
  /** Admin consumer profile: id of the consumer's store card */
  card_id?: string | null
  /** Admin consumer profile: display name of the consumer's store card */
  card_name?: string | null
  /** Admin consumer profile: slug of the consumer's store card */
  card_slug?: string | null
  /** Admin consumer profile: template name of the consumer's store card */
  card_template?: string | null
  /** Admin consumer profile: when the consumer's VCard was issued */
  vcard_issued_at?: string | null
  /** Admin consumer profile: when the consumer's store card was issued */
  card_issued_at?: string | null
  /** Central profile discriminator — tells which role profile is populated */
  profile_type?: string | null
  is_affiliate?: boolean
  job_title?: string | null
  address?: string | null
  postcode?: string | null
  country?: string | null
  company_name?: string | null
  company_type?: string | null
  company_industry?: string | null
  company_website?: string | null
  company_logo?: string | null
}

export interface AuthResponse {
  token: string
  refresh_token: string
  user: User
  message?: string
}

export interface ForgotPasswordData {
  email: string
}

export interface ResetPasswordData {
  email: string
  token: string
  password: string
  password_confirmation: string
}

export interface ProfileData {
  first_name?: string
  last_name?: string
  phone?: string
  email?: string
}

export interface ChangePasswordData {
  current_password: string
  password: string
  password_confirmation: string
}

export interface AdminStats {
  total_users: number
  total_vcards: number
  total_plans: number
  total_enquiries: number
  total_subscribers: number
  total_testimonials: number
  recent_users: User[]
  recent_vcards: VCard[]
  monthly_users: { month: string; count: number }[]
  monthly_vcards: { month: string; count: number }[]
}

export interface UserDashboardStats {
  total_vcards: number
  total_views: number
  total_contacts: number
  total_appointments: number
  recent_vcards: VCard[]
  monthly_views: { month: string; count: number }[]
  vcard_breakdown: { name: string; views: number }[]
}

export interface VCard {
  id: string
  user_id: number
  name: string
  url_slug: string
  occupation?: string
  description?: string
  email?: string
  phone?: string
  location?: string
  website?: string
  template_id?: string
  cover_image?: string
  profile_image?: string
  branding?: number
  password?: string
  status: number
  created_at: string
  updated_at: string
  user?: User
  template?: Template
}

export interface VCardSection {
  id: string
  vcard_id: number
}

export interface SocialLink extends VCardSection {
  whatsapp_url?: string
  whatsapp_number?: string
  instagram_url?: string
  facebook_url?: string
  twitter_url?: string
  linkedin_url?: string
  youtube_url?: string
  tiktok_url?: string
  telegram?: string
  snapchat?: string
  website_url?: string
}

export interface Service extends VCardSection {
  name: string
  description?: string
  price?: number
  image?: string
}

export interface Gallery extends VCardSection {
  image: string
  title?: string
  description?: string
}

export interface VCardTestimonial extends VCardSection {
  name: string
  description: string
  image?: string
}

export interface BlogPost extends VCardSection {
  title: string
  description: string
  image?: string
  status: number
  created_at: string
}

export interface AppointmentSlot {
  id: string
  vcard_id: number
  day_of_week: number
  start_time: string
  end_time: string
}

export interface Appointment {
  id: string
  vcard_id: number
  name: string
  email: string
  phone?: string
  date: string
  time: string
  status: 'pending' | 'confirmed' | 'cancelled'
  created_at: string
}

export interface AdminBooking {
  id: string
  customer_name: string
  customer_email: string
  customer_phone?: string
  business_id: number
  business_name: string
  vcard_id: number
  type: 'Appointment' | 'Consultation' | 'Class' | 'Reservation' | 'Event'
  date: string
  time: string
  duration_minutes: number
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed'
  amount: number
  notes?: string
  created_at: string
}

export interface VCardSEO {
  id: string
  vcard_id: number
  meta_keyword?: string
  meta_description?: string
  site_title?: string
  home_title?: string
  google_analytics?: string
}

export interface VCardCustomization {
  id: string
  vcard_id: number
  custom_css?: string
  custom_js?: string
  custom_fonts?: string
  font_family?: string
}

export interface Subscription {
  id: string
  user_id: number
  plan_id: number
  plan_name?: string
  starts_at: string
  ends_at: string
  status: 'active' | 'expired' | 'cancelled'
  plan?: Plan
}

export interface Membership {
  id: string
  user_id: number
  membership_tier_id: number
  tier: {
    id: string
    name: string
    discount_type: string
    discount_value: number
  }
  status: string
  started_at: string
  expires_at: string | null
  created_at: string
}

export interface AnalyticsData {
  total_views: number
  total_contacts: number
  views_today: number
  views_this_week: number
  views_this_month: number
  daily_views: { date: string; count: number }[]
  device_breakdown: { device: string; count: number }[]
  location_breakdown: { country: string; count: number }[]
}

export interface Enquiry {
  id: string
  vcard_id?: number
  name: string
  email: string
  subject?: string
  message: string
  created_at: string
  read_at?: string | null
}

export interface Subscriber {
  id: string
  email: string
  created_at: string
}

export interface Role {
  id: string
  name: string
  display_name?: string
  description?: string
  permissions_count?: number
  users_count?: number
}

export interface Permission {
  id: string
  name: string
  display_name?: string
  description?: string
}

export interface DashboardMeta {
  site_title: string
  home_title: string
  meta_keyword: string
  meta_description: string
  google_analytics: string
}

export interface EmailSetting {
  mail_driver: string
  mail_host: string
  mail_port: string
  mail_username: string
  mail_password: string
  mail_encryption: string
  mail_from_address: string
  mail_from_name: string
}

export interface PaymentSetting {
  stripe_key: string
  stripe_secret: string
  stripe_enabled: boolean
  paypal_client_id: string
  paypal_secret: string
  paypal_enabled: boolean
  currency: string
}

export type SupportedLanguage = 'ar' | 'de' | 'en' | 'es' | 'fr' | 'pt' | 'ru' | 'tr' | 'zh'

export const SUPPORTED_LANGUAGES: { code: SupportedLanguage; name: string; native: string }[] = [
  { code: 'en', name: 'English', native: 'English' },
  { code: 'ar', name: 'Arabic', native: 'العربية' },
  { code: 'de', name: 'German', native: 'Deutsch' },
  { code: 'es', name: 'Spanish', native: 'Español' },
  { code: 'fr', name: 'French', native: 'Français' },
  { code: 'pt', name: 'Portuguese', native: 'Português' },
  { code: 'ru', name: 'Russian', native: 'Русский' },
  { code: 'tr', name: 'Turkish', native: 'Türkçe' },
  { code: 'zh', name: 'Chinese', native: '中文' },
]

export interface AdminUser {
  id: string
  first_name: string
  last_name: string
  email: string
  phone?: string
  role?: string
  status: number
  created_at: string
  updated_at: string
}

export interface SubscribedUserPlan {
  id: string
  user_id: number
  plan_id: number
  plan_name?: string
  user_name?: string
  user_email?: string
  start_date: string
  end_date: string
  status: string
  transaction_id?: string
  payment_type?: string
  created_at: string
}

export interface CashPayment {
  id: string
  user_id: number
  plan_id: number
  user_name?: string
  plan_name?: string
  amount: number
  currency?: string
  transaction_id: string
  attachment?: string
  status: 'pending' | 'approved' | 'rejected'
  notes?: string
  created_at: string
  updated_at: string
}

export interface AffiliateUser {
  id: string
  user_id: number
  referral_code: string
  commission_rate: number
  total_earned: number
  total_withdrawn: number
  balance: number
  referred_count: number
  user_name?: string
  user_email?: string
  status: number
  created_at: string
}

export interface AffiliateTransaction {
  id: string
  affiliate_user_id: number
  referred_user_id: number
  referred_user_name?: string
  amount: number
  description?: string
  status: 'pending' | 'approved' | 'rejected'
  created_at: string
}

export interface WithdrawTransaction {
  id: string
  affiliate_user_id: number
  user_name?: string
  amount: number
  payment_method: string
  payment_details: string
  status: 'pending' | 'approved' | 'rejected'
  notes?: string
  created_at: string
  updated_at: string
}

export interface Country {
  id: string
  name: string
  code: string
  phone_code: string
  currency_code?: string
  status: number
  created_at: string
}

export interface Language {
  id: string
  name: string
  code: string
  native_name?: string
  is_default: number
  status: number
  created_at: string
}

export interface TranslationEntry {
  id: string
  language_id: number
  group: string
  key: string
  value: string
}

export interface CouponCode {
  id: string
  code: string
  discount_type: 'percentage' | 'fixed'
  discount_value: number
  max_uses: number
  used_count: number
  plan_id?: number
  plan_name?: string
  min_amount?: number
  expires_at?: string
  status: number
  created_at: string
}

export interface FrontCMS {
  hero_title?: string
  hero_subtitle?: string
  hero_image?: string
  about_title?: string
  about_description?: string
  about_image?: string
  features_title?: string
  features_subtitle?: string
  testimonials_title?: string
  testimonials_subtitle?: string
  contact_email?: string
  contact_phone?: string
  contact_address?: string
  faq_title?: string
  faq_items?: FaqItem[]
}

export interface FaqItem {
  id: string
  question: string
  answer: string
  order: number
}

export interface EmailTemplate {
  id: string
  name: string
  subject: string
  body: string
  variables: string
  created_at: string
}

export interface ActivityLog {
  id: string
  admin_id: number
  admin_name?: string
  action: string
  module: string
  description: string
  ip_address?: string
  created_at: string
}

export interface NewsletterCampaign {
  id: string
  subject: string
  content: string
  sent_count: number
  status: 'draft' | 'sent'
  created_at: string
}

export interface AdminReport {
  type: string
  label: string
  data: Record<string, number | string>
}

// ── API response envelope & mapping helpers ──────────────────────────────────

/** Raw shape returned by the NestJS API for user endpoints */
export interface ApiUserResponse {
  id: string
  email: string
  first_name: string | null
  last_name: string | null
  phone: string | null
  status: string
  is_verified: boolean
  email_verified_at?: string | null
  language?: string
  theme_mode?: string
  created_at?: string
  updated_at?: string
  permissions?: { can_access_vcard?: boolean } | null
  membership_level?: string | null
  membership_status?: string | null
  access_reason?: string | null
  upgrade_url?: string | null
  access?: McomAccessDecision | null
  role?: string | null
  profile_type?: string | null
  is_affiliate?: boolean
  job_title?: string | null
  address?: string | null
  postcode?: string | null
  country?: string | null
  company_name?: string | null
  company_type?: string | null
  company_industry?: string | null
  company_website?: string | null
  company_logo?: string | null
}

/** Standard API envelope wrapping data in { success, data, message } */
export interface ApiResponseEnvelope<T> {
  success: boolean
  data: T
  message?: string
}

/**
 * Map a raw API user object to the frontend User type.
 * Adds computed `name`, `contact`, and `is_active` for backward compat.
 */
export function mapApiUser(api: ApiUserResponse): User {
  const firstName = api.first_name ?? ''
  const lastName = api.last_name ?? ''
  const fullName = [firstName, lastName].filter(Boolean).join(' ') || api.email

  return {
    ...api,
    name: fullName,
    contact: api.phone ?? undefined,
    is_active: api.status === 'active',
    theme_mode: (api.theme_mode === 'light' || api.theme_mode === 'dark') ? api.theme_mode : undefined,
  }
}

// ── Card Type Constants (matches backend CardType enum) ──────────────────────

export const CardType = {
  BUSINESS_VCARD: 'BUSINESS_VCARD',
  BUSINESS_CARD: 'BUSINESS_CARD',
  CONSUMER_VCARD: 'CONSUMER_VCARD',
  CONSUMER_STORE_CARD: 'CONSUMER_STORE_CARD',
  EVENT: 'EVENT',
} as const

export type CardType = typeof CardType[keyof typeof CardType]

export const CardProduct = {
  VCARD: 'VCARD',
  CARD: 'CARD',
} as const

export type CardProduct = typeof CardProduct[keyof typeof CardProduct]

export const CardAudience = {
  BUSINESS: 'BUSINESS',
  CONSUMER: 'CONSUMER',
} as const

export type CardAudience = typeof CardAudience[keyof typeof CardAudience]

// ── Blueprint Domain Types (M2 / M3 / M4) ────────────────────────────────────

export type SubcardRelationshipType = 'FAMILY' | 'FRIEND'
export type SubcardUnlockStatus = 'none' | 'requested' | 'approved' | 'rejected'

export interface SubcardAdminItem {
  id: string
  card_id: string
  child_id: string
  relationship: string
  relationship_type: SubcardRelationshipType
  is_locked: boolean
  locked_at: string | null
  locked_by_user_id: string | null
  unlock_status: SubcardUnlockStatus
  unlock_reason: string | null
  unlock_requested_at: string | null
  unlock_resolved_by_admin_id: string | null
  unlock_resolved_at: string | null
  can_view: boolean
  can_use_wallet: boolean
  can_manage: boolean
  wallet_allocation: number | null
  card: { id: string; name: string | null; slug: string; owner_id: string } | null
  child: { id: string; email: string; first_name: string | null; last_name: string | null } | null
  created_at: string
  updated_at: string
}

export type ProgressionMetric =
  | 'points'
  | 'stamps'
  | 'scans'
  | 'shares'
  | 'exchanges'
  | 'redeems'
  | 'referrals'
  | 'connected_businesses'

export interface MembershipTierConfig {
  id: string
  name: string
  slug: string
  group_key?: string | null
  variant?: 'standard' | 'pro' | 'pro_plus' | string
  description: string | null
  discount_type: string
  discount_value: number
  sort_order: number
  display_order: number
  is_active: boolean
  family_card_limit: number
  friend_card_limit: number
  e_card_allowed: boolean
  max_e_cards: number
  e_card_max_value: number | null
  permissions_json: Record<string, unknown>
  status: string
  benefits?: { id: string; name: string | null; description: string | null; benefit_type: string | null }[]
  created_at?: string
  updated_at?: string
}

export interface ProgressionRuleConfig {
  id: string
  source_tier_id: string | null
  source_tier?: { id: string; name: string } | null
  target_tier_id: string
  target_tier?: { id: string; name: string } | null
  metric: ProgressionMetric
  threshold: number
  auto_upgrade: boolean
  is_active: boolean
  created_at?: string
  updated_at?: string
}

export interface ECardItem {
  id: string
  vendor_id?: string | null
  business_id: string | null
  issuer_user_id?: string | null
  assigned_to_user_id?: string | null
  assigned_child_card_id?: string | null
  code: string
  title: string
  description: string | null
  value: number
  remaining_balance: number
  minimum_spend: number
  valid_from: string | null
  expires_at: string | null
  allowed_business_ids: string[]
  allowed_product_ids: string[]
  allowed_location_ids: string[]
  allow_family_subcard: boolean
  allow_friend_subcard: boolean
  currency: string
  status: string
  assigned_at?: string | null
  recipient_email?: string | null
  claim_url?: string | null
  claimed_at?: string | null
  redeemed_at?: string | null
  created_at?: string
  updated_at?: string
}

export interface DynamicQrCodeItem {
  id: string
  card_id: string
  business_id: string | null
  title: string | null
  destination_type: 'VCARD' | 'BUSINESS_PROFILE' | 'OFFER' | 'CAMPAIGN' | string
  destination: string
  is_active: boolean
  content_payload: Record<string, unknown>
  active_from: string | null
  active_until: string | null
  schedule_rules: Record<string, unknown>
  enable_social_share_on_scan: boolean
  share_payload: Record<string, unknown>
  max_scans: number | null
  scans?: number
  card?: { id: string; name: string | null; slug: string; scans: number } | null
  url: string
  created_at: string
  updated_at: string
}

export type ShareableContentType = 'business' | 'event' | 'product' | 'offer' | 'local_story'

export interface ShareableContentItem {
  id: string
  business_id: string | null
  created_by_user_id: string | null
  content_type: ShareableContentType
  title: string
  summary: string | null
  media_url: string | null
  target_url: string | null
  active_from: string | null
  active_until: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface ContactExchangeItem {
  id: string
  initiator_user_id: string
  initiator_card_id: string | null
  recipient_user_id: string | null
  recipient_card_id: string | null
  business_id: string | null
  exchange_code: string
  channel: string
  status: 'pending' | 'completed' | 'expired' | 'cancelled'
  expires_at: string
  completed_at: string | null
  created_at: string
}

export interface ComingSoonModuleConfig {
  id: string
  key: string
  title: string
  badge_text: string
  custom_message: string
  cta_label: string | null
  is_visible: boolean
  target_audiences: string[]
  sort_order: number
  updated_by_admin_id?: string | null
  updated_at: string
}
