import { Helmet } from 'react-helmet-async'
import { EntitlementsSection } from '../../../components/admin/pricing/EntitlementsSection'

export default function EntitlementsPage() {
  return (
    <div className="space-y-6">
      <Helmet><title>Entitlements - Membership - MCOM VCard</title></Helmet>
      <EntitlementsSection />
    </div>
  )
}
