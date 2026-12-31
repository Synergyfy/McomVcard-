import { VCardPhoneContent, type CentreConfig } from '../../pages/admin/card-management/TemplateBuilderPage'
import type { BizSectionState } from '../../services/businessVCardEditorStore'
import QrImage from '../common/QrImage'

interface VCardPrintSheetProps {
  title: string
  subtitle?: string
  sections: BizSectionState[]
  centres: Record<string, CentreConfig>
  qrValue: string
}

/**
 * Printable long VCard.
 *
 * Uses the same section renderer as the live card, but without the phone
 * frame or scroll container, so the full card can paginate naturally.
 */
export default function VCardPrintSheet({ title, subtitle, sections, centres, qrValue }: VCardPrintSheetProps) {
  return (
    <div className="vcard-print-sheet">
      <header className="vcard-print-header">
        <div>
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <div className="vcard-print-qr">
          <QrImage value={qrValue} size={96} />
          <span>Scan to open</span>
        </div>
      </header>

      <div className="vcard-print-body">
        <VCardPhoneContent sections={sections as never} centres={centres as never} idPrefix="vcard-print-centre" />
      </div>

      <footer className="vcard-print-footer">
        <QrImage value={qrValue} size={82} />
        <div>
          <strong>Scan to open this VCard</strong>
          <p>{qrValue}</p>
        </div>
      </footer>
    </div>
  )
}
