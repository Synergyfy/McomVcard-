import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link, useParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useAuth } from '../../contexts/AuthContext'
import { consumerService, type FamilyInvitation } from '../../services/consumer'

export default function FamilyInvitationPage() {
  const { token = '' } = useParams()
  const { user, isLoading: authLoading } = useAuth()
  const [invitation, setInvitation] = useState<FamilyInvitation | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [accepting, setAccepting] = useState(false)
  const [accepted, setAccepted] = useState(false)

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      setLoading(false)
      return
    }

    let cancelled = false
    setLoading(true)
    setError('')

    consumerService.getFamilyInvitationByToken(token)
      .then((result) => {
        if (!cancelled) setInvitation(result)
      })
      .catch((err) => {
        if (!cancelled) setError(err?.response?.data?.message || 'This invitation is no longer available.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => { cancelled = true }
  }, [token, user, authLoading])

  const accept = async () => {
    setAccepting(true)
    try {
      await consumerService.acceptFamilyInvitation(token)
      setAccepted(true)
      toast.success('Invitation accepted')
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not accept this invitation.')
    } finally {
      setAccepting(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 flex items-center justify-center px-4 py-10">
      <Helmet><title>Family invitation - MCOM VCard</title></Helmet>
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl dark:bg-gray-900">
        <p className="text-[11px] font-bold uppercase tracking-widest text-accent-500">MCOM VCard</p>
        <h1 className="mt-1 text-2xl font-extrabold text-gray-900 dark:text-white">Family &amp; Friends invitation</h1>

        {authLoading || loading ? (
          <div className="flex justify-center py-12">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent-500 border-t-transparent" />
          </div>
        ) : !user ? (
          <div className="mt-6 space-y-4">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Sign in with the email address that received this invitation to accept it.
            </p>
            <Link
              to={`/login?redirect=${encodeURIComponent(`/family/invite/${token}`)}`}
              className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-accent-500 px-4 py-3 text-sm font-bold text-white"
            >
              Sign in to accept
            </Link>
          </div>
        ) : accepted ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl bg-emerald-50 px-4 py-4 text-sm text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
              Invitation accepted. The family member is now linked to your card.
            </div>
            <Link to="/c/family" className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-accent-500 px-4 py-3 text-sm font-bold text-white">
              Go to Family &amp; Friends
            </Link>
          </div>
        ) : error ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl bg-red-50 px-4 py-4 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-400">{error}</div>
            <Link to="/c/family" className="flex min-h-[48px] w-full items-center justify-center rounded-xl border border-gray-200 px-4 py-3 text-sm font-bold text-gray-700 dark:border-gray-700 dark:text-gray-200">
              Back to Family &amp; Friends
            </Link>
          </div>
        ) : invitation ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-gray-100 p-4 dark:border-gray-700">
              <p className="text-sm font-bold text-gray-900 dark:text-white">{invitation.inviter_name || 'A family member'} invited you</p>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                Join as <span className="font-semibold text-gray-700 dark:text-gray-200">{invitation.relationship}</span> ({invitation.kind}).
              </p>
              <p className="mt-2 text-xs text-gray-400">Invitation for {invitation.email}</p>
            </div>

            {invitation.can_accept ? (
              <button
                onClick={accept}
                disabled={accepting}
                className="min-h-[48px] w-full rounded-xl bg-accent-500 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"
              >
                {accepting ? 'Accepting…' : 'Accept invitation'}
              </button>
            ) : (
              <div className="rounded-2xl bg-amber-50 px-4 py-4 text-sm text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                You are signed in as {invitation.signed_in_email}. This invitation is for {invitation.email}. Sign in with that account to accept it.
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  )
}
