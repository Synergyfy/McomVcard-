import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import ScrollingVCard from '../common/ScrollingVCard'
import AppointmentBookingModal from './AppointmentBookingModal'
import { LayoutFaceContent } from '../admin/CardPreview'
import QrImage from '../common/QrImage'
import PrintArea from '../print/PrintArea'
import VCardPrintSheet from '../print/VCardPrintSheet'
import CardPrintSheet from '../print/CardPrintSheet'
import { apiCentreControlsToConfigs, apiSectionsToBizStates, apiSectionsToFaces } from '../../services/vcardSectionMapping'
import { publicCardUrl } from '../../services/publicUrls'
import { publicBookingService, type PublicBookingConfig } from '../../services/publicAppointments'
import type { VCard } from '../../services/businessApi'

interface PublicBusinessCardViewProps {
  card: VCard
}

/**
 * Customer-facing view for the two business card formats.
 *
 * - BUSINESS_VCARD renders the long scrolling Admin template with real data.
 * - BUSINESS_CARD renders the short 85 × 55 mm card, front and back.
 *
 * Both formats share the same canonical public URL and the same template
 * content mapping as the business dashboard.
 */
export default function PublicBusinessCardView({ card }: PublicBusinessCardViewProps) {
  const [face, setFace] = useState<'front' | 'back'>('front')
  const [qrOpen, setQrOpen] = useState(false)
  const [bookingOpen, setBookingOpen] = useState(false)
  const [bookingConfig, setBookingConfig] = useState<PublicBookingConfig | null>(null)

  const businessId = card.business_id

  useEffect(() => {
    if (!businessId) return
    let cancelled = false
    publicBookingService.getConfig(businessId).then((config) => {
      if (!cancelled) setBookingConfig(config)
    })
    return () => { cancelled = true }
  }, [businessId])

  const canBook = Boolean(businessId && bookingConfig?.enabled)

  const slug = card.url_slug || card.slug
  const publicUrl = publicCardUrl(slug)
  const isShortCard = card.type === 'BUSINESS_CARD'
  const sections = apiSectionsToBizStates(card.sections, { publicUrl })
  const centres = apiCentreControlsToConfigs(card.centre_controls)
  const faces = apiSectionsToFaces(card.sections, { publicUrl })

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: card.name || card.business?.name || 'MCOM VCard', text: card.description || '', url: publicUrl })
        return
      } catch {
        /* fall through to copy */
      }
    }
    try {
      await navigator.clipboard?.writeText(publicUrl)
      toast.success('Card link copied')
    } catch {
      toast.error('Could not copy the link')
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-widest text-orange-700 dark:text-orange-400">
            {isShortCard ? 'Business Card' : 'Business VCard'}
          </p>
          <h1 className="mt-1 text-xl font-extrabold text-gray-900 dark:text-white break-words">
            {card.business?.name || card.name || 'MCOM VCard'}
          </h1>
          {card.description && <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">{card.description}</p>}
          <p className="mt-1 text-xs text-gray-600 dark:text-gray-300 break-all">{publicUrl}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button onClick={share} className="min-h-[42px] rounded-xl border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800">
            Share
          </button>
          <button onClick={() => setQrOpen((open) => !open)} className="min-h-[42px] rounded-xl border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800">
            QR Code
          </button>
          {canBook && (
            <button
              onClick={() => setBookingOpen(true)}
              className="min-h-[42px] rounded-xl bg-orange-500 px-3 py-2 text-xs font-semibold text-white hover:bg-orange-600"
            >
              Book appointment
            </button>
          )}
          <button onClick={() => window.print()} className="min-h-[42px] rounded-xl border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800">
            Print
          </button>
        </div>
      </div>

      {qrOpen && (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-gray-100 bg-white p-5 text-center shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <QrImage value={publicUrl} size={190} />
          <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">Scan to open this card</p>
          <p className="max-w-full break-all text-xs text-gray-600 dark:text-gray-300">{publicUrl}</p>
        </div>
      )}

      {isShortCard ? (
        <div className="space-y-4">
          <div className="mx-auto w-full max-w-[430px]">
            <div className="aspect-[85/55] w-full overflow-hidden rounded-2xl shadow-xl ring-1 ring-black/10">
              <LayoutFaceContent face={face} sections={face === 'front' ? faces.front : faces.back} />
            </div>
          </div>
          <div className="flex items-center justify-center gap-2">
            {(['front', 'back'] as const).map((value) => (
              <button
                key={value}
                onClick={() => setFace(value)}
                className={`min-h-[40px] rounded-full px-4 py-2 text-xs font-semibold capitalize ${
                  face === value ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900' : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'
                }`}
              >
                {value}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex justify-center">
          <ScrollingVCard
            sections={sections}
            centres={centres}
            heightClass="h-[76vh]"
            widthClass="w-full max-w-[360px]"
            onBookAppointment={canBook ? () => setBookingOpen(true) : undefined}
          />
        </div>
      )}

      <PrintArea>
        {isShortCard ? (
          <CardPrintSheet title={card.name || 'Business Card'} businessName={card.business?.name} faces={faces} qrValue={publicUrl} />
        ) : (
          <VCardPrintSheet title={card.business?.name || card.name || 'Business VCard'} subtitle={card.business?.name ? (card.name || undefined) : undefined} sections={sections} centres={centres} qrValue={publicUrl} />
        )}
      </PrintArea>

      <AppointmentBookingModal
        open={bookingOpen}
        onClose={() => setBookingOpen(false)}
        businessId={businessId}
        businessName={card.business?.name || card.name || 'Business'}
      />
    </div>
  )
}
