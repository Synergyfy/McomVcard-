import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import { consumerService } from '../../services/consumer'
import { familyService, type FamilyCardMember } from '../../services/familyCards'
import { newIdempotencyKey } from '../../services/payments'
import type { ECardItem } from '../../types'
import BottomSheet from '../../components/business/primitives/BottomSheet'
import ErrorState from '../../components/common/ErrorState'

export default function ConsumerECardsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [ecards, setEcards] = useState<ECardItem[]>([])
  const [members, setMembers] = useState<FamilyCardMember[]>([])
  const [filter, setFilter] = useState<'ALL' | 'active' | 'assigned' | 'redeemed' | 'expired'>('ALL')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [attachTarget, setAttachTarget] = useState<ECardItem | null>(null)
  const [redeemTarget, setRedeemTarget] = useState<ECardItem | null>(null)
  const [redeemAmount, setRedeemAmount] = useState('')
  const [orderAmount, setOrderAmount] = useState('')
  const [claimCode, setClaimCode] = useState('')
  const [claiming, setClaiming] = useState(false)
  const claimToken = searchParams.get('claim')
  const autoClaimStarted = useRef(false)

  const loadData = () => {
    setLoading(true)
    setError(false)
    Promise.all([
      consumerService.getMyECards(),
      familyService.getMembers().catch(() => [] as FamilyCardMember[]),
    ])
      .then(([cards, fam]) => {
        setEcards(cards)
        setMembers(fam)
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    if (!claimToken || autoClaimStarted.current) return
    autoClaimStarted.current = true
    setClaiming(true)
    consumerService
      .claimECardByCode({ token: claimToken, idempotency_key: newIdempotencyKey() })
      .then(() => {
        toast.success('eCard claimed')
        const next = new URLSearchParams(searchParams)
        next.delete('claim')
        setSearchParams(next, { replace: true })
        loadData()
      })
      .catch((err: any) => {
        toast.error(err?.response?.data?.message || 'Could not claim this eCard')
      })
      .finally(() => setClaiming(false))
  }, [claimToken])

  const handleClaimByCode = async (e: React.FormEvent) => {
    e.preventDefault()
    const code = claimCode.trim()
    if (!code) {
      toast.error('Enter an eCard claim code')
      return
    }
    setClaiming(true)
    try {
      await consumerService.claimECardByCode({
        code,
        idempotency_key: newIdempotencyKey(),
      })
      toast.success('eCard claimed')
      setClaimCode('')
      loadData()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not claim this eCard')
    } finally {
      setClaiming(false)
    }
  }

  const memberBySubcardId = useMemo(() => {
    const map = new Map<string, FamilyCardMember>()
    members.forEach((m) => {
      if (m.id) map.set(m.id, m)
    })
    return map
  }, [members])

  const filtered = useMemo(() => {
    if (filter === 'ALL') return ecards
    const activeStatuses = new Set(['available', 'assigned', 'partially_redeemed', 'active'])
    return ecards.filter((ec) => {
      const status = String(ec.status || '').toLowerCase()
      if (filter === 'active') return activeStatuses.has(status)
      return status === filter
    })
  }, [ecards, filter])

  const handleAttach = async (ecard: ECardItem, childCardId: string) => {
    setBusyId(ecard.id)
    try {
      await consumerService.attachECardToSubcard(ecard.id, childCardId)
      toast.success('eCard attached to subcard')
      setAttachTarget(null)
      loadData()
    } catch {
      toast.error('Could not attach eCard to subcard')
    } finally {
      setBusyId(null)
    }
  }

  const handleDetach = async (ecard: ECardItem) => {
    setBusyId(ecard.id)
    try {
      await consumerService.detachECardFromSubcard(ecard.id)
      toast.success('eCard detached from subcard')
      loadData()
    } catch {
      toast.error('Could not detach eCard')
    } finally {
      setBusyId(null)
    }
  }

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!redeemTarget) return
    const parsedAmount = redeemAmount ? Number(redeemAmount) : undefined
    const parsedOrder = orderAmount ? Number(orderAmount) : undefined
    if (parsedAmount !== undefined && (!Number.isFinite(parsedAmount) || parsedAmount <= 0)) {
      toast.error('Enter a valid redeem amount')
      return
    }
    if (parsedOrder !== undefined && (!Number.isFinite(parsedOrder) || parsedOrder < 0)) {
      toast.error('Enter a valid order total')
      return
    }
    setBusyId(redeemTarget.id)
    try {
      const key = newIdempotencyKey()
      await consumerService.redeemECard(
        redeemTarget.id,
        {
          amount: parsedAmount,
          order_amount: parsedOrder,
          idempotency_key: key,
        },
        key,
      )
      toast.success('eCard redeemed')
      setRedeemTarget(null)
      setRedeemAmount('')
      setOrderAmount('')
      loadData()
    } catch {
      toast.error('Redemption failed — check minimum spend or eligibility rules')
    } finally {
      setBusyId(null)
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="w-8 h-8 border-2 border-accent-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Helmet><title>My eCards - Consumer - MCOM VCard</title></Helmet>
        <ErrorState title="Could not load eCards" message="Please try again in a moment." onRetry={loadData} />
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-8">
      <Helmet><title>My eCards - Consumer - MCOM VCard</title></Helmet>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 mb-1">
            <Link to="/c/wallet" className="hover:underline">My Wallet</Link>
            <span>/</span>
            <span>eCards</span>
          </div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">My eCards</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            Active gift balances, merchant rules, subcard attachments, and redemptions
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/c/family"
            className="inline-flex items-center px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            Manage Subcards
          </Link>
          <Link
            to="/c/actions"
            className="inline-flex items-center px-3.5 py-2 rounded-lg bg-accent-600 text-white text-xs font-semibold hover:bg-accent-700"
          >
            Verify / Redeem Code
          </Link>
        </div>
      </div>

      <section className="rounded-2xl border border-accent-100 dark:border-accent-500/20 bg-white dark:bg-gray-900 p-4">
        <h2 className="text-sm font-bold text-gray-900 dark:text-white">Claim an eCard</h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          Enter the claim code shared by a participating business.
        </p>
        <form onSubmit={handleClaimByCode} className="mt-3 flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={claimCode}
            onChange={(e) => setClaimCode(e.target.value)}
            placeholder="e.g. ECARD-AB12CD34EF"
            aria-label="eCard claim code"
            className="flex-1 px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white uppercase"
          />
          <button
            type="submit"
            disabled={claiming || !claimCode.trim()}
            className="px-4 py-2.5 rounded-xl bg-accent-600 text-white text-xs font-bold hover:bg-accent-700 disabled:opacity-50"
          >
            {claiming ? 'Claiming…' : 'Claim eCard'}
          </button>
        </form>
      </section>

      <div className="flex flex-wrap gap-2">
        {(['ALL', 'active', 'assigned', 'redeemed', 'expired'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
              filter === tab
                ? 'bg-accent-600 text-white'
                : 'bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-gray-600 dark:text-gray-300'
            }`}
          >
            {tab === 'ALL' ? `All (${ecards.length})` : tab}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-8 text-center">
          <p className="text-sm font-semibold text-gray-900 dark:text-white">No eCards match this filter</p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            eCards issued by participating businesses or attached to your account will appear here.
          </p>
          <Link
            to="/find-a-business"
            className="inline-flex items-center mt-4 px-4 py-2 rounded-lg bg-accent-600 text-white text-xs font-semibold hover:bg-accent-700"
          >
            Explore Participating Businesses
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((ec) => {
            const attachedMember = ec.assigned_child_card_id ? memberBySubcardId.get(ec.assigned_child_card_id) : undefined
            const statusKey = String(ec.status || '').toLowerCase()
            const isUsable = Number(ec.remaining_balance) > 0 && !['redeemed', 'cancelled', 'expired'].includes(statusKey)
            const canRedeem = isUsable
            const statusBadge =
              statusKey === 'cancelled'
                ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300'
                : statusKey === 'expired'
                  ? 'bg-gray-200 text-gray-700 dark:bg-gray-800 dark:text-gray-300'
                  : statusKey === 'redeemed'
                    ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                    : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
            const restrictions: string[] = []
            if (ec.allowed_business_ids?.length) restrictions.push(`${ec.allowed_business_ids.length} business(es)`)
            if (ec.allowed_product_ids?.length) restrictions.push(`${ec.allowed_product_ids.length} product(s)`)
            if (ec.allowed_location_ids?.length) restrictions.push(`${ec.allowed_location_ids.length} location(s)`)

            return (
              <div
                key={ec.id}
                className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-bold text-gray-900 dark:text-white">{ec.title}</h2>
                      <p className="text-xs font-mono text-gray-500 dark:text-gray-400 mt-0.5">{ec.code}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold uppercase ${statusBadge}`}>
                      {ec.status}
                    </span>
                  </div>

                  {ec.description && (
                    <p className="text-xs text-gray-600 dark:text-gray-300">{ec.description}</p>
                  )}

                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-gray-50 dark:bg-gray-800/60 p-3 text-center">
                    <div>
                      <p className="text-xs text-gray-500 dark:text-gray-400">Face Value</p>
                      <p className="text-sm font-bold text-gray-900 dark:text-white">
                        {ec.currency || 'GBP'} {Number(ec.value).toFixed(2)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 dark:text-gray-400">Remaining</p>
                      <p className={`text-sm font-bold ${isUsable ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-500 dark:text-gray-400'}`}>
                        {ec.currency || 'GBP'} {Number(ec.remaining_balance).toFixed(2)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 dark:text-gray-400">Min Spend</p>
                      <p className="text-sm font-bold text-gray-900 dark:text-white">
                        {Number(ec.minimum_spend) > 0 ? `${ec.currency || 'GBP'} ${Number(ec.minimum_spend).toFixed(2)}` : 'None'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-xs">
                    <span className={`px-2 py-0.5 rounded-full ${ec.allow_family_subcard ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300' : 'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400'}`}>
                      {ec.allow_family_subcard ? 'Family Eligible' : 'No Family Attach'}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full ${ec.allow_friend_subcard ? 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300' : 'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400'}`}>
                      {ec.allow_friend_subcard ? 'Friend Eligible' : 'No Friend Attach'}
                    </span>
                    {ec.expires_at && (
                      <span className="px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                        Expires {new Date(ec.expires_at).toLocaleDateString()}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Scope: {restrictions.length > 0 ? restrictions.join(' · ') : 'Valid across participating issuer catalog'}
                  </p>

                  {ec.assigned_child_card_id && (
                    <div className="rounded-lg bg-accent-50 dark:bg-accent-950/30 border border-accent-200 dark:border-accent-800 px-3 py-2 text-xs text-accent-800 dark:text-accent-200">
                      Attached to subcard:{' '}
                      <span className="font-semibold">
                        {attachedMember ? `${attachedMember.name} (${attachedMember.relationshipType})` : ec.assigned_child_card_id}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-100 dark:border-gray-800">
                  {ec.assigned_child_card_id ? (
                    <button
                      type="button"
                      disabled={busyId === ec.id}
                      onClick={() => handleDetach(ec)}
                      className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50"
                    >
                      Detach from Subcard
                    </button>
                  ) : (
                    isUsable &&
                    (ec.allow_family_subcard || ec.allow_friend_subcard) && (
                      <button
                        type="button"
                        disabled={busyId === ec.id || members.length === 0}
                        onClick={() => setAttachTarget(ec)}
                        className="px-3 py-1.5 rounded-lg border border-accent-200 dark:border-accent-800 bg-accent-50 dark:bg-accent-950/30 text-xs font-semibold text-accent-700 dark:text-accent-300 hover:bg-accent-100 disabled:opacity-50"
                      >
                        Attach to Subcard
                      </button>
                    )
                  )}
                  {canRedeem && (
                    <button
                      type="button"
                      disabled={busyId === ec.id}
                      onClick={() => {
                        setRedeemTarget(ec)
                        setRedeemAmount(String(ec.remaining_balance))
                        setOrderAmount(ec.minimum_spend > 0 ? String(ec.minimum_spend) : '')
                      }}
                      className="px-3 py-1.5 rounded-lg bg-accent-600 text-white text-xs font-semibold hover:bg-accent-700 disabled:opacity-50"
                    >
                      Redeem
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <BottomSheet
        open={Boolean(attachTarget)}
        onClose={() => setAttachTarget(null)}
        title="Attach eCard to Subcard"
      >
        {attachTarget && (
          <div className="space-y-2.5">
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {attachTarget.title} ({attachTarget.code})
            </p>
            {(() => {
              const eligibleMembers = members.filter(
                (m) =>
                  Boolean(m.id) &&
                  (m.relationshipType === 'FRIEND'
                    ? attachTarget.allow_friend_subcard
                    : attachTarget.allow_family_subcard),
              )
              if (eligibleMembers.length === 0) {
                return (
                  <p className="text-xs text-gray-500 dark:text-gray-400 py-2">
                    No eligible subcards available for this eCard. Add a Family or Friend subcard first.
                  </p>
                )
              }
              return eligibleMembers.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  disabled={busyId === attachTarget.id}
                  onClick={() => handleAttach(attachTarget, m.id)}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 text-left"
                >
                  <div>
                    <p className="text-sm font-semibold text-gray-900 dark:text-white">{m.name}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {m.relationshipType} · {m.relationship}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-accent-600 dark:text-accent-400">Attach</span>
                </button>
              ))
            })()}
          </div>
        )}
      </BottomSheet>

      <BottomSheet
        open={Boolean(redeemTarget)}
        onClose={() => setRedeemTarget(null)}
        title="Redeem eCard"
      >
        {redeemTarget && (
          <form onSubmit={handleRedeem} className="space-y-4">
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {redeemTarget.title} · Remaining {redeemTarget.currency || 'GBP'} {Number(redeemTarget.remaining_balance).toFixed(2)}
            </p>
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                Amount to Redeem ({redeemTarget.currency || 'GBP'})
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={Number(redeemTarget.remaining_balance)}
                value={redeemAmount}
                onChange={(e) => setRedeemAmount(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                Order Subtotal ({redeemTarget.currency || 'GBP'})
                {Number(redeemTarget.minimum_spend) > 0 ? ` — min ${Number(redeemTarget.minimum_spend).toFixed(2)}` : ' (optional)'}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={orderAmount}
                onChange={(e) => setOrderAmount(e.target.value)}
                required={Number(redeemTarget.minimum_spend) > 0}
                className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRedeemTarget(null)}
                className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === redeemTarget.id}
                className="px-4 py-2 rounded-lg bg-accent-600 text-white text-xs font-semibold hover:bg-accent-700 disabled:opacity-50"
              >
                {busyId === redeemTarget.id ? 'Redeeming...' : 'Confirm Redeem'}
              </button>
            </div>
          </form>
        )}
      </BottomSheet>
    </div>
  )
}
