import { Helmet } from 'react-helmet-async'
import { PromotionsSection } from '../../../components/admin/pricing/PromotionsSection'

export default function PromotionsPage() {
  return (
    <div className="space-y-6">
      <Helmet><title>Promotions - Membership - MCOM VCard</title></Helmet>
      <PromotionsSection />
    </div>
  )
}
