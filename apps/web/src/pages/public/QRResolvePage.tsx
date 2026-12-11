import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import api from '../../services/api'

/**
 * Public QR resolver.
 *
 * Printed and on-screen QR codes point at /qr/:id on the public web origin.
 * This page asks the API where the QR currently routes and forwards the
 * visitor. Keeping the QR URL stable is what makes it "dynamic".
 */
export default function QRResolvePage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!id) {
      setError(true)
      return
    }

    let cancelled = false
    api
      .get<{
        destination_type: 'VCARD' | 'BUSINESS_PROFILE' | 'OFFER' | 'CAMPAIGN'
        destination: string
      }>(`/qr-codes/${encodeURIComponent(id)}/resolve`)
      .then((res) => {
        if (cancelled) return
        const payload = res.data
        const destination = String(payload?.destination || '').trim()

        switch (payload?.destination_type) {
          case 'VCARD':
            if (destination) {
              navigate(`/c/${encodeURIComponent(destination)}`, { replace: true })
              return
            }
            break
          case 'BUSINESS_PROFILE':
            if (destination) {
              navigate(`/find-a-business/${encodeURIComponent(destination)}`, { replace: true })
              return
            }
            break
          case 'OFFER':
          case 'CAMPAIGN':
            navigate('/find-a-business', { replace: true })
            return
        }

        setError(true)
      })
      .catch(() => {
        if (!cancelled) setError(true)
      })

    return () => {
      cancelled = true
    }
  }, [id, navigate])

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-16">
      <Helmet>
        <title>Opening card - MCOM VCard</title>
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
            <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
              It may have been disabled or removed. Ask the business for a fresh card or link.
            </p>
            <Link to="/" className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-gray-900 px-5 py-3 text-sm font-bold text-white dark:bg-white dark:text-gray-900">
              Go to MCOM VCard
            </Link>
          </>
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
