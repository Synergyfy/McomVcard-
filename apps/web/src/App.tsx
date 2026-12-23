import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { Toaster } from 'react-hot-toast'
import { AuthProvider } from './contexts/AuthContext'
import { AdminAuthProvider } from './contexts/AdminAuthContext'
import { ThemeProvider, useTheme } from './contexts/ThemeContext'
import Layout from './components/layout/Layout'
import UserLayout from './components/user/UserLayout'
import ConsumerLayout from './components/consumer/ConsumerLayout'
import BusinessLayout from './components/business/layout/BusinessLayout'
import RequireVcardAccess from './components/auth/RequireVcardAccess'
import RequireCustomer from './components/auth/RequireCustomer'
import RequireBusiness from './components/auth/RequireBusiness'
import RequireBusinessAccess from './components/auth/RequireBusinessAccess'
import CapabilityGate from './components/business/CapabilityGate'
import { adminRouteElements } from './routes/adminRoutes'
import { DashboardAccessProvider } from './contexts/DashboardAccessContext'
import GenericUnavailable from './components/dashboard-access/GenericUnavailable'

const HomePage = lazy(() => import('./pages/HomePage'))
const McomVCardLandingPage = lazy(() => import('./pages/landing/McomVCardLandingPage'))
const McomVCardBusinessPage = lazy(() => import('./pages/landing/McomVCardBusinessPage'))
const McomVCardConsumerPage = lazy(() => import('./pages/landing/McomVCardConsumerPage'))
const FeaturesPage = lazy(() => import('./pages/features/FeaturesHubPage'))
const BusinessFeaturesPage = lazy(() => import('./pages/features/BusinessFeaturesPage'))
const ConsumerFeaturesPage = lazy(() => import('./pages/features/ConsumerFeaturesPage'))
const SeasonalLandingPage = lazy(() => import('./pages/features/SeasonalLandingPage'))
const SeasonalGiftsPage = lazy(() => import('./pages/features/SeasonalGiftsPage'))
const SeasonalRewardsPage = lazy(() => import('./pages/features/SeasonalRewardsPage'))
const AboutPage = lazy(() => import('./pages/AboutPage'))
const TemplatesPage = lazy(() => import('./pages/TemplatesPage'))
const TermsPage = lazy(() => import('./pages/TermsPage'))
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'))
const ContactPage = lazy(() => import('./pages/ContactPage'))
const LoginPage = lazy(() => import('./pages/auth/LoginPage'))
const AuthCallbackPage = lazy(() => import('./pages/auth/AuthCallbackPage'))
const SsoLoginPage = lazy(() => import('./pages/auth/SsoLoginPage'))
const ForgotPasswordPage = lazy(() => import('./pages/auth/ForgotPasswordPage'))
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage'))
const VerifyEmailPage = lazy(() => import('./pages/auth/VerifyEmailPage'))
const ProfilePage = lazy(() => import('./pages/profile/ProfilePage'))
const UserVCardListPage = lazy(() => import('./pages/user/vcards/VCardListPage'))
const AppointmentsPage = lazy(() => import('./pages/user/appointments/AppointmentsPage'))
const AnalyticsPage = lazy(() => import('./pages/user/analytics/AnalyticsPage'))
const SubscriptionPage = lazy(() => import('./pages/user/subscriptions/SubscriptionPage'))
const UserSettingsPage = lazy(() => import('./pages/user/settings/UserSettingsPage'))
const MCOMSolutionsPage = lazy(() => import('./pages/onboarding/MCOMSolutionsPage'))
const ChooseMembershipPage = lazy(() => import('./pages/onboarding/ChooseMembershipPage'))
const PublicTemplatePage = lazy(() => import('./pages/public/PublicTemplatePage'))
const SharedCardPage = lazy(() => import('./pages/public/SharedCardPage'))
const ClaimCardPage = lazy(() => import('./pages/public/ClaimCardPage'))
const QRResolvePage = lazy(() => import('./pages/public/QRResolvePage'))
const SharedFamilyCardPage = lazy(() => import('./pages/public/SharedFamilyCardPage'))
const PublicPricingPage = lazy(() => import('./pages/public/PublicPricingPage'))
const FindBusinessPage = lazy(() => import('./pages/public/FindBusinessPage'))
const BusinessPublicProfilePage = lazy(() => import('./pages/public/BusinessPublicProfilePage'))
const CardsPage = lazy(() => import('./pages/CardsPage'))
const BusinessCardsPage = lazy(() => import('./pages/user/cards/BusinessCardsPage'))
const ConsumerHomePage = lazy(() => import('./pages/consumer/ConsumerHomePage'))
const ConsumerFamilyPage = lazy(() => import('./pages/consumer/ConsumerFamilyPage'))
const ConsumerFamilyMemberPage = lazy(() => import('./pages/consumer/ConsumerFamilyMemberPage'))
const ConsumerActivityPage = lazy(() => import('./pages/consumer/ConsumerActivityPage'))
const ConsumerNotificationsPage = lazy(() => import('./pages/consumer/ConsumerNotificationsPage'))
const ConsumerMembershipPage = lazy(() => import('./pages/consumer/ConsumerMembershipPage'))
const ConsumerCardEditPage = lazy(() => import('./pages/consumer/ConsumerCardEditPage'))
const ConsumerVCardEditPage = lazy(() => import('./pages/consumer/ConsumerVCardEditPage'))
const ConsumerMyVCardPage = lazy(() => import('./pages/consumer/ConsumerMyVCardPage'))

const ConsumerWalletPage = lazy(() => import('./pages/consumer/ConsumerWalletPage'))
const ConsumerWishlistPage = lazy(() => import('./pages/consumer/ConsumerWishlistPage'))
const ConsumerBookingsPage = lazy(() => import('./pages/consumer/ConsumerBookingsPage'))
const FamilyInvitationPage = lazy(() => import('./pages/consumer/FamilyInvitationPage'))
const ConsumerRewardsPage = lazy(() => import('./pages/consumer/ConsumerRewardsPage'))
const ConsumerReferralsPage = lazy(() => import('./pages/consumer/ConsumerReferralsPage'))
const ConsumerSettingsPage = lazy(() => import('./pages/consumer/ConsumerSettingsPage'))
const ConsumerSetupPage = lazy(() => import('./pages/consumer/ConsumerSetupPage'))

/* ── MCOMVCard Business Operations Dashboard ─────────────────────── */
const MyBusinessPage = lazy(() => import('./pages/business/MyBusinessPage'))
const BusinessVCardsPage = lazy(() => import('./pages/business/VCardsPage'))
const BusinessVCardDetailPage = lazy(() => import('./pages/business/VCardDetailPage'))
const BusinessVCardContentEditorPage = lazy(() => import('./pages/business/vcard/VCardContentEditorPage'))
const BusinessMyCardsPage = lazy(() => import('./pages/business/CardsPage'))
const BusinessCardDetailPage = lazy(() => import('./pages/business/CardDetailPage'))
const BusinessCardContentEditorPage = lazy(() => import('./pages/business/card/CardContentEditorPage'))
const BusinessPlansPage = lazy(() => import('./pages/business/PlansPage'))
const BusinessMembershipConfirmationPage = lazy(() => import('./pages/business/MembershipConfirmationPage'))
const PlanCheckoutPage = lazy(() => import('./pages/business/PlanCheckoutPage'))
const PaymentSuccessPage = lazy(() => import('./pages/business/PaymentSuccessPage'))
const BusinessReportsPage = lazy(() => import('./pages/business/ReportsPage'))
const BusinessIntegrationsPage = lazy(() => import('./pages/business/IntegrationsPage'))
const BusinessHelpSupportPage = lazy(() => import('./pages/business/HelpSupportPage'))
const BusinessSettingsPage = lazy(() => import('./pages/business/SettingsPage'))
const BusinessCustomersPage = lazy(() => import('./pages/business/CustomersPage'))
const BusinessCustomerDetailPage = lazy(() => import('./pages/business/CustomerDetailPage'))
const BusinessRewardsPage = lazy(() => import('./pages/business/RewardsPage'))
const BusinessIssueRewardPage = lazy(() => import('./pages/business/rewards/IssueRewardPage'))
const BusinessCampaignsPage = lazy(() => import('./pages/business/rewards/CampaignsPage'))
const BusinessCouponsPage = lazy(() => import('./pages/business/rewards/CouponsPage'))
const BusinessCashbackPage = lazy(() => import('./pages/business/rewards/CashbackPage'))
const BusinessGiftCardsPage = lazy(() => import('./pages/business/rewards/GiftCardsPage'))
const BusinessRedeemHistoryPage = lazy(() => import('./pages/business/rewards/RedeemHistoryPage'))
const BusinessRewardsIssuedPage = lazy(() => import('./pages/business/rewards/RewardsIssuedPage'))
const BusinessPendingRewardsPage = lazy(() => import('./pages/business/rewards/PendingRewardsPage'))
const BusinessFamilyPage = lazy(() => import('./pages/business/FamilyPage'))
const BusinessAppointmentsPage = lazy(() => import('./pages/business/AppointmentsPage'))
const BusinessAnalyticsPage = lazy(() => import('./pages/business/AnalyticsPage'))
const BusinessNotificationsPage = lazy(() => import('./pages/business/NotificationsPage'))
const BusinessWalletPage = lazy(() => import('./pages/business/WalletPage'))
const BusinessDynamicQrPage = lazy(() => import('./pages/business/DynamicQrPage'))
const BusinessECardsPage = lazy(() => import('./pages/business/ECardsPage'))
const BusinessCatalogPage = lazy(() => import('./pages/business/CatalogPage'))
const BusinessConsumerDistributionPage = lazy(() => import('./pages/business/ConsumerDistributionPage'))
const ConsumerECardsPage = lazy(() => import('./pages/consumer/ConsumerECardsPage'))
const ConsumerProgressPage = lazy(() => import('./pages/consumer/ConsumerProgressPage'))
const ConsumerActionsPage = lazy(() => import('./pages/consumer/ConsumerActionsPage'))
const NotFoundPage = lazy(() => import('./pages/public/NotFoundPage'))
const DashboardAccessPreviewPage = lazy(() => import('./pages/preview/DashboardAccessPreviewPage'))

function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
    </div>
  )
}

/** Global toast host. Toast styles follow the active light/dark theme. */
function AppToaster() {
  const { theme } = useTheme()
  const dark = theme === 'dark'

  return (
    <Toaster
      position="top-center"
      gutter={10}
      containerStyle={{ top: 76 }}
      toastOptions={{
        duration: 3000,
        style: {
          background: dark ? '#1f2937' : '#ffffff',
          color: dark ? '#f9fafb' : '#111827',
          border: `1px solid ${dark ? '#374151' : '#e5e7eb'}`,
          borderRadius: '12px',
          fontSize: '14px',
          maxWidth: '420px',
        },
        success: {
          iconTheme: { primary: '#16a34a', secondary: dark ? '#1f2937' : '#ffffff' },
        },
        error: {
          iconTheme: { primary: '#dc2626', secondary: dark ? '#1f2937' : '#ffffff' },
        },
      }}
    />
  )
}

function AppContent() {
  const location = useLocation()

  // The isolated preview route has its own minimal layout: no auth contexts,
  // no data hooks, no user API calls. It only verifies a short-lived preview
  // token and receives draft state via validated postMessage.
  if (location.pathname === '/preview/dashboard-access') {
    return (
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/preview/dashboard-access" element={<DashboardAccessPreviewPage />} />
        </Routes>
      </Suspense>
    )
  }

  return (
    <AuthProvider>
      <AdminAuthProvider>
        <ThemeProvider>
          <DashboardAccessProvider>
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route element={<Layout />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/mcomvcard" element={<McomVCardLandingPage />} />
                  <Route path="/business" element={<McomVCardBusinessPage />} />
                  <Route path="/consumer" element={<McomVCardConsumerPage />} />
                  <Route path="/features" element={<FeaturesPage />} />
                  <Route path="/features/business" element={<BusinessFeaturesPage />} />
                  <Route path="/features/consumer" element={<ConsumerFeaturesPage />} />
                  <Route path="/features/seasonal" element={<SeasonalLandingPage />} />
                  <Route path="/features/seasonal/gifts" element={<SeasonalGiftsPage />} />
                  <Route path="/features/seasonal/rewards" element={<SeasonalRewardsPage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/templates" element={<TemplatesPage />} />
                  <Route path="/cards" element={<CardsPage />} />
                  <Route path="/terms" element={<TermsPage />} />
                  <Route path="/privacy" element={<PrivacyPage />} />
                  <Route path="/contact" element={<ContactPage />} />
                  <Route path="/t/:templateId" element={<PublicTemplatePage />} />
                  <Route path="/c/:cardId" element={<SharedCardPage />} />
                  <Route path="/claim-card/:token" element={<ClaimCardPage />} />
                  <Route path="/family/invite/:token" element={<FamilyInvitationPage />} />
                  <Route path="/qr/:id" element={<QRResolvePage />} />
                  <Route path="/f/:id" element={<SharedFamilyCardPage />} />
                  <Route path="/membership" element={<PublicPricingPage />} />
                  <Route path="/find-a-business" element={<FindBusinessPage />} />
                  <Route path="/find-a-business/:id" element={<BusinessPublicProfilePage />} />
                </Route>

                <Route path="/login" element={<LoginPage />} />
                <Route path="/auth/callback" element={<AuthCallbackPage />} />
                <Route path="/sso-login" element={<SsoLoginPage />} />
                <Route path="/mcom-solutions" element={<MCOMSolutionsPage />} />
                <Route path="/onboarding/mcom-solutions" element={<MCOMSolutionsPage />} />
                <Route path="/onboarding/choose-membership" element={<ChooseMembershipPage />} />
                <Route path="/onboarding/payment" element={<Navigate to="/plans" replace />} />
                <Route path="/onboarding/confirmation" element={<Navigate to="/b/dashboard" replace />} />
                <Route element={<RequireBusiness />}>
                  <Route path="/plans" element={<PlanCheckoutPage />} />
                  <Route path="/plans/success" element={<PaymentSuccessPage />} />
                  <Route path="/b/plans/success" element={<PaymentSuccessPage />} />
                </Route>
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/verify-email" element={<VerifyEmailPage />} />
                <Route element={<RequireCustomer />}>
                  <Route path="/c/setup" element={<ConsumerSetupPage />} />
                </Route>

                <Route element={<RequireVcardAccess />}>
                <Route element={<UserLayout />}>
                  <Route path="/dashboard" element={<Navigate to="/b/dashboard" replace />} />
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route path="/user/vcards" element={<UserVCardListPage />} />
                  {/* Design-oriented routes redirect to the operations dashboard */}
                  <Route path="/user/vcards/create" element={<Navigate to="/b/vcards" replace />} />
                  <Route path="/user/vcards/:id/edit" element={<Navigate to="/b/vcards" replace />} />
                  <Route path="/user/templates/:id/customize" element={<Navigate to="/b/vcards" replace />} />
                  <Route path="/user/cards" element={<BusinessCardsPage />} />
                  <Route path="/user/cards/:id/edit" element={<Navigate to="/b/cards" replace />} />
                  <Route path="/user/appointments" element={<AppointmentsPage />} />
                  <Route path="/user/analytics" element={<AnalyticsPage />} />
                  <Route path="/user/subscription" element={<SubscriptionPage />} />
                  <Route path="/user/settings" element={<UserSettingsPage />} />
                </Route>
                </Route>

                {/* ── MCOMVCard Business Operations Dashboard (isolated) ── */}
                <Route element={<RequireBusinessAccess />}>
                <Route element={<BusinessLayout />}>
                  <Route path="/b/dashboard" element={<MyBusinessPage />} />
                  <Route path="/b/vcards" element={<BusinessVCardsPage />} />
                  <Route path="/b/vcards/:id" element={<BusinessVCardDetailPage />} />
                  <Route path="/b/vcards/:id/edit" element={<CapabilityGate capability="content"><BusinessVCardContentEditorPage /></CapabilityGate>} />
                  <Route path="/b/cards" element={<BusinessMyCardsPage />} />
                  <Route path="/b/cards/:id" element={<BusinessCardDetailPage />} />
                  <Route path="/b/cards/:id/edit" element={<CapabilityGate capability="content"><BusinessCardContentEditorPage /></CapabilityGate>} />
                  <Route path="/b/plans" element={<BusinessPlansPage />} />
                  <Route path="/b/plans/confirmation" element={<BusinessMembershipConfirmationPage />} />
                  <Route path="/b/membership" element={<Navigate to="/b/plans" replace />} />
                  <Route path="/b/membership/plans" element={<Navigate to="/b/plans" replace />} />
                  <Route path="/b/membership/payment" element={<Navigate to="/plans" replace />} />
                  <Route path="/b/membership/confirmation" element={<Navigate to="/b/plans/confirmation" replace />} />
                  <Route path="/b/reports" element={<CapabilityGate capability="reports"><BusinessReportsPage /></CapabilityGate>} />
                  <Route path="/b/integrations" element={<CapabilityGate capability="integrations"><BusinessIntegrationsPage /></CapabilityGate>} />
                  <Route path="/b/help" element={<BusinessHelpSupportPage />} />
                  <Route path="/b/settings" element={<BusinessSettingsPage />} />
                  <Route path="/b/customers" element={<CapabilityGate capability="customerCrm"><BusinessCustomersPage /></CapabilityGate>} />
                  <Route path="/b/customers/:id" element={<CapabilityGate capability="customerCrm"><BusinessCustomerDetailPage /></CapabilityGate>} />
                  <Route path="/b/rewards" element={<CapabilityGate capability="rewards"><BusinessRewardsPage /></CapabilityGate>} />
                  <Route path="/b/rewards/issue" element={<CapabilityGate capability="rewards"><BusinessIssueRewardPage /></CapabilityGate>} />
                  <Route path="/b/rewards/campaigns" element={<CapabilityGate capability="campaigns"><BusinessCampaignsPage /></CapabilityGate>} />
                  <Route path="/b/rewards/coupons" element={<CapabilityGate capability="coupons"><BusinessCouponsPage /></CapabilityGate>} />
                  <Route path="/b/rewards/cashback" element={<CapabilityGate capability="cashbackPrograms"><BusinessCashbackPage /></CapabilityGate>} />
                  <Route path="/b/rewards/gift-cards" element={<CapabilityGate capability="giftCards"><BusinessGiftCardsPage /></CapabilityGate>} />
                  <Route path="/b/rewards/history" element={<CapabilityGate capability="rewards"><BusinessRedeemHistoryPage /></CapabilityGate>} />
                  <Route path="/b/rewards/issued" element={<CapabilityGate capability="rewards"><BusinessRewardsIssuedPage /></CapabilityGate>} />
                  <Route path="/b/rewards/pending" element={<CapabilityGate capability="rewards"><BusinessPendingRewardsPage /></CapabilityGate>} />
                  <Route path="/b/family" element={<CapabilityGate capability="friendsFamily"><BusinessFamilyPage /></CapabilityGate>} />
                  <Route path="/b/appointments" element={<CapabilityGate capability="appointments"><BusinessAppointmentsPage /></CapabilityGate>} />
                  <Route path="/b/analytics" element={<CapabilityGate capability="advancedAnalytics"><BusinessAnalyticsPage /></CapabilityGate>} />
                  <Route path="/b/notifications" element={<CapabilityGate capability="notifications"><BusinessNotificationsPage /></CapabilityGate>} />
                  <Route path="/b/wallet" element={<CapabilityGate capability="wallet"><BusinessWalletPage /></CapabilityGate>} />
                  <Route path="/b/qr" element={<CapabilityGate capability="customQrCodes"><BusinessDynamicQrPage /></CapabilityGate>} />
                  <Route path="/b/ecards" element={<BusinessECardsPage />} />
                  <Route path="/b/catalog" element={<BusinessCatalogPage />} />
                  <Route path="/b/distribution" element={<BusinessConsumerDistributionPage />} />
                  <Route path="*" element={<GenericUnavailable title="This page isn't available" backTo="/b/dashboard" />} />
                </Route>
                </Route>

                <Route element={<RequireCustomer />}>
                <Route element={<ConsumerLayout />}>
                  <Route path="/c/dashboard" element={<ConsumerHomePage />} />
                  <Route path="/c/cards" element={<Navigate to="/c/vcard" replace />} />
                  <Route path="/c/family" element={<ConsumerFamilyPage />} />
                  <Route path="/c/family/:id" element={<ConsumerFamilyMemberPage />} />
                  <Route path="/c/activity" element={<ConsumerActivityPage />} />
                  <Route path="/c/notifications" element={<ConsumerNotificationsPage />} />
                  <Route path="/c/membership" element={<ConsumerMembershipPage />} />
                  <Route path="/c/card-designs" element={<Navigate to="/c/vcard" replace />} />
                  <Route path="/c/cards/:designId/edit" element={<ConsumerCardEditPage />} />
                  <Route path="/c/vcard-templates/:id/edit" element={<ConsumerVCardEditPage />} />
                  <Route path="/c/vcard-templates" element={<Navigate to="/c/vcard" replace />} />

                  <Route path="/c/vcard" element={<ConsumerMyVCardPage />} />
                  <Route path="/c/wallet" element={<ConsumerWalletPage />} />
                  <Route path="/c/wishlist" element={<ConsumerWishlistPage />} />
                  <Route path="/c/bookings" element={<ConsumerBookingsPage />} />
                  <Route path="/c/rewards" element={<ConsumerRewardsPage />} />
                  <Route path="/c/referrals" element={<ConsumerReferralsPage />} />
                  <Route path="/c/settings" element={<ConsumerSettingsPage />} />
                  <Route path="/c/ecards" element={<ConsumerECardsPage />} />
                  <Route path="/c/progress" element={<ConsumerProgressPage />} />
                  <Route path="/c/actions" element={<ConsumerActionsPage />} />
                  <Route path="*" element={<GenericUnavailable title="This page isn't available" backTo="/c/dashboard" />} />
                </Route>
                </Route>

                {adminRouteElements}
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </DashboardAccessProvider>
          <AppToaster />
        </ThemeProvider>
      </AdminAuthProvider>
    </AuthProvider>
  )
}

export default function App() {
  return (
    <HelmetProvider>
      <BrowserRouter>
        <AppContent />
      </BrowserRouter>
    </HelmetProvider>
  )
}
