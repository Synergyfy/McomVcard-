import { LayoutFaceContent } from '../admin/CardPreview'
import type { CardFaces } from '../../services/cardTemplateStore'
import QrImage from '../common/QrImage'

interface CardPrintSheetProps {
  title: string
  businessName?: string
  faces: CardFaces
  qrValue: string
}

/**
 * Printable short business card (85 × 55 mm).
 *
 * Front and back print on separate pages at exact card size. A QR footer is
 * included even when the template has no QR section, so every printed card
 * can be scanned.
 */
export default function CardPrintSheet({ title, businessName, faces, qrValue }: CardPrintSheetProps) {
  return (
    <div className="card-print-sheet">
      <div className="card-print-page">
        <div className="card-print-face">
          <LayoutFaceContent face="front" sections={faces.front} />
        </div>
        <div className="card-print-caption">
          <div>
            <strong>{businessName || title}</strong>
            <span>Scan to open this card</span>
            <p>{qrValue}</p>
          </div>
          <QrImage value={qrValue} size={64} />
        </div>
      </div>

      <div className="card-print-page">
        <div className="card-print-face">
          <LayoutFaceContent face="back" sections={faces.back} />
        </div>
      </div>
    </div>
  )
}
