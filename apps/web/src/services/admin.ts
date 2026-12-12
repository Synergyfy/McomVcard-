import { adminApi as api } from './adminAuth'
import type {
  AdminStats, User, VCard, Enquiry, Subscriber, Plan, PlanFeature, Template, Currency, Role,
  DashboardMeta, EmailSetting, PaymentSetting, FrontTestimonial, Feature as FrontFeature, AboutUs,
  AdminUser, SubscribedUserPlan, CashPayment, AffiliateUser, AffiliateTransaction,
  WithdrawTransaction, Country, Language, TranslationEntry, CouponCode, FrontCMS,
  EmailTemplate, ActivityLog, NewsletterCampaign, FaqItem, AdminBooking,
} from '../types'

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

  async createPlan(data: Partial<Plan> & { plan_feature?: Partial<PlanFeature> }): Promise<Plan> {
    const res = await api.post('/admin/plans', data)
    return res.data
  },

  async updatePlan(id: string, data: Partial<Plan> & { plan_feature?: Partial<PlanFeature> }): Promise<Plan> {
    const res = await api.patch(`/admin/plans/${id}`, data)
    return res.data
  },

  async deletePlan(id: string): Promise<void> {
    await api.delete(`/admin/plans/${id}`)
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
}

// Re-export Permission type for use in roles

