import { adminApi as api } from './adminAuth'
import type {
  AdminStats, User, VCard, Enquiry, Subscriber, Plan, PlanFeature, Template, Currency, Role,
  DashboardMeta, EmailSetting, PaymentSetting, FrontTestimonial, Feature as FrontFeature, AboutUs,
  AdminUser, SubscribedUserPlan, CashPayment, AffiliateUser, AffiliateTransaction,
  WithdrawTransaction, Country, Language, TranslationEntry, CouponCode, FrontCMS,
  EmailTemplate, ActivityLog, NewsletterCampaign, FaqItem, AdminBooking,
  ComingSoonModuleConfig, SubcardAdminItem, DynamicQrCodeItem, MembershipTierConfig,
  ProgressionRuleConfig, ProgressionMetric, ECardItem, SubcardRelationshipType,
  ShareableContentItem, ShareableContentType,
} from '../types'

export type AdminPlanPayload = Omit<Partial<Plan>, 'plan_feature'> & {
  audience?: 'business' | 'consumer'
  isPurchasableByConsumer?: boolean
  displayOrder?: number
  audienceRules?: Record<string, unknown>
  plan_feature?: Partial<PlanFeature>
  [key: string]: unknown
}

export interface AdminCreateVoucherPayload {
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

export interface EngagementOverview {
  shares: number
  exchanges: number
  pending_exchanges: number
  completed_exchanges: number
  redemptions: number
  active_shareable_content: number
}

export interface EngagementShare {
  id: string
  platform: string
  created_at: string
  user: { id: string; email: string; name: string } | null
  card: { id: string; name: string | null; slug: string; type: string } | null
  referral_code: string | null
}

export interface EngagementExchange {
  id: string
  exchange_code: string
  channel: string
  status: string
  created_at: string
  expires_at: string
  completed_at: string | null
  initiator_user_id: string
  recipient_user_id: string | null
  business_id: string | null
}

export interface EngagementRedemption {
  id: string
  created_at: string
  user_id: string | null
  business_id: string | null
  order_amount: number | null
  note: string | null
  voucher: { id: string; code: string; title: string; currency: string; value: number; remaining_balance: number } | null
}

export interface ShareableContentPayload {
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

export interface EngagementPage<T> {
  items: T[]
  meta: { page: number; limit: number; total: number; totalPages: number }
}

export interface AdminQrAnalytics {
  total_qr_codes: number
  active_qr_codes: number
  inactive_qr_codes: number
  total_scans: number
  by_destination_type: Record<string, { count: number; scans: number }>
  top_qr_codes: DynamicQrCodeItem[]
}

export interface AdminIntegrationActivity {
  summary: {
    total_webhook_events: number
    linked_users: number
    active_entitled_users: number
    mcom_central_configured: boolean
  }
  webhook_events: {
    event_hash: string
    event: string
    platform: string
    package_id: string | null
    created_at: string
  }[]
  recent_linked_users: {
    id: string
    email: string
    name: string
    mcom_user_id: string | null
    mcom_role: string | null
    mcom_profile_type: string | null
    membership_level: string | null
    membership_status: string | null
    can_access_vcard: boolean
    last_sync_at: string | null
  }[]
}

export interface ConnectedIntegrationItem {
  key: string
  name: string
  status: string
  linked_users?: number
  events_processed?: number
}

export interface MembershipBenefitAdmin {
  id: string
  name: string
  description: string | null
  benefit_type: string
  status: string
  created_at?: string
  updated_at?: string
}

export interface VoucherVendorAdmin {
  id: string
  name: string
  description: string | null
  website: string | null
  status: string
  voucher_count?: number
  created_at?: string
  updated_at?: string
}

export interface AdminNotice {
  id: string
  title: string
  message: string
  audience: 'all' | 'business' | 'consumer'
  recipients: number
  sent_by: string | null
  created_at: string
}

export const adminService = {
  // Dashboard
  async getStats(range?: string): Promise<AdminStats> {
    const res = await api.get('/admin/dashboard', { params: range ? { range } : undefined })
    return res.data
  },

  // Users
  async getUsers(params?: Record<string, any>): Promise<{ data: User[]; total: number }> {
    const res = await api.get('/admin/users', { params })
    return res.data
  },

  /**
   * Consumers only — users holding the Central-issued CUSTOMER role.
   *
   * Central Hub is the source of truth for identity, so business, staff and
   * admin accounts must never appear here even if their local profile is stale.
   * Pages through the API so the full consumer set is returned (the list view
   * does its own client-side filtering/pagination).
   */
  async getConsumers(): Promise<User[]> {
    const limit = 100
    const all: User[] = []
    let page = 1
    let totalPages = 1

    do {
      const res = await api.get('/admin/users', { params: { role: 'CUSTOMER', page, limit } })
      const payload = res.data as { data?: User[]; meta?: { totalPages?: number } }
      const batch = payload.data ?? []
      all.push(...batch)
      totalPages = payload.meta?.totalPages ?? 1
      page += 1
      if (batch.length === 0) break
    } while (page <= totalPages)

    return all
  },

  async getUser(id: string): Promise<User> {
    const res = await api.get(`/admin/users/${id}`)
    return res.data
  },

  async createUser(data: Partial<User> & { password: string; password_confirmation: string }): Promise<User> {
    const res = await api.post('/admin/users', data)
    return res.data
  },

  async updateUser(id: string, data: Partial<User>): Promise<User> {
    const res = await api.patch(`/admin/users/${id}`, data)
    return res.data
  },

  async deleteUser(id: string): Promise<void> {
    await api.delete(`/admin/users/${id}`)
  },

  async impersonateUser(id: string): Promise<{ token: string }> {
    const res = await api.post(`/admin/impersonate/${id}`)
    return res.data
  },

  // Businesses
  async getAdminBusiness(id: string): Promise<any> {
    const res = await api.get(`/admin/businesses/${id}`)
    return res.data
  },

  // vCards
  async getVcards(params?: Record<string, any>): Promise<{ data: VCard[]; total: number }> {
    const res = await api.get('/admin/cards', { params })
    return res.data
  },

  async getAdminCard(id: string): Promise<any> {
    const res = await api.get(`/admin/cards/${id}`)
    return res.data
  },

  async deleteVcard(id: string): Promise<void> {
    await api.delete(`/admin/cards/${id}`)
  },

  // Public Templates
  async getPublicTemplates(): Promise<Template[]> {
    const res = await api.get('/templates')
    return res.data
  },

  // Plans
  async getPlans(params?: Record<string, any>): Promise<{ data: Plan[]; total: number }> {
    const res = await api.get('/admin/plans', { params })
    return res.data
  },

  async getPlan(id: string): Promise<Plan> {
    const res = await api.get(`/admin/plans/${id}`)
    return res.data
  },

  async createPlan(data: AdminPlanPayload): Promise<Plan> {
    const res = await api.post('/admin/plans', data)
    return res.data
  },

  async updatePlan(id: string, data: AdminPlanPayload): Promise<Plan> {
    const res = await api.patch(`/admin/plans/${id}`, data)
    return res.data
  },

  async deletePlan(id: string): Promise<void> {
    await api.delete(`/admin/plans/${id}`)
  },

  async seedDefaultPlans(): Promise<Plan[]> {
    const res = await api.get('/admin/plans/seed')
    return res.data
  },

  // Templates
  async getTemplates(params?: Record<string, any>): Promise<{ data: Template[]; total: number }> {
    const res = await api.get('/admin/templates', { params })
    return res.data
  },

  async createTemplate(data: Partial<Template>): Promise<Template> {
    const res = await api.post('/admin/templates', data)
    return res.data
  },

  async updateTemplate(id: string, data: Partial<Template>): Promise<Template> {
    const res = await api.patch(`/admin/templates/${id}`, data)
    return res.data
  },

  async deleteTemplate(id: string): Promise<void> {
    await api.delete(`/admin/templates/${id}`)
  },

  // Currencies
  async getCurrencies(): Promise<Currency[]> {
    const res = await api.get('/admin/currencies')
    return res.data
  },

  async createCurrency(data: Partial<Currency>): Promise<Currency> {
    const res = await api.post('/admin/currencies', data)
    return res.data
  },

  async updateCurrency(id: string, data: Partial<Currency>): Promise<Currency> {
    const res = await api.patch(`/admin/currencies/${id}`, data)
    return res.data
  },

  async deleteCurrency(id: string): Promise<void> {
    await api.delete(`/admin/currencies/${id}`)
  },

  // Roles
  async getRoles(): Promise<Role[]> {
    const res = await api.get('/admin/roles')
    return res.data
  },

  async getRole(id: string): Promise<Role> {
    const res = await api.get(`/admin/roles/${id}`)
    return res.data
  },

  async createRole(data: Partial<Role> & { permissions?: string[] }): Promise<Role> {
    const res = await api.post('/admin/roles', data)
    return res.data
  },

  async updateRole(id: string, data: Partial<Role> & { permissions?: string[] }): Promise<Role> {
    const res = await api.patch(`/admin/roles/${id}`, data)
    return res.data
  },

  async deleteRole(id: string): Promise<void> {
    await api.delete(`/admin/roles/${id}`)
  },

  // Testimonials
  async getTestimonials(): Promise<FrontTestimonial[]> {
    const res = await api.get('/admin/testimonials')
    return res.data
  },

  async createTestimonial(data: Partial<FrontTestimonial>): Promise<FrontTestimonial> {
    const res = await api.post('/admin/testimonials', data)
    return res.data
  },

  async updateTestimonial(id: string, data: Partial<FrontTestimonial>): Promise<FrontTestimonial> {
    const res = await api.patch(`/admin/testimonials/${id}`, data)
    return res.data
  },

  async deleteTestimonial(id: string): Promise<void> {
    await api.delete(`/admin/testimonials/${id}`)
  },

  // Front Features
  async getFrontFeatures(): Promise<FrontFeature[]> {
    const res = await api.get('/admin/features')
    return res.data
  },

  async createFrontFeature(data: Partial<FrontFeature>): Promise<FrontFeature> {
    const res = await api.post('/admin/features', data)
    return res.data
  },

  async updateFrontFeature(id: string, data: Partial<FrontFeature>): Promise<FrontFeature> {
    const res = await api.patch(`/admin/features/${id}`, data)
    return res.data
  },

  async deleteFrontFeature(id: string): Promise<void> {
    await api.delete(`/admin/features/${id}`)
  },

  // About Us
  async getAboutUs(): Promise<AboutUs[]> {
    const res = await api.get('/admin/about-us')
    return res.data
  },

  async updateAboutUs(id: string, data: Partial<AboutUs>): Promise<AboutUs> {
    const res = await api.patch(`/admin/about-us/${id}`, data)
    return res.data
  },

  // Enquiries
  async getEnquiries(): Promise<Enquiry[]> {
    const res = await api.get('/admin/enquiries')
    return res.data
  },

  async getEnquiry(id: string): Promise<Enquiry> {
    const res = await api.get(`/admin/enquiries/${id}`)
    return res.data
  },

  async deleteEnquiry(id: string): Promise<void> {
    await api.delete(`/admin/enquiries/${id}`)
  },

  // Subscribers
  async getSubscribers(): Promise<Subscriber[]> {
    const res = await api.get('/admin/subscribers')
    return res.data
  },

  async deleteSubscriber(id: string): Promise<void> {
    await api.delete(`/admin/subscribers/${id}`)
  },

  // Settings
  async getGeneralSettings(): Promise<DashboardMeta> {
    const res = await api.get('/admin/settings/general')
    return res.data
  },

  async updateGeneralSettings(data: Partial<DashboardMeta>): Promise<void> {
    await api.patch('/admin/settings/general', data)
  },

  async getEmailSettings(): Promise<EmailSetting> {
    const res = await api.get('/admin/settings/email')
    return res.data
  },

  async updateEmailSettings(data: Partial<EmailSetting>): Promise<void> {
    await api.patch('/admin/settings/email', data)
  },

  async getPaymentSettings(): Promise<PaymentSetting> {
    const res = await api.get('/admin/settings/payment')
    return res.data
  },

  async updatePaymentSettings(data: Partial<PaymentSetting>): Promise<void> {
    await api.patch('/admin/settings/payment', data)
  },

  // Currencies (for dropdowns)
  async getAllCurrencies(): Promise<Currency[]> {
    const res = await api.get('/admin/currencies')
    return res.data
  },

  // New modules
  // Admins
  async getAdmins(params?: Record<string, any>): Promise<{ data: AdminUser[]; total: number }> {
    const res = await api.get('/admin/admins', { params })
    return res.data
  },
  async getAdmin(id: string): Promise<AdminUser> {
    const res = await api.get(`/admin/admins/${id}`)
    return res.data
  },
  async createAdmin(data: Partial<AdminUser> & { password: string; password_confirmation: string }): Promise<AdminUser> {
    const res = await api.post('/admin/admins', data)
    return res.data
  },
  async updateAdmin(id: string, data: Partial<AdminUser>): Promise<AdminUser> {
    const res = await api.patch(`/admin/admins/${id}`, data)
    return res.data
  },
  async deleteAdmin(id: string): Promise<void> {
    await api.delete(`/admin/admins/${id}`)
  },
  // Subscribed User Plans
  async getSubscribedUserPlans(params?: Record<string, any>): Promise<{ data: SubscribedUserPlan[]; total: number }> {
    const res = await api.get('/admin/subscribed-plans', { params })
    return res.data
  },
  async updateSubscribedUserPlan(id: string, data: Partial<SubscribedUserPlan>): Promise<SubscribedUserPlan> {
    const res = await api.patch(`/admin/subscribed-plans/${id}`, data)
    return res.data
  },
  // Cash Payments
  async getCashPayments(params?: Record<string, any>): Promise<{ data: CashPayment[]; total: number }> {
    const res = await api.get('/admin/cash-payments', { params })
    return res.data
  },
  async updateCashPayment(id: string, data: Partial<CashPayment>): Promise<CashPayment> {
    const res = await api.patch(`/admin/cash-payments/${id}`, data)
    return res.data
  },
  // Affiliate Users
  async getAffiliateUsers(params?: Record<string, any>): Promise<{ data: AffiliateUser[]; total: number }> {
    const res = await api.get('/admin/affiliate-users', { params })
    return res.data
  },
  // Affiliation Transactions
  async getAffiliateTransactions(params?: Record<string, any>): Promise<{ data: AffiliateTransaction[]; total: number }> {
    const res = await api.get('/admin/affiliate-transactions', { params })
    return res.data
  },
  async updateAffiliateTransaction(id: string, data: Partial<AffiliateTransaction>): Promise<AffiliateTransaction> {
    const res = await api.patch(`/admin/affiliate-transactions/${id}`, data)
    return res.data
  },
  // Withdraw Transactions
  async getWithdrawTransactions(params?: Record<string, any>): Promise<{ data: WithdrawTransaction[]; total: number }> {
    const res = await api.get('/admin/withdraw-transactions', { params })
    return res.data
  },
  async updateWithdrawTransaction(id: string, data: Partial<WithdrawTransaction>): Promise<WithdrawTransaction> {
    const res = await api.patch(`/admin/withdraw-transactions/${id}`, data)
    return res.data
  },
  // Countries
  async getCountries(params?: Record<string, any>): Promise<{ data: Country[]; total: number }> {
    const res = await api.get('/admin/countries', { params })
    return res.data
  },
  async getCountry(id: string): Promise<Country> {
    const res = await api.get(`/admin/countries/${id}`)
    return res.data
  },
  async createCountry(data: Partial<Country>): Promise<Country> {
    const res = await api.post('/admin/countries', data)
    return res.data
  },
  async updateCountry(id: string, data: Partial<Country>): Promise<Country> {
    const res = await api.patch(`/admin/countries/${id}`, data)
    return res.data
  },
  async deleteCountry(id: string): Promise<void> {
    await api.delete(`/admin/countries/${id}`)
  },
  // Languages
  async getLanguages(params?: Record<string, any>): Promise<{ data: Language[]; total: number }> {
    const res = await api.get('/admin/languages', { params })
    return res.data
  },
  async getLanguage(id: string): Promise<Language> {
    const res = await api.get(`/admin/languages/${id}`)
    return res.data
  },
  async createLanguage(data: Partial<Language>): Promise<Language> {
    const res = await api.post('/admin/languages', data)
    return res.data
  },
  async updateLanguage(id: string, data: Partial<Language>): Promise<Language> {
    const res = await api.patch(`/admin/languages/${id}`, data)
    return res.data
  },
  async deleteLanguage(id: string): Promise<void> {
    await api.delete(`/admin/languages/${id}`)
  },
  async getTranslations(languageId: number): Promise<TranslationEntry[]> {
    const res = await api.get(`/admin/languages/${languageId}/translations`)
    return res.data
  },
  async updateTranslation(languageId: number, id: string, data: Partial<TranslationEntry>): Promise<void> {
    await api.patch(`/admin/languages/${languageId}/translations/${id}`, data)
  },
  // Coupon Codes
  async getCouponCodes(params?: Record<string, any>): Promise<{ data: CouponCode[]; total: number }> {
    const res = await api.get('/admin/coupon-codes', { params })
    return res.data
  },
  async getCouponCode(id: string): Promise<CouponCode> {
    const res = await api.get(`/admin/coupon-codes/${id}`)
    return res.data
  },
  async createCouponCode(data: Partial<CouponCode>): Promise<CouponCode> {
    const res = await api.post('/admin/coupon-codes', data)
    return res.data
  },
  async updateCouponCode(id: string, data: Partial<CouponCode>): Promise<CouponCode> {
    const res = await api.patch(`/admin/coupon-codes/${id}`, data)
    return res.data
  },
  async deleteCouponCode(id: string): Promise<void> {
    await api.delete(`/admin/coupon-codes/${id}`)
  },
  // Front CMS
  async getFrontCMS(): Promise<FrontCMS> {
    const res = await api.get('/admin/front-cms')
    return res.data
  },
  async updateFrontCMS(data: Partial<FrontCMS>): Promise<void> {
    await api.patch('/admin/front-cms', data)
  },
  async getFaqs(): Promise<FaqItem[]> {
    const res = await api.get('/admin/faqs')
    return res.data
  },
  async createFaq(data: Partial<FaqItem>): Promise<FaqItem> {
    const res = await api.post('/admin/faqs', data)
    return res.data
  },
  async updateFaq(id: string, data: Partial<FaqItem>): Promise<FaqItem> {
    const res = await api.patch(`/admin/faqs/${id}`, data)
    return res.data
  },
  async deleteFaq(id: string): Promise<void> {
    await api.delete(`/admin/faqs/${id}`)
  },
  // Email Templates
  async getEmailTemplates(params?: Record<string, any>): Promise<{ data: EmailTemplate[]; total: number }> {
    const res = await api.get('/admin/email-templates', { params })
    return res.data
  },
  async getEmailTemplate(id: string): Promise<EmailTemplate> {
    const res = await api.get(`/admin/email-templates/${id}`)
    return res.data
  },
  async updateEmailTemplate(id: string, data: Partial<EmailTemplate>): Promise<EmailTemplate> {
    const res = await api.patch(`/admin/email-templates/${id}`, data)
    return res.data
  },
  // Activity Logs
  async getActivityLogs(params?: Record<string, any>): Promise<{ data: ActivityLog[]; total: number }> {
    const res = await api.get('/admin/activity-logs', { params })
    return res.data
  },
  // Newsletter
  async getNewsletterCampaigns(params?: Record<string, any>): Promise<{ data: NewsletterCampaign[]; total: number }> {
    const res = await api.get('/admin/newsletter', { params })
    return res.data
  },
  async createNewsletterCampaign(data: Partial<NewsletterCampaign>): Promise<NewsletterCampaign> {
    const res = await api.post('/admin/newsletter', data)
    return res.data
  },
  async sendNewsletter(id: string): Promise<void> {
    await api.post(`/admin/newsletter/${id}/send`)
  },
  // Bookings
  async getBookings(params?: Record<string, any>): Promise<{ data: AdminBooking[]; total: number }> {
    const res = await api.get('/admin/bookings', { params })
    return res.data
  },
  async getBooking(id: string): Promise<AdminBooking> {
    const res = await api.get(`/admin/bookings/${id}`)
    return res.data
  },
  async updateBookingStatus(id: string, status: AdminBooking['status']): Promise<AdminBooking> {
    const res = await api.patch(`/admin/bookings/${id}`, { status })
    return res.data
  },
  async deleteBooking(id: string): Promise<void> {
    await api.delete(`/admin/bookings/${id}`)
  },
  // System
  async getSystemInfo(): Promise<Record<string, string>> {
    const res = await api.get('/admin/system/info')
    return res.data
  },
  async clearCache(): Promise<void> {
    await api.post('/admin/system/clear-cache')
  },

  // Notices & Updates broadcasts
  async getNotices(): Promise<AdminNotice[]> {
    const res = await api.get('/admin/notices')
    return res.data
  },
  async sendNotice(data: { title: string; message: string; audience: AdminNotice['audience'] }): Promise<{ id: string; recipients: number; audience: string }> {
    const res = await api.post('/admin/notices', data)
    return res.data
  },

  // ── Coming Soon Modules ──
  async getComingSoonModules(): Promise<ComingSoonModuleConfig[]> {
    const res = await api.get('/admin/coming-soon')
    return res.data
  },
  async updateComingSoonModule(
    key: string,
    data: Partial<Pick<ComingSoonModuleConfig, 'title' | 'badge_text' | 'custom_message' | 'cta_label' | 'is_visible' | 'target_audiences' | 'sort_order'>>,
  ): Promise<ComingSoonModuleConfig> {
    const res = await api.patch(`/admin/coming-soon/${encodeURIComponent(key)}`, data)
    return res.data
  },

  // ── Subcards & Unlock Queue ──
  async getSubcards(params?: { relationship_type?: SubcardRelationshipType; is_locked?: boolean; unlock_status?: string }): Promise<SubcardAdminItem[]> {
    const res = await api.get('/admin/subcards', { params })
    return res.data
  },
  async getSubcardUnlockRequests(status: 'requested' | 'approved' | 'rejected' | 'none' = 'requested'): Promise<SubcardAdminItem[]> {
    const res = await api.get('/admin/subcards/unlock-requests', { params: { status } })
    return res.data
  },
  async decideSubcardUnlock(
    id: string,
    data: { decision: 'approve' | 'reject'; relationship_type?: SubcardRelationshipType; note?: string },
  ): Promise<SubcardAdminItem> {
    const res = await api.post(`/admin/subcards/${id}/unlock-decision`, data)
    return res.data
  },

  // ── Dynamic QR Codes ──
  async getQrCodes(params?: { search?: string; business_id?: string; is_active?: boolean }): Promise<DynamicQrCodeItem[]> {
    const res = await api.get('/admin/qr-codes', { params })
    return res.data
  },
  async getQrAnalytics(): Promise<AdminQrAnalytics> {
    const res = await api.get('/admin/qr-codes/analytics')
    return res.data
  },
  async createQrCode(data: {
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
  }): Promise<DynamicQrCodeItem> {
    const res = await api.post('/admin/qr-codes', data)
    return res.data
  },
  async updateQrCode(
    id: string,
    data: Partial<{
      business_id: string | null
      title: string | null
      destination_type: 'VCARD' | 'BUSINESS_PROFILE' | 'OFFER' | 'CAMPAIGN'
      destination: string
      is_active: boolean
      content_payload: Record<string, unknown>
      active_from: string | null
      active_until: string | null
      schedule_rules: Record<string, unknown>
      enable_social_share_on_scan: boolean
      share_payload: Record<string, unknown>
      max_scans: number | null
    }>,
  ): Promise<DynamicQrCodeItem> {
    const res = await api.patch(`/admin/qr-codes/${id}`, data)
    return res.data
  },
  async deleteQrCode(id: string): Promise<void> {
    await api.delete(`/admin/qr-codes/${id}`)
  },

  // ── Memberships, Tiers & Progression Rules ──
  async getMemberships(params?: Record<string, any>): Promise<{ data: any[]; meta?: { total: number; page: number; limit: number; totalPages: number } }> {
    const res = await api.get('/admin/memberships', { params })
    return res.data
  },
  async updateMembershipStatus(id: string, status: 'active' | 'cancelled' | 'expired'): Promise<any> {
    const res = await api.patch(`/admin/memberships/${id}/status`, { status })
    return res.data
  },
  async getMembershipTiers(): Promise<MembershipTierConfig[]> {
    const res = await api.get('/admin/memberships/tiers')
    return res.data
  },
  async createMembershipTier(data: Partial<MembershipTierConfig> & { name: string }): Promise<MembershipTierConfig> {
    const res = await api.post('/admin/memberships/tiers', data)
    return res.data
  },
  async updateMembershipTier(id: string, data: Partial<MembershipTierConfig>): Promise<MembershipTierConfig> {
    const res = await api.patch(`/admin/memberships/tiers/${id}`, data)
    return res.data
  },
  async deleteMembershipTier(id: string): Promise<void> {
    await api.delete(`/admin/memberships/tiers/${id}`)
  },
  async getProgressionRules(): Promise<ProgressionRuleConfig[]> {
    const res = await api.get('/admin/memberships/progression-rules')
    return res.data
  },
  async createProgressionRule(data: {
    source_tier_id?: string | null
    target_tier_id: string
    metric: ProgressionMetric
    threshold: number
    auto_upgrade?: boolean
    is_active?: boolean
  }): Promise<ProgressionRuleConfig> {
    const res = await api.post('/admin/memberships/progression-rules', data)
    return res.data
  },
  async updateProgressionRule(
    id: string,
    data: Partial<{
      source_tier_id: string | null
      target_tier_id: string
      metric: ProgressionMetric
      threshold: number
      auto_upgrade: boolean
      is_active: boolean
    }>,
  ): Promise<ProgressionRuleConfig> {
    const res = await api.patch(`/admin/memberships/progression-rules/${id}`, data)
    return res.data
  },
  async deleteProgressionRule(id: string): Promise<void> {
    await api.delete(`/admin/memberships/progression-rules/${id}`)
  },
  async promoteConsumer(userId: string, data: { target_tier_id: string; reason?: string }): Promise<any> {
    const res = await api.post(`/admin/memberships/users/${userId}/promote`, data)
    return res.data
  },
  async getMembershipBenefits(): Promise<MembershipBenefitAdmin[]> {
    const res = await api.get('/admin/memberships/benefits')
    return res.data
  },
  async createMembershipBenefit(data: { name: string; description?: string; benefit_type?: string }): Promise<MembershipBenefitAdmin> {
    const res = await api.post('/admin/memberships/benefits', data)
    return res.data
  },
  async updateMembershipBenefit(id: string, data: Partial<{ name: string; description: string; benefit_type: string }>): Promise<MembershipBenefitAdmin> {
    const res = await api.patch(`/admin/memberships/benefits/${id}`, data)
    return res.data
  },
  async deleteMembershipBenefit(id: string): Promise<void> {
    await api.delete(`/admin/memberships/benefits/${id}`)
  },

  // ── Ecosystem Integrations ──
  async getIntegrationActivity(limit = 50): Promise<AdminIntegrationActivity> {
    const res = await api.get('/admin/integrations/activity', { params: { limit } })
    return res.data
  },
  async getConnectedIntegrations(): Promise<{ integrations: ConnectedIntegrationItem[] }> {
    const res = await api.get('/admin/integrations/connected')
    return res.data
  },

  // ── Role Permissions ──
  async getRolePermissions(id: string): Promise<{ role_id: string; role_name: string; permissions: string[] }> {
    const res = await api.get(`/admin/roles/${id}/permissions`)
    return res.data
  },
  async updateRolePermissions(id: string, permissions: string[]): Promise<{ role_id: string; role_name: string; permissions: string[] }> {
    const res = await api.patch(`/admin/roles/${id}/permissions`, { permissions })
    return res.data
  },

  // ── Businesses (list, status, featured, delete) ──
  async getBusinesses(params?: Record<string, any>): Promise<{ data: any[]; meta?: { total: number; page: number; limit: number; totalPages: number } }> {
    const res = await api.get('/admin/businesses', { params })
    return res.data
  },
  async updateBusinessStatus(id: string, status: 'active' | 'suspended' | 'deactivated' | 'pending'): Promise<{ id: string; status: string }> {
    const res = await api.patch(`/admin/businesses/${id}/status`, { status })
    return res.data
  },
  async toggleBusinessFeatured(id: string, is_featured: boolean): Promise<{ id: string; is_featured: boolean }> {
    const res = await api.patch(`/admin/businesses/${id}/featured`, { is_featured })
    return res.data
  },
  async deleteBusiness(id: string): Promise<void> {
    await api.delete(`/admin/businesses/${id}`)
  },

  // ── Vouchers & eCards ──
  async getVouchers(params?: Record<string, any>): Promise<{ data: ECardItem[]; meta?: { total: number; page: number; limit: number; totalPages: number } }> {
    const res = await api.get('/admin/vouchers', { params })
    return res.data
  },
  async getVoucher(id: string): Promise<ECardItem> {
    const res = await api.get(`/admin/vouchers/${id}`)
    return res.data
  },
  async createVoucher(data: AdminCreateVoucherPayload): Promise<ECardItem> {
    const res = await api.post('/admin/vouchers', data)
    return res.data
  },
  async deleteVoucher(id: string): Promise<void> {
    await api.delete(`/admin/vouchers/${id}`)
  },
  async getVoucherVendors(): Promise<VoucherVendorAdmin[]> {
    const res = await api.get('/admin/vouchers/vendors')
    return res.data
  },
  async createVoucherVendor(data: { name: string; description?: string; website?: string }): Promise<VoucherVendorAdmin> {
    const res = await api.post('/admin/vouchers/vendors', data)
    return res.data
  },
  async updateVoucherVendor(id: string, data: Partial<{ name: string; description: string; website: string }>): Promise<VoucherVendorAdmin> {
    const res = await api.patch(`/admin/vouchers/vendors/${id}`, data)
    return res.data
  },
  async deleteVoucherVendor(id: string): Promise<void> {
    await api.delete(`/admin/vouchers/vendors/${id}`)
  },
  async getECards(params?: { status?: string; business_id?: string }): Promise<ECardItem[]> {
    const res = await api.get('/ecards', { params })
    return res.data?.data ?? res.data
  },
  async createECard(data: AdminCreateVoucherPayload): Promise<ECardItem> {
    const res = await api.post('/ecards', data)
    return res.data?.data ?? res.data
  },
  async getECardClaimLink(id: string): Promise<{ claim_url: string | null; recipient_email: string | null; status: string } | null> {
    try {
      const res = await api.get(`/ecards/${id}/claim-link`)
      return res.data?.data ?? res.data
    } catch {
      return null
    }
  },
  async resendECardClaim(id: string): Promise<{ claim_url: string | null; recipient_email: string } | null> {
    try {
      const res = await api.post(`/ecards/${id}/resend-claim`)
      return res.data?.data ?? res.data
    } catch {
      return null
    }
  },

  // ── Cards / VCards Admin helpers ──
  async updateCardStatus(id: string, status: string): Promise<any> {
    const res = await api.patch(`/admin/cards/${id}/status`, { status })
    return res.data
  },
  async getAdminVcards(params?: Record<string, any>): Promise<any> {
    const res = await api.get('/admin/vcards', { params })
    return res.data
  },
  async deleteAdminVcard(id: string): Promise<void> {
    await api.delete(`/admin/vcards/${id}`)
  },

  // ── Gap-fills for existing Admin controllers ──
  async createEmailTemplate(data: Partial<EmailTemplate>): Promise<EmailTemplate> {
    const res = await api.post('/admin/email-templates', data)
    return res.data
  },
  async deleteEmailTemplate(id: string): Promise<void> {
    await api.delete(`/admin/email-templates/${id}`)
  },
  async updateNewsletterCampaign(id: string, data: Partial<NewsletterCampaign>): Promise<NewsletterCampaign> {
    const res = await api.patch(`/admin/newsletter/${id}`, data)
    return res.data
  },
  async deleteNewsletterCampaign(id: string): Promise<void> {
    await api.delete(`/admin/newsletter/${id}`)
  },
  async createSubscriber(email: string): Promise<Subscriber> {
    const res = await api.post('/admin/subscribers', { email })
    return res.data
  },
  async unsubscribeSubscriber(id: string): Promise<void> {
    await api.post(`/admin/subscribers/${id}/unsubscribe`)
  },
  async markEnquiryRead(id: string): Promise<Enquiry> {
    const res = await api.patch(`/admin/enquiries/${id}/mark-read`)
    return res.data
  },
  async reorderFaqs(ids: string[]): Promise<void> {
    await api.post('/admin/faqs/reorder', { ids })
  },
  async deleteActivityLog(id: string): Promise<void> {
    await api.delete(`/admin/activity-logs/${id}`)
  },

  // ── Share / Exchange / Redeem control plane ──
  async getEngagementOverview(): Promise<EngagementOverview> {
    const res = await api.get('/admin/engagement/overview')
    return res.data
  },
  async getEngagementShares(params?: { page?: number; limit?: number }): Promise<EngagementPage<EngagementShare>> {
    const res = await api.get('/admin/engagement/shares', { params })
    return res.data
  },
  async getEngagementExchanges(params?: { page?: number; limit?: number }): Promise<EngagementPage<EngagementExchange>> {
    const res = await api.get('/admin/engagement/exchanges', { params })
    return res.data
  },
  async getEngagementRedemptions(params?: { page?: number; limit?: number }): Promise<EngagementPage<EngagementRedemption>> {
    const res = await api.get('/admin/engagement/redemptions', { params })
    return res.data
  },

  // ── Admin shareable content control plane ──
  async listShareableContent(params?: { business_id?: string; content_type?: string; include_inactive?: boolean }): Promise<ShareableContentItem[]> {
    const res = await api.get('/shares/content', { params })
    return res.data
  },
  async createShareableContent(payload: ShareableContentPayload): Promise<ShareableContentItem> {
    const res = await api.post('/shares/content', payload)
    return res.data
  },
  async updateShareableContent(id: string, payload: Partial<ShareableContentPayload>): Promise<ShareableContentItem> {
    const res = await api.patch(`/shares/content/${id}`, payload)
    return res.data
  },
  async deleteShareableContent(id: string): Promise<void> {
    await api.delete(`/shares/content/${id}`)
  },
}

// Re-export Permission type for use in roles

