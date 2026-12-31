import { lazy } from 'react'
import { Route, Navigate } from 'react-router-dom'
import AdminLayout from '../components/admin/AdminLayout'
import RequireAdmin from '../components/auth/RequireAdmin'

const AdminDashboardPage = lazy(() => import('../pages/admin/DashboardPage'))
const UserListPage = lazy(() => import('../pages/admin/users/UserListPage'))
const UserCreatePage = lazy(() => import('../pages/admin/users/UserCreatePage'))
const UserEditPage = lazy(() => import('../pages/admin/users/UserEditPage'))
const AdminVCardListPage = lazy(() => import('../pages/admin/VCardListPage'))
const PlanListPage = lazy(() => import('../pages/admin/plans/PlanListPage'))
const PlanCreatePage = lazy(() => import('../pages/admin/plans/PlanCreatePage'))
const PlanEditPage = lazy(() => import('../pages/admin/plans/PlanEditPage'))
const PlanDetailPage = lazy(() => import('../pages/admin/plans/PlanDetailPage'))
const AccessPassListPage = lazy(() => import('../pages/admin/access-passes/AccessPassListPage'))
const AccessPassCreatePage = lazy(() => import('../pages/admin/access-passes/AccessPassCreatePage'))
const AccessPassEditPage = lazy(() => import('../pages/admin/access-passes/AccessPassEditPage'))
const AccessPassDetailPage = lazy(() => import('../pages/admin/access-passes/AccessPassDetailPage'))
const TemplateListPage = lazy(() => import('../pages/admin/templates/TemplateListPage'))
const CurrencyListPage = lazy(() => import('../pages/admin/currencies/CurrencyListPage'))
const CurrencyCreatePage = lazy(() => import('../pages/admin/currencies/CurrencyCreatePage'))
const RoleListPage = lazy(() => import('../pages/admin/roles/RoleListPage'))
const TestimonialListPage = lazy(() => import('../pages/admin/testimonials/TestimonialListPage'))
const FeatureListPage = lazy(() => import('../pages/admin/features/FeatureListPage'))
const AboutUsListPage = lazy(() => import('../pages/admin/about/AboutUsListPage'))
const EnquiryListPage = lazy(() => import('../pages/admin/enquiries/EnquiryListPage'))
const SubscriberListPage = lazy(() => import('../pages/admin/subscribers/SubscriberListPage'))
const SettingsPage = lazy(() => import('../pages/admin/settings/SettingsPage'))
const AdminSectorsPage = lazy(() => import('../pages/admin/settings/SectorsPage'))
const AdminSeasonsPage = lazy(() => import('../pages/admin/settings/SeasonsPage'))
const SubscribedPlansPage = lazy(() => import('../pages/admin/subscribed-plans/SubscribedPlansPage'))
const CashPaymentsPage = lazy(() => import('../pages/admin/cash-payments/CashPaymentsPage'))
const AffiliateUsersPage = lazy(() => import('../pages/admin/affiliate-users/AffiliateUsersPage'))
const AffiliateTransactionsPage = lazy(() => import('../pages/admin/affiliate-transactions/AffiliateTransactionsPage'))
const WithdrawTransactionsPage = lazy(() => import('../pages/admin/withdraw-transactions/WithdrawTransactionsPage'))
const CountryListPage = lazy(() => import('../pages/admin/countries/CountryListPage'))
const CountryFormPage = lazy(() => import('../pages/admin/countries/CountryFormPage'))
const LanguageListPage = lazy(() => import('../pages/admin/languages/LanguageListPage'))
const LanguageFormPage = lazy(() => import('../pages/admin/languages/LanguageFormPage'))
const TranslationsPage = lazy(() => import('../pages/admin/languages/TranslationsPage'))
const CouponListPage = lazy(() => import('../pages/admin/coupon-codes/CouponListPage'))
const CouponFormPage = lazy(() => import('../pages/admin/coupon-codes/CouponFormPage'))
const FrontCMSPage = lazy(() => import('../pages/admin/front-cms/FrontCMSPage'))
const HeroSlidersPage = lazy(() => import('../pages/admin/landing/HeroSlidersPage'))
const ContentEmbedsPage = lazy(() => import('../pages/admin/landing/ContentEmbedsPage'))
const EmailTemplateListPage = lazy(() => import('../pages/admin/email-templates/EmailTemplateListPage'))
const EmailTemplateFormPage = lazy(() => import('../pages/admin/email-templates/EmailTemplateFormPage'))
const ActivityLogsPage = lazy(() => import('../pages/admin/activity-logs/ActivityLogsPage'))
const NewsletterPage = lazy(() => import('../pages/admin/newsletter/NewsletterPage'))
const SystemInfoPage = lazy(() => import('../pages/admin/system-info/SystemInfoPage'))
const AdminNoticesPage = lazy(() => import('../pages/admin/notices/NoticesPage'))
const AdminLoginPage = lazy(() => import('../pages/admin/AdminLoginPage'))
const BusinessListPage = lazy(() => import('../pages/admin/businesses/BusinessListPage'))
const BusinessProfilePage = lazy(() => import('../pages/admin/businesses/BusinessProfilePage'))
const ConsumerListPage = lazy(() => import('../pages/admin/consumers/ConsumerListPage'))
const ConsumerProfilePage = lazy(() => import('../pages/admin/consumers/ConsumerProfilePage'))
const VM_BizVCardTemplates = lazy(() => import('../pages/admin/card-management/BusinessVCardTemplatesPage'))
const VM_ConVCardTemplates = lazy(() => import('../pages/admin/card-management/ConsumerVCardTemplatesPage'))
const VM_TemplateBuilder = lazy(() => import('../pages/admin/card-management/TemplateBuilderPage'))
const VM_QrCustomizer = lazy(() => import('../pages/admin/vcard-management/QrCustomizerPage'))
const MembershipPricing = lazy(() => import('../pages/admin/membership/MembershipPricingPage'))
const MembershipMembershipsHub = lazy(() => import('../pages/admin/membership/MembershipsHubPage'))
const MembershipBusinessMemberships = lazy(() => import('../pages/admin/membership/BusinessMembershipsPage'))
const MembershipConsumerMemberships = lazy(() => import('../pages/admin/membership/ConsumerMembershipsPage'))
const QR_Dashboard = lazy(() => import('../pages/admin/qr-management/QRDashboardPage'))
const QR_Codes = lazy(() => import('../pages/admin/qr-management/DynamicQRCodesPage'))
const QR_DesignSystem = lazy(() => import('../pages/admin/qr-management/QRDesignSystemPage'))
const QR_RoutingRules = lazy(() => import('../pages/admin/qr-management/QRRoutingRulesPage'))
const QR_Analytics = lazy(() => import('../pages/admin/qr-management/QRAnalyticsPage'))
const QR_Campaigns = lazy(() => import('../pages/admin/qr-management/QRCampaignsPage'))
const QR_AssetsDownloads = lazy(() => import('../pages/admin/qr-management/QRAssetsDownloadsPage'))
const QR_Activity = lazy(() => import('../pages/admin/qr-management/QRActivityPage'))
const CM_BizCardTemplates = lazy(() => import('../pages/admin/card-management/BusinessCardTemplatesPage'))
const CM_BizCardDetail = lazy(() => import('../pages/admin/card-management/BusinessCardTemplateDetailPage'))
const CM_ConCardTemplates = lazy(() => import('../pages/admin/card-management/ConsumerCardTemplatesPage'))
const CM_CardTemplateBuilder = lazy(() => import('../pages/admin/card-management/CardTemplateBuilderPage'))
const CM_ConCardBuilder = lazy(() => import('../pages/admin/card-management/ConsumerCardTemplateBuilderPage'))
const CM_FriendsFamilyConfig = lazy(() => import('../pages/admin/card-management/CardFriendsFamilyConfigPage'))
const CM_QrCustomizer = lazy(() => import('../pages/admin/card-management/CardQrCustomizerPage'))
const CardListPage = lazy(() => import('../pages/admin/cards/CardListPage'))
const CardDetailPage = lazy(() => import('../pages/admin/cards/CardDetailPage'))
const TemplateCreatePage = lazy(() => import('../pages/admin/templates/TemplateCreatePage'))
const RewardListPage = lazy(() => import('../pages/admin/rewards/RewardListPage'))
const CampaignListPage = lazy(() => import('../pages/admin/campaigns/CampaignListPage'))
const BookingListPage = lazy(() => import('../pages/admin/bookings/BookingListPage'))
const WalletPage = lazy(() => import('../pages/admin/wallet/WalletPage'))
const QRCodeListPage = lazy(() => import('../pages/admin/qr-codes/QRCodeListPage'))
const NFCCardListPage = lazy(() => import('../pages/admin/nfc-cards/NFCCardListPage'))
const PrintOrderListPage = lazy(() => import('../pages/admin/print-orders/PrintOrderListPage'))
const AnalyticsOverviewPage = lazy(() => import('../pages/admin/analytics/AnalyticsPage'))
const MarketplacePage = lazy(() => import('../pages/admin/marketplace/MarketplacePage'))
const SupportCenterPage = lazy(() => import('../pages/admin/support/SupportCenterPage'))
const GamificationPage = lazy(() => import('../pages/admin/gamification/GamificationPage'))
const SubcardsPage = lazy(() => import('../pages/admin/subcards/SubcardsPage'))
const ECardsPage = lazy(() => import('../pages/admin/ecards/ECardsPage'))
const EngagementPage = lazy(() => import('../pages/admin/engagement/EngagementPage'))
const ShareableContentPage = lazy(() => import('../pages/admin/shareable-content/ShareableContentPage'))
const ComingSoonManagerPage = lazy(() => import('../pages/admin/integrations/ComingSoonManagerPage'))
const ConnectedPlatformsPage = lazy(() => import('../pages/admin/integrations/ConnectedPlatformsPage'))
const IntegrationActivityPage = lazy(() => import('../pages/admin/integrations/IntegrationActivityPage'))
const SystemStatusPage = lazy(() => import('../pages/admin/system-info/SystemStatusPage'))
const QRSettingsPage = lazy(() => import('../pages/admin/qr-management/QRSettingsPage'))
const SectionSettingsPage = lazy(() => import('../pages/admin/settings/SectionSettingsPage'))
const DashboardAccessPage = lazy(() => import('../pages/admin/dashboard-access/DashboardAccessPage'))

export const adminRouteElements = (
  <>
    <Route path="/admin/login" element={<AdminLoginPage />} />

    <Route element={<RequireAdmin />}>
      <Route element={<AdminLayout />}>
        <Route path="/admin" element={<AdminDashboardPage />} />
        <Route path="/admin/users" element={<UserListPage />} />
        <Route path="/admin/users/create" element={<UserCreatePage />} />
        <Route path="/admin/users/:id/edit" element={<UserEditPage />} />
        <Route path="/admin/businesses" element={<BusinessListPage />} />
        <Route path="/admin/businesses/:id" element={<BusinessProfilePage />} />
        <Route path="/admin/consumers" element={<ConsumerListPage />} />
        <Route path="/admin/consumers/:id" element={<ConsumerProfilePage />} />
        <Route path="/admin/templates/create" element={<TemplateCreatePage />} />
        <Route path="/admin/templates/:id/edit" element={<TemplateCreatePage />} />
        <Route path="/admin/templates" element={<TemplateListPage />} />
        <Route path="/admin/vcard-management" element={<Navigate to="/admin/vcard-management/business-vcard-templates" replace />} />
        <Route path="/admin/vcard-management/business-vcards" element={<Navigate to="/admin/vcard-management/business-vcard-templates" replace />} />
        <Route path="/admin/vcard-management/consumer-vcards" element={<Navigate to="/admin/vcard-management/consumer-vcard-templates" replace />} />
        <Route path="/admin/vcard-management/components-library" element={<Navigate to="/admin/vcard-management/template-builder?tab=content" replace />} />
        <Route path="/admin/vcard-management/business-vcard-templates" element={<VM_BizVCardTemplates />} />
        <Route path="/admin/vcard-management/consumer-vcard-templates" element={<VM_ConVCardTemplates />} />
        <Route path="/admin/vcard-management/template-builder" element={<VM_TemplateBuilder />} />
        <Route path="/admin/vcard-management/qr-customizer" element={<VM_QrCustomizer />} />
        <Route path="/admin/vcard-management/assignment" element={<Navigate to="/admin/vcard-management/template-builder?tab=assignment" replace />} />
        <Route path="/admin/vcard-management/dynamic-qr" element={<Navigate to="/admin/vcard-management/template-builder?tab=qr" replace />} />
        <Route path="/admin/vcard-management/activity" element={<Navigate to="/admin/vcard-management/template-builder?tab=activity" replace />} />
        <Route path="/admin/vcard-management/version-history" element={<Navigate to="/admin/vcard-management/template-builder?tab=history" replace />} />
        <Route path="/admin/membership" element={<Navigate to="/admin/membership/pricing" replace />} />
        <Route path="/admin/membership/plans" element={<Navigate to="/admin/membership/pricing" replace />} />
        <Route path="/admin/membership/activity" element={<Navigate to="/admin/membership/pricing" replace />} />
        <Route path="/admin/membership/pricing" element={<MembershipPricing />} />
        <Route path="/admin/membership/memberships" element={<MembershipMembershipsHub />} />
        <Route path="/admin/membership/plan-builder" element={<Navigate to="/admin/membership/pricing" replace />} />
        <Route path="/admin/membership/entitlements" element={<Navigate to="/admin/membership/pricing?section=entitlements" replace />} />
        <Route path="/admin/membership/business-memberships" element={<MembershipBusinessMemberships />} />
        <Route path="/admin/membership/consumer-memberships" element={<MembershipConsumerMemberships />} />
        <Route path="/admin/membership/subcards" element={<SubcardsPage />} />
        <Route path="/admin/subcards" element={<SubcardsPage />} />
        <Route path="/admin/ecards" element={<ECardsPage />} />
        <Route path="/admin/vouchers" element={<ECardsPage />} />
        <Route path="/admin/engagement" element={<EngagementPage />} />
        <Route path="/admin/shareable-content" element={<ShareableContentPage />} />
        <Route path="/admin/membership/upgrades" element={<Navigate to="/admin/membership/pricing?section=upgrades" replace />} />
        <Route path="/admin/membership/promotions" element={<Navigate to="/admin/membership/pricing?section=promotions" replace />} />
        <Route path="/admin/membership/settings" element={<Navigate to="/admin/membership/pricing?section=settings" replace />} />
        <Route path="/admin/qr/dashboard" element={<QR_Dashboard />} />
        <Route path="/admin/qr/codes" element={<QR_Codes />} />
        <Route path="/admin/qr/dynamic" element={<QR_Codes />} />
        <Route path="/admin/qr/templates" element={<QR_DesignSystem />} />
        <Route path="/admin/qr/routing" element={<QR_RoutingRules />} />
        <Route path="/admin/qr/analytics" element={<QR_Analytics />} />
        <Route path="/admin/qr/campaigns" element={<QR_Campaigns />} />
        <Route path="/admin/qr/assets" element={<QR_AssetsDownloads />} />
        <Route path="/admin/qr/activity" element={<QR_Activity />} />
        <Route path="/admin/qr/settings" element={<QRSettingsPage />} />
        <Route path="/admin/vcard-management/preview-testing" element={<Navigate to="/admin/vcard-management/template-builder?tab=preview" replace />} />
        <Route path="/admin/card-management" element={<Navigate to="/admin/card-management/business-card-templates" replace />} />
        <Route path="/admin/card-management/business-card-templates" element={<CM_BizCardTemplates />} />
        <Route path="/admin/card-management/business-card-templates/:id" element={<CM_BizCardDetail />} />
        <Route path="/admin/card-management/consumer-card-templates" element={<CM_ConCardTemplates />} />
        <Route path="/admin/card-management/consumer-card-template-builder" element={<CM_ConCardBuilder />} />
        <Route path="/admin/card-management/card-template-builder" element={<CM_CardTemplateBuilder />} />
        <Route path="/admin/card-management/card-template-builder/friends-family" element={<CM_FriendsFamilyConfig />} />
        <Route path="/admin/card-management/qr-customizer" element={<CM_QrCustomizer />} />
        <Route path="/admin/card-management/template-builder" element={<CM_CardTemplateBuilder />} />
        <Route path="/admin/card-management/distribution" element={<Navigate to="/admin/card-management/card-template-builder?tab=assignment" replace />} />
        <Route path="/admin/card-management/card-activity" element={<Navigate to="/admin/card-management/business-card-templates" replace />} />
        <Route path="/admin/cards/business" element={<CardListPage />} />
        <Route path="/admin/cards/consumer" element={<CardListPage />} />
        <Route path="/admin/cards/:id" element={<CardDetailPage />} />
        <Route path="/admin/cards" element={<CardListPage />} />
        <Route path="/admin/card-templates" element={<TemplateListPage />} />
        <Route path="/admin/card-activity" element={<ActivityLogsPage />} />
        <Route path="/admin/dynamic-qr" element={<QRCodeListPage />} />
        <Route path="/admin/content-sharing" element={<FrontCMSPage />} />
        <Route path="/admin/rewards" element={<RewardListPage />} />
        <Route path="/admin/campaigns" element={<CampaignListPage />} />
        <Route path="/admin/bookings" element={<BookingListPage />} />
        <Route path="/admin/wallet" element={<WalletPage />} />
        <Route path="/admin/qr-codes" element={<QRCodeListPage />} />
        <Route path="/admin/gamification" element={<GamificationPage />} />
        <Route path="/admin/nfc-cards" element={<NFCCardListPage />} />
        <Route path="/admin/print-orders" element={<PrintOrderListPage />} />
        <Route path="/admin/analytics" element={<AnalyticsOverviewPage />} />
        <Route path="/admin/marketplace" element={<MarketplacePage />} />
        <Route path="/admin/integrations" element={<MarketplacePage />} />
        <Route path="/admin/integrations/connected" element={<ConnectedPlatformsPage />} />
        <Route path="/admin/integrations/coming-soon" element={<ComingSoonManagerPage />} />
        <Route path="/admin/integration-activity" element={<IntegrationActivityPage />} />
        <Route path="/admin/support" element={<SupportCenterPage />} />
        <Route path="/admin/settings" element={<SettingsPage />} />
        <Route path="/admin/dashboard-access" element={<DashboardAccessPage />} />
        <Route path="/admin/settings/sectors" element={<AdminSectorsPage />} />
        <Route path="/admin/settings/seasons" element={<AdminSeasonsPage />} />
        <Route path="/admin/settings/vcards" element={<SectionSettingsPage section="vcards" />} />
        <Route path="/admin/settings/cards" element={<SectionSettingsPage section="cards" />} />
        <Route path="/admin/settings/membership" element={<SectionSettingsPage section="membership" />} />
        <Route path="/admin/settings/allocation" element={<SectionSettingsPage section="allocation" />} />
        <Route path="/admin/settings/qr" element={<SectionSettingsPage section="qr" />} />
        <Route path="/admin/settings/notifications" element={<SectionSettingsPage section="notifications" />} />
        <Route path="/admin/settings/integrations" element={<SectionSettingsPage section="integrations" />} />
        <Route path="/admin/vcards/business" element={<AdminVCardListPage />} />
        <Route path="/admin/vcards/consumer" element={<AdminVCardListPage />} />
        <Route path="/admin/vcards" element={<AdminVCardListPage />} />
        <Route path="/admin/vcard-levels" element={<PlanListPage />} />
        <Route path="/admin/vcard-activity" element={<ActivityLogsPage />} />
        <Route path="/admin/plans" element={<PlanListPage />} />
        <Route path="/admin/plans/create" element={<PlanCreatePage />} />
        <Route path="/admin/plans/:id" element={<PlanDetailPage />} />
        <Route path="/admin/plans/:id/edit" element={<PlanEditPage />} />
        <Route path="/admin/access-passes" element={<AccessPassListPage />} />
        <Route path="/admin/access-passes/create" element={<AccessPassCreatePage />} />
        <Route path="/admin/access-passes/:id" element={<AccessPassDetailPage />} />
        <Route path="/admin/access-passes/:id/edit" element={<AccessPassEditPage />} />
        <Route path="/admin/currencies" element={<CurrencyListPage />} />
        <Route path="/admin/currencies/create" element={<CurrencyCreatePage />} />
        <Route path="/admin/roles" element={<RoleListPage />} />
        <Route path="/admin/testimonials" element={<TestimonialListPage />} />
        <Route path="/admin/features" element={<FeatureListPage />} />
        <Route path="/admin/about-us" element={<AboutUsListPage />} />
        <Route path="/admin/enquiries" element={<EnquiryListPage />} />
        <Route path="/admin/subscribers" element={<SubscriberListPage />} />
        <Route path="/admin/subscribed-plans" element={<SubscribedPlansPage />} />
        <Route path="/admin/cash-payments" element={<CashPaymentsPage />} />
        <Route path="/admin/affiliate-users" element={<AffiliateUsersPage />} />
        <Route path="/admin/affiliate-transactions" element={<AffiliateTransactionsPage />} />
        <Route path="/admin/withdraw-transactions" element={<WithdrawTransactionsPage />} />
        <Route path="/admin/countries" element={<CountryListPage />} />
        <Route path="/admin/countries/create" element={<CountryFormPage />} />
        <Route path="/admin/countries/:id/edit" element={<CountryFormPage />} />
        <Route path="/admin/languages" element={<LanguageListPage />} />
        <Route path="/admin/languages/create" element={<LanguageFormPage />} />
        <Route path="/admin/languages/:id/edit" element={<LanguageFormPage />} />
        <Route path="/admin/languages/:id/translations" element={<TranslationsPage />} />
        <Route path="/admin/coupon-codes" element={<CouponListPage />} />
        <Route path="/admin/coupon-codes/create" element={<CouponFormPage />} />
        <Route path="/admin/coupon-codes/:id/edit" element={<CouponFormPage />} />
        <Route path="/admin/front-cms" element={<FrontCMSPage />} />
        <Route path="/admin/landing" element={<Navigate to="/admin/landing/sliders" replace />} />
        <Route path="/admin/landing/sliders" element={<HeroSlidersPage />} />
        <Route path="/admin/landing/embeds" element={<ContentEmbedsPage />} />
        <Route path="/admin/email-templates" element={<EmailTemplateListPage />} />
        <Route path="/admin/email-templates/:id/edit" element={<EmailTemplateFormPage />} />
        <Route path="/admin/activity-logs" element={<ActivityLogsPage />} />
        <Route path="/admin/audit-log" element={<ActivityLogsPage />} />
        <Route path="/admin/system-events" element={<ActivityLogsPage />} />
        <Route path="/admin/newsletter" element={<NewsletterPage />} />
        <Route path="/admin/system-info" element={<SystemInfoPage />} />
        <Route path="/admin/system-status" element={<SystemStatusPage />} />
        <Route path="/admin/notices" element={<AdminNoticesPage />} />
      </Route>
    </Route>
  </>
)

export function AdminRoutes() {
  return adminRouteElements
}

export default adminRouteElements
