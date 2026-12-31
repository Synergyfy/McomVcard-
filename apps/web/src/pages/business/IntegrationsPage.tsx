import { Helmet } from 'react-helmet-async'
import PageHeader from '../../components/business/primitives/PageHeader'
import ComingSoonSection from '../../components/common/ComingSoonSection'

export default function IntegrationsPage() {
  return (
    <div className="space-y-6">
      <Helmet><title>Integrations - MCOMVCard</title></Helmet>
      <PageHeader title="Integrations" subtitle="Connect your business to the MCOM ecosystem" />
      <ComingSoonSection
        audience="business"
        title="MCOM Ecosystem & Upcoming Modules"
        subtitle="Only Admin-enabled modules are displayed here as they roll out."
      />
      <p className="text-xs text-gray-400">
        These integrations are managed by the MCOM ecosystem and will become available as your Admin enables them.
      </p>
    </div>
  )
}
