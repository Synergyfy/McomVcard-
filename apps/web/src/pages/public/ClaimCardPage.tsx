import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import { useAuth } from '../../contexts/AuthContext'
import { consumerService } from '../../services/consumer'

interface IssuanceDetails {
  id: string
  email: string
  status: string
  expires_at: string
  can_claim: boolean
  business: { id: string; name: string; slug: string } | null
  template: { id: string; name: string } | null
}

export default function ClaimCardPage() {
  const { token = '' } = useParams()
  const navigate = useNavigate()
  const { isAuthenticated, user } = useAuth()
  const [details, setDetails] = useState<IssuanceDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [claiming, setClaiming] = useState(false)

  const redirect = `/claim-card/${token}`

  useEffect(() => {
    if (!isAuthenticated || !token) {
      setLoading(false)
      return
    }
    let cancelled = false
    consumerService
      .getCardIssuance(token)
      .then((value) => { if (!cancelled) setDetails(value as IssuanceDetails) })
      .catch((err: any) => {
        if (!cancelled) setError(err?.response?.data?.message || 'This card invitation is not available.')
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [isAuthenticated, token])

  const claim = async () => {
    if (!token || claiming) return
    setClaiming(true)
    try {
      const result = await consumerService.claimCardIssuance(token)
      toast.success('Consumer VCard claimed')
      navigate(`/c/${encodeURIComponent(result.card.slug)}`, { replace: true })
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not claim this card')
      setClaiming(false)
    }
  }

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-10">
      <Helmet><title>Claim your Consumer VCard - MCOMVCard</title></Helmet>
      <div className="w-full max-w-md rounded-3xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-6 sm:p-8 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-orange-500 text-white flex items-center justify-center">
          <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
          </svg>
        </div>
        <div>
          <h1 className="text-xl font-extrabold text-gray-900 dark:text-white">Claim your Consumer VCard</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            {details?.business?.name ? `${details.business.name} issued this card to you.` : 'A business issued this Consumer VCard to you.'}
          </p>
        </div>

        {!isAuthenticated ? (
          <>
            <p className="text-sm text-gray-600 dark:text-gray-300">
              Sign in with the MCOM account for the email this card was sent to.
            </p>
            <Link
              to={`/login?redirect=${encodeURIComponent(redirect)}`}
              className="inline-flex w-full items-center justify-center h-12 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold"
            >
              Sign in to claim
            </Link>
            <p className="text-xs text-gray-400">Signed in as a different email? Sign out and use the invited email.</p>
          </>
        ) : loading ? (
          <p className="text-sm text-gray-500 dark:text-gray-400">Checking your invitation…</p>
        ) : error ? (
          <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
        ) : details ? (
          <>
            <div className="rounded-2xl bg-gray-50 dark:bg-gray-800/60 p-4 text-left text-sm">
              <p className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">Issued to</p>
              <p className="font-semibold text-gray-900 dark:text-white break-all">{details.email}</p>
              {details.template?.name && (
                <>
                  <p className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400 mt-2">Card</p>
                  <p className="font-semibold text-gray-900 dark:text-white">{details.template.name}</p>
                </>
              )}
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
                Expires {new Date(details.expires_at).toLocaleDateString()}
              </p>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Signed in as {user?.email || 'your MCOM account'}
            </p>
            <button
              type="button"
              onClick={() => void claim()}
              disabled={claiming}
              className="w-full h-12 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold disabled:opacity-50"
            >
              {claiming ? 'Claiming…' : 'Claim my card'}
            </button>
          </>
        ) : (
          <p className="text-sm text-gray-500">This invitation is not available.</p>
        )}
      </div>
    </div>
  )
}
