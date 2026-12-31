import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import api from '../../services/api'

interface QrResolvePayload {
  id: string
  card_id?: string
  business_id?: string | null
  title?: string | null
  destination_type: 'VCARD' | 'BUSINESS_PROFILE' | 'OFFER' | 'CAMPAIGN'
  destination: string
  active?: boolean
  status?: 'active' | 'inactive' | 'scheduled' | 'expired' | 'outside_schedule' | 'max_scans_reached'
  reason?: string | null
  content_payload?: Record<string, unknown>
  enable_social_share_on_scan?: boolean
  share_payload?: Record<string, unknown>
  active_from?: string | null
  active_until?: string | null
  max_scans?: number | null
}

function targetRouteFor(payload: QrResolvePayload): string | null {
  const destination = String(payload.destination || '').trim()
  switch (payload.destination_type) {
    case 'VCARD':
      return destination ? `/c/${encodeURIComponent(destination)}` : null
    case 'BUSINESS_PROFILE':
      return destination ? `/find-a-business/${encodeURIComponent(destination)}` : null
    case 'OFFER':
    case 'CAMPAIGN':
      return '/find-a-business'
    default:
      return null
  }
}

/**
 * Public QR resolver.
 *
 * Printed and on-screen QR codes point at /qr/:id on the public web origin.
 * Evaluates active schedule windows, scan caps, rich content payloads, and
 * optional social-share-on-scan prompts while preserving immediate redirect
 * compatibility for standard active QR destinations.
 */
export default function QRResolvePage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [error, setError] = useState(false)
  const [resolved, setResolved] = useState<QrResolvePayload | null>(null)
  const [sharedPlatform, setSharedPlatform] = useState<string | null>(null)

  useEffect(() => {
    if (!id) {
      setError(true)
      return
    }

    let cancelled = false
    api
      .get<QrResolvePayload | { data: QrResolvePayload }>(`/qr-codes/${encodeURIComponent(id)}/resolve`)
      .then((res) => {
        if (cancelled) return
        const raw = res.data as Record<string, unknown>
        const payload = (raw && typeof raw === 'object' && 'data' in raw ? raw.data : raw) as QrResolvePayload
        if (!payload || !payload.destination_type) {
          setError(true)
          return
        }

        // If inactive / scheduled / expired / outside schedule / max scans reached, show status UI.
        if (payload.active === false) {
          setResolved(payload)
          return
        }

        const hasRichContent = Boolean(payload.content_payload && Object.keys(payload.content_payload).length > 0)
        const needsSocialPrompt = Boolean(payload.enable_social_share_on_scan)

        if (!hasRichContent && !needsSocialPrompt) {
          const nextRoute = targetRouteFor(payload)
          if (nextRoute) {
            navigate(nextRoute, { replace: true })
            return
          }
          setError(true)
          return
        }

        setResolved(payload)
      })
      .catch(() => {
        if (!cancelled) setError(true)
      })

    return () => {
      cancelled = true
    }
  }, [id, navigate])

  const destinationRoute = resolved ? targetRouteFor(resolved) : null

  const handleSocialShare = async (platform: string) => {
    const shareTitle =
      String(resolved?.share_payload?.title || resolved?.content_payload?.title || resolved?.title || 'MCOM VCard')
    const shareText =
      String(resolved?.share_payload?.message || resolved?.content_payload?.summary || 'Check out this offer on MCOM VCard!')
    const shareUrl =
      (typeof resolved?.share_payload?.url === 'string' && resolved.share_payload.url.startsWith('http')
        ? resolved.share_payload.url
        : `${window.location.origin}${destinationRoute || `/qr/${encodeURIComponent(id || '')}`}`)

    try {
      await api.post('/shares', {
        card_id: resolved?.card_id,
        platform,
        metadata: { qr_id: id, title: shareTitle },
      }).catch(() => {})

      if (platform === 'native' && typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title: shareTitle, text: shareText, url: shareUrl })
      } else {
        await navigator.clipboard?.writeText(shareUrl)
      }
      setSharedPlatform(platform)
      toast.success('Shared!')
    } catch {
      // ignore user-cancelled native share
    }
  }

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-16">
      <Helmet>
        <title>{resolved?.title ? `${resolved.title} - MCOM VCard` : 'Opening card - MCOM VCard'}</title>
      </Helmet>
      <div className="w-full max-w-md rounded-3xl border border-gray-100 bg-white p-8 text-center shadow-sm dark:border-gray-800 dark:bg-gray-900">
        {error ? (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-500 dark:bg-red-500/10">
              <svg className="h-7 w-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 9v3m0 4h.01M4.93 19h14.14a2 2 0 001.73-3L13.73 4a2 2 0 00-3.46 0L3.2 16a2 2 0 001.73 3z" />
              </svg>
            </div>
            <h1 className="mt-5 text-xl font-extrabold text-gray-900 dark:text-white">This QR code is not active</h1>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
              It may have been disabled or removed. Ask the business for a fresh card or link.
            </p>
            <Link to="/" className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-gray-900 px-5 py-3 text-sm font-bold text-white dark:bg-white dark:text-gray-900">
              Go to MCOM VCard
            </Link>
          </>
        ) : resolved && resolved.active === false ? (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300">
              <svg className="h-7 w-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <span className="mt-4 inline-block px-3 py-1 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200 text-xs font-bold uppercase">
              {resolved.status?.replace(/_/g, ' ') || 'Unavailable'}
            </span>
            <h1 className="mt-3 text-xl font-extrabold text-gray-900 dark:text-white">
              {resolved.title || 'QR Code Currently Unavailable'}
            </h1>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
              {resolved.reason || 'This dynamic QR code is outside its active schedule or scan cap.'}
            </p>
            {(resolved.active_from || resolved.active_until) && (
              <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
                {resolved.active_from ? `Starts: ${new Date(resolved.active_from).toLocaleString()} ` : ''}
                {resolved.active_until ? `· Ends: ${new Date(resolved.active_until).toLocaleString()}` : ''}
              </p>
            )}
            <Link to="/find-a-business" className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-gray-900 px-5 py-3 text-sm font-bold text-white dark:bg-white dark:text-gray-900">
              Explore Participating Businesses
            </Link>
          </>
        ) : resolved ? (
          <div className="space-y-4 text-left">
            <div className="text-center">
              <span className="inline-block px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200 text-xs font-bold uppercase">
                Active QR Experience
              </span>
              <h1 className="mt-3 text-xl font-extrabold text-gray-900 dark:text-white">
                {String(resolved.content_payload?.title || resolved.title || 'MCOM VCard')}
              </h1>
              {Boolean(resolved.content_payload?.summary || resolved.content_payload?.description) && (
                <p className="mt-2 text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                  {String(resolved.content_payload?.summary || resolved.content_payload?.description)}
                </p>
              )}
              {Boolean(resolved.content_payload?.offer) && (
                <div className="mt-3 rounded-2xl bg-orange-50 dark:bg-orange-500/10 border border-orange-200 dark:border-orange-500/30 p-3 text-sm font-semibold text-orange-800 dark:text-orange-200">
                  {String(resolved.content_payload?.offer)}
                </div>
              )}
            </div>

            {resolved.enable_social_share_on_scan && (
              <div className="rounded-2xl border border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/50 p-4 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 text-center">
                  Share this experience
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'native', label: 'Share' },
                    { id: 'copy', label: 'Copy Link' },
                    { id: 'whatsapp', label: 'Social' },
                  ].map((btn) => (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => handleSocialShare(btn.id)}
                      className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-colors ${
                        sharedPlatform === btn.id
                          ? 'bg-emerald-700 text-white'
                          : 'bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800'
                      }`}
                    >
                      {sharedPlatform === btn.id ? 'Done!' : btn.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {destinationRoute && (
              <button
                type="button"
                onClick={() => navigate(destinationRoute)}
                className="w-full min-h-[46px] rounded-xl bg-orange-500 text-white text-sm font-bold hover:bg-orange-600 transition-colors"
              >
                Continue to {resolved.destination_type === 'BUSINESS_PROFILE' ? 'Business Profile' : 'Card'}
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-orange-500 border-t-transparent" />
            <p className="mt-5 text-sm font-semibold text-gray-600 dark:text-gray-300">Opening the card…</p>
          </>
        )}
      </div>
    </div>
  )
}
