import { Helmet } from 'react-helmet-async'
import { SettingsSection } from '../../../components/admin/pricing/SettingsSection'

export default function MembershipSettingsPage() {
  return (
    <div className="space-y-6">
      <Helmet><title>Membership Settings - MCOM VCard</title></Helmet>
      <SettingsSection />
    </div>
  )
}
