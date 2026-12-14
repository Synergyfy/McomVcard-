import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

interface QrImageProps {
  value: string
  size?: number
  className?: string
  alt?: string
}

/**
 * Print-safe QR image.
 *
 * QRCodeBlock uses a canvas, which is fine on screen but less predictable in
 * print dialogs. This renders a data-URL <img> so it prints identically in
 * every browser.
 */
export default function QrImage({ value, size = 180, className = '', alt = 'QR code' }: QrImageProps) {
  const [src, setSrc] = useState('')

  useEffect(() => {
    if (!value) {
      setSrc('')
      return
    }
    let cancelled = false
    QRCode.toDataURL(value, { width: size, margin: 1, errorCorrectionLevel: 'H' })
      .then((url) => {
        if (!cancelled) setSrc(url)
      })
      .catch(() => {
        if (!cancelled) setSrc('')
      })
    return () => {
      cancelled = true
    }
  }, [value, size])

  if (!src) return <div className={`bg-gray-100 ${className}`} style={{ width: size, height: size }} />
  return <img src={src} alt={alt} className={className} style={{ width: size, height: size }} />
}
