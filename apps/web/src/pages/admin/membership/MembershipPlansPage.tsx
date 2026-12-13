import { Helmet } from 'react-helmet-async'
import { PlansPricingSection } from '../../../components/admin/pricing/PlansPricingSection'

export default function MembershipPlansPage() {
  return (
    <div className="space-y-6">
      <Helmet><title>Membership Plans - MCOM VCard</title></Helmet>
      <PlansPricingSection />
    </div>
  )
}
