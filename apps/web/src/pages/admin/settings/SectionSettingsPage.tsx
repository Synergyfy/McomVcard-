import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { adminService } from '../../../services/admin'
import { plansService, type Plan } from '../../../services/plans'
import type { ComingSoonModuleConfig, MembershipTierConfig } from '../../../types'

export type SettingsSectionKey =
  | 'vcards'
  | 'cards'
  | 'membership'
  | 'allocation'
  | 'qr'
  | 'notifications'
  | 'integrations'

const SECTION_META: Record<SettingsSectionKey, { title: string; subtitle: string; primaryLink: { label: string; to: string } }> = {
  vcards: {
    title: 'VCard Settings',
    subtitle: 'Manage canonical site title, meta tags, and VCard publishing defaults stored in PostgreSQL.',
    primaryLink: { label: 'Open VCard Templates', to: '/admin/vcard-management/business-vcard-templates' },
  },
  cards: {
    title: 'Physical & Digital Card Settings',
    subtitle: 'Configure card templates, NFC/QR defaults, and active plan allocations.',
    primaryLink: { label: 'Open Card Management', to: '/admin/card-management' },
  },
  membership: {
    title: 'Membership Plan Settings',
    subtitle: 'Single source of truth for Business plans and Consumer VCard levels.',
    primaryLink: { label: 'Manage Business Plans', to: '/admin/membership/pricing' },
  },
  allocation: {
    title: 'Allocation & Subcard Rules',
    subtitle: 'Manage Family & Friend slot limits across Consumer tiers and review unlock requests.',
    primaryLink: { label: 'Open Subcard Unlock Queue', to: '/admin/membership/subcards' },
  },
  qr: {
    title: 'QR Code Settings',
    subtitle: 'Inspect dynamic QR routing rules and site metadata.',
    primaryLink: { label: 'Open Dynamic QR Codes', to: '/admin/qr/codes' },
  },
  notifications: {
    title: 'Email & Notification Settings',
    subtitle: 'SMTP transport settings (masked secrets preserved automatically via ••••).',
    primaryLink: { label: 'Open Email Templates', to: '/admin/email-templates' },
  },
  integrations: {
    title: 'Integrations & Payment Gateways',
    subtitle: 'Stripe, PayPal, and Coming Soon module toggles with masked secret safety.',
    primaryLink: { label: 'Open Coming Soon Manager', to: '/admin/integrations/coming-soon' },
  },
}

export default function SectionSettingsPage({ section }: { section: SettingsSectionKey }) {
  const meta = SECTION_META[section]
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [general, setGeneral] = useState<Record<string, string>>({})
  const [email, setEmail] = useState<Record<string, unknown>>({})
  const [payment, setPayment] = useState<Record<string, unknown>>({})
  const [plans, setPlans] = useState<Plan[]>([])
  const [tiers, setTiers] = useState<MembershipTierConfig[]>([])
  const [comingSoon, setComingSoon] = useState<ComingSoonModuleConfig[]>([])

  const load = async () => {
    setLoading(true)
    try {
      const [gRes, eRes, pRes, bizPlans, tierList, csList] = await Promise.all([
        adminService.getGeneralSettings().catch(() => ({})),
        adminService.getEmailSettings().catch(() => ({})),
        adminService.getPaymentSettings().catch(() => ({})),
        plansService.list('business').catch(() => []),
        adminService.getMembershipTiers().catch(() => []),
        adminService.getComingSoonModules().catch(() => []),
      ])
      setGeneral((gRes as Record<string, string>) || {})
      setEmail((eRes as Record<string, unknown>) || {})
      setPayment((pRes as Record<string, unknown>) || {})
      setPlans(Array.isArray(bizPlans) ? bizPlans : [])
      setTiers(Array.isArray(tierList) ? tierList : [])
      setComingSoon(Array.isArray(csList) ? csList : [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [section])

  const saveGeneral = async () => {
    setSaving(true)
    try {
      await adminService.updateGeneralSettings({
        site_title: general.site_title ?? '',
        home_title: general.home_title ?? '',
        meta_description: general.meta_description ?? '',
      })
      toast.success('General settings updated')
    } catch {
      toast.error('Failed to save general settings')
    } finally {
      setSaving(false)
    }
  }

  const saveEmail = async () => {
    setSaving(true)
    try {
      await adminService.updateEmailSettings({
        mail_driver: String(email.mail_driver ?? 'smtp'),
        mail_host: String(email.mail_host ?? ''),
        mail_port: String(email.mail_port ?? '587'),
        mail_username: String(email.mail_username ?? ''),
        mail_password: String(email.mail_password ?? ''),
        mail_from_address: String(email.mail_from_address ?? ''),
        mail_from_name: String(email.mail_from_name ?? ''),
        mail_encryption: String(email.mail_encryption ?? 'tls'),
      })
      toast.success('Email settings updated')
      await load()
    } catch {
      toast.error('Failed to save email settings')
    } finally {
      setSaving(false)
    }
  }

  const savePayment = async () => {
    setSaving(true)
    try {
      await adminService.updatePaymentSettings({
        stripe_enabled: Boolean(payment.stripe_enabled),
        stripe_key: String(payment.stripe_key ?? ''),
        stripe_secret: String(payment.stripe_secret ?? ''),
        paypal_enabled: Boolean(payment.paypal_enabled),
        paypal_client_id: String(payment.paypal_client_id ?? ''),
        paypal_secret: String(payment.paypal_secret ?? ''),
      })
      toast.success('Payment settings updated')
      await load()
    } catch {
      toast.error('Failed to save payment settings')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <Helmet><title>{meta.title} - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">{meta.title}</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{meta.subtitle}</p>
        </div>
        <Link to={meta.primaryLink.to} className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600">
          {meta.primaryLink.label}
        </Link>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-12 text-center text-xs text-gray-400">
          Loading configuration...
        </div>
      ) : (
        <div className="space-y-6">
          {(section === 'vcards' || section === 'cards' || section === 'qr') && (
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 space-y-4">
              <h2 className="text-sm font-bold text-gray-900 dark:text-white">Platform Branding &amp; Metadata</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Site Title</label>
                  <input value={general.site_title || ''} onChange={(e) => setGeneral({ ...general, site_title: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Home Title</label>
                  <input value={general.home_title || ''} onChange={(e) => setGeneral({ ...general, home_title: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Meta Description</label>
                  <input value={general.meta_description || ''} onChange={(e) => setGeneral({ ...general, meta_description: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
                </div>
              </div>
              <button disabled={saving} onClick={() => void saveGeneral()} className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600 disabled:opacity-50">
                {saving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          )}

          {(section === 'membership' || section === 'allocation') && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-gray-900 dark:text-white">Business Plans ({plans.length})</h2>
                  <Link to="/admin/membership/pricing" className="text-xs text-orange-600 hover:underline">Edit Plans →</Link>
                </div>
                {plans.length === 0 ? (
                  <p className="text-xs text-gray-500">No business plans configured.</p>
                ) : (
                  <div className="space-y-2">
                    {plans.map((p) => (
                      <div key={p.id} className="flex items-center justify-between p-2.5 rounded-lg bg-gray-50 dark:bg-gray-700/40 text-xs">
                        <span className="font-medium text-gray-900 dark:text-white">{p.name}</span>
                        <span className="text-gray-500">{p.currency} {Number(p.variants?.[0]?.price ?? 0).toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-gray-900 dark:text-white">Consumer Subcard Allowances ({tiers.length})</h2>
                  <Link to="/admin/membership/consumer-memberships" className="text-xs text-orange-600 hover:underline">Edit Tiers →</Link>
                </div>
                {tiers.length === 0 ? (
                  <p className="text-xs text-gray-500">No consumer membership tiers configured.</p>
                ) : (
                  <div className="space-y-2">
                    {tiers.map((tier) => (
                      <div key={tier.id} className="flex items-center justify-between p-2.5 rounded-lg bg-gray-50 dark:bg-gray-700/40 text-xs">
                        <span className="font-medium text-gray-900 dark:text-white">{tier.name}</span>
                        <span className="text-gray-500">Family: {tier.family_card_limit} · Friend: {tier.friend_card_limit} · eCards: {tier.e_card_allowed ? tier.max_e_cards : 0}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {section === 'notifications' && (
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 space-y-4">
              <h2 className="text-sm font-bold text-gray-900 dark:text-white">Email &amp; SMTP Configuration</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">SMTP Host</label>
                  <input value={String(email.mail_host ?? '')} onChange={(e) => setEmail({ ...email, mail_host: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">SMTP Port</label>
                  <input type="text" value={String(email.mail_port ?? '587')} onChange={(e) => setEmail({ ...email, mail_port: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Username</label>
                  <input value={String(email.mail_username ?? '')} onChange={(e) => setEmail({ ...email, mail_username: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">
                    SMTP Password {email.mail_password_configured ? '(Configured)' : ''}
                  </label>
                  <input type="password" value={String(email.mail_password ?? '')} onChange={(e) => setEmail({ ...email, mail_password: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">From Address</label>
                  <input value={String(email.mail_from_address ?? '')} onChange={(e) => setEmail({ ...email, mail_from_address: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">From Name</label>
                  <input value={String(email.mail_from_name ?? '')} onChange={(e) => setEmail({ ...email, mail_from_name: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
                </div>
              </div>
              <button disabled={saving} onClick={() => void saveEmail()} className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600 disabled:opacity-50">
                {saving ? 'Saving...' : 'Save SMTP Settings'}
              </button>
            </div>
          )}

          {section === 'integrations' && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 space-y-4">
                <h2 className="text-sm font-bold text-gray-900 dark:text-white">Payment Gateway Credentials</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="flex items-center gap-2 text-gray-700 dark:text-gray-200 sm:col-span-2">
                    <input type="checkbox" checked={Boolean(payment.stripe_enabled)} onChange={(e) => setPayment({ ...payment, stripe_enabled: e.target.checked })} />
                    Stripe Enabled
                  </label>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Stripe Publishable Key</label>
                    <input value={String(payment.stripe_key ?? '')} onChange={(e) => setPayment({ ...payment, stripe_key: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">
                      Stripe Secret Key {payment.stripe_secret_configured ? '(Configured)' : ''}
                    </label>
                    <input type="password" value={String(payment.stripe_secret ?? '')} onChange={(e) => setPayment({ ...payment, stripe_secret: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
                  </div>
                  <label className="flex items-center gap-2 text-gray-700 dark:text-gray-200 sm:col-span-2 pt-2">
                    <input type="checkbox" checked={Boolean(payment.paypal_enabled)} onChange={(e) => setPayment({ ...payment, paypal_enabled: e.target.checked })} />
                    PayPal Enabled
                  </label>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">PayPal Client ID</label>
                    <input value={String(payment.paypal_client_id ?? '')} onChange={(e) => setPayment({ ...payment, paypal_client_id: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">
                      PayPal Secret {payment.paypal_secret_configured ? '(Configured)' : ''}
                    </label>
                    <input type="password" value={String(payment.paypal_secret ?? '')} onChange={(e) => setPayment({ ...payment, paypal_secret: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
                  </div>
                </div>
                <button disabled={saving} onClick={() => void savePayment()} className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600 disabled:opacity-50">
                  {saving ? 'Saving...' : 'Save Payment Settings'}
                </button>
              </div>

              <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-gray-900 dark:text-white">Coming Soon Ecosystem Modules ({comingSoon.length})</h2>
                  <Link to="/admin/integrations/coming-soon" className="text-xs text-orange-600 hover:underline">Configure Messages →</Link>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {comingSoon.map((m) => (
                    <div key={m.key} className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/40 text-xs flex items-center justify-between">
                      <span className="font-medium text-gray-900 dark:text-white">{m.title}</span>
                      <span className={`px-2 py-0.5 rounded-full text-xs ${m.is_visible ? 'bg-green-50 text-green-600' : 'bg-gray-200 text-gray-500'}`}>
                        {m.is_visible ? 'Visible' : 'Hidden'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
