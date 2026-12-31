import { Helmet } from 'react-helmet-async'
import { UpgradesSection } from '../../../components/admin/pricing/UpgradesSection'

export default function UpgradesDowngradesPage() {
  return (
    <div className="space-y-6">
      <Helmet><title>Upgrades &amp; Progression Rules - MCOM VCard</title></Helmet>
      <UpgradesSection />
    </div>
  )
}
