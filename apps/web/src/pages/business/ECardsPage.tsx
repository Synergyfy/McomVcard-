import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import {
  businessService,
  type Business,
  type ECardVerification,
} from '../../services/businessApi'
import type { ECardItem } from '../../types'
import { newIdempotencyKey } from '../../services/payments'
import BottomSheet from '../../components/business/primitives/BottomSheet'
import PageHeader from '../../components/business/primitives/PageHeader'
import { useCapabilities } from '../../hooks/useCapabilities'

interface ProductOption {
  id: string
  name?: string
  title?: string
}

export default function BusinessECardsPage() {
  const { can, limit } = useCapabilities()
  const [ecards, setEcards] = useState<ECardItem[]>([])
  const [business, setBusiness] = useState<Business | null>(null)
  const [products, setProducts] = useState<ProductOption[]>([])
  const [loading, setLoading] = useState(true)
  const [createOpen, setCreateOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [txTarget, setTxTarget] = useState<ECardItem | null>(null)
  const [transactions, setTransactions] = useState<unknown[]>([])

  // Form fields
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [code, setCode] = useState('')
  const [value, setValue] = useState('25')
  const [currency, setCurrency] = useState('GBP')
  const [minimumSpend, setMinimumSpend] = useState('0')
  const [validFrom, setValidFrom] = useState('')
  const [expiresAt, setExpiresAt] = useState('')
  const [assignedUserId, setAssignedUserId] = useState('')
  const [recipientEmail, setRecipientEmail] = useState('')
  const [openClaim, setOpenClaim] = useState(false)
  const [restrictToThisBusiness, setRestrictToThisBusiness] = useState(true)
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([])
  const [selectedLocationIds, setSelectedLocationIds] = useState<string[]>([])
  const [allowFamily, setAllowFamily] = useState(true)
  const [allowFriend, setAllowFriend] = useState(false)

  // Counter redemption
  const [redeemCode, setRedeemCode] = useState('')
  const [redeemOrderAmount, setRedeemOrderAmount] = useState('')
  const [redeemAmount, setRedeemAmount] = useState('')
  const [redeemProductId, setRedeemProductId] = useState('')
  const [redeemLocationId, setRedeemLocationId] = useState('')
  const [redeemVerification, setRedeemVerification] = useState<ECardVerification | null>(null)
  const [verifying, setVerifying] = useState(false)
  const [confirmingRedeem, setConfirmingRedeem] = useState(false)

  const loadData = async () => {
    setLoading(true)
    try {
      const businesses = await businessService.getMyBusinesses()
      const biz = businesses[0] ? await businessService.getBusiness(businesses[0].id) : null
      setBusiness(biz)
      const [cards, prods] = await Promise.all([
        businessService.listECards(biz ? { business_id: biz.id } : undefined),
        biz ? businessService.getProducts(biz.id) : Promise.resolve([]),
      ])
      setEcards(cards)
      setProducts(Array.isArray(prods) ? (prods as ProductOption[]) : [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    const numValue = Number(value)
    const numMinSpend = Number(minimumSpend || '0')
    if (!title.trim()) {
      toast.error('Enter an eCard title')
      return
    }
    if (!Number.isFinite(numValue) || numValue <= 0) {
      toast.error('Face value must be greater than 0')
      return
    }
    if (!Number.isFinite(numMinSpend) || numMinSpend < 0) {
      toast.error('Minimum spend cannot be negative')
      return
    }
    if (recipientEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail.trim())) {
      toast.error('Enter a valid recipient email')
      return
    }

    setSaving(true)
    try {
      const created = await businessService.createECard({
        business_id: business?.id,
        assigned_to_user_id: assignedUserId.trim() || undefined,
        recipient_email: recipientEmail.trim() || undefined,
        open_claim: openClaim || undefined,
        code: code.trim() || undefined,
        title: title.trim(),
        description: description.trim() || undefined,
        value: numValue,
        currency,
        minimum_spend: numMinSpend,
        valid_from: validFrom ? new Date(validFrom).toISOString() : undefined,
        expires_at: expiresAt ? new Date(expiresAt).toISOString() : undefined,
        allowed_business_ids: restrictToThisBusiness && business?.id ? [business.id] : [],
        allowed_product_ids: selectedProductIds,
        allowed_location_ids: selectedLocationIds,
        allow_family_subcard: allowFamily,
        allow_friend_subcard: allowFriend,
      })
      if (!created) {
        toast.error('Could not issue eCard')
        return
      }
      toast.success(`Issued eCard ${created.code}`)
      setCreateOpen(false)
      setTitle('')
      setDescription('')
      setCode('')
      setValue('25')
      setMinimumSpend('0')
      setValidFrom('')
      setExpiresAt('')
      setAssignedUserId('')
      setRecipientEmail('')
      setOpenClaim(false)
      setSelectedProductIds([])
      setSelectedLocationIds([])
      loadData()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to issue eCard — check the recipient and field values')
    } finally {
      setSaving(false)
    }
  }

  const handleCancel = async (ec: ECardItem) => {
    try {
      const updated = await businessService.cancelECard(ec.id)
      if (updated) {
        setEcards((prev) => prev.map((x) => (x.id === ec.id ? updated : x)))
        toast.success('eCard cancelled')
      }
    } catch {
      toast.error('Could not cancel eCard')
    }
  }

  const openTransactions = async (ec: ECardItem) => {
    setTxTarget(ec)
    const txs = await businessService.getECardTransactions(ec.id)
    setTransactions(txs)
  }

  const toggleSelection = (list: string[], setList: (next: string[]) => void, id: string) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id])
  }

  const eCardsEnabled = can('eCards')
  const maxIssued = limit('maxECardsIssued')
  const maxValue = limit('maxECardValue')
  const liveECards = ecards.filter((ec) => !['REDEEMED', 'EXPIRED', 'CANCELLED'].includes(String(ec.status || '').toUpperCase())).length

  const copyClaimLink = async (ec: ECardItem) => {
    const link = ec.claim_url || (await businessService.getECardClaimLink(ec.id))?.claim_url
    if (!link) {
      toast.error('No claim link is available for this eCard')
      return
    }
    try {
      await navigator.clipboard.writeText(link)
      toast.success('Claim link copied')
    } catch {
      toast.error('Could not copy claim link')
    }
  }

  const verifyRedemption = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!business?.id || !redeemCode.trim()) {
      toast.error('Enter the eCard code')
      return
    }
    setVerifying(true)
    setRedeemVerification(null)
    try {
      const result = await businessService.verifyECard({
        code: redeemCode.trim(),
        business_id: business.id,
        order_amount: redeemOrderAmount ? Number(redeemOrderAmount) : undefined,
        product_id: redeemProductId || undefined,
        location_id: redeemLocationId || undefined,
      })
      setRedeemVerification(result)
      if (result.eligible) {
        setRedeemAmount(result.eCard.remaining_balance.toFixed(2))
      }
      if (!result.eligible) {
        toast.error(result.reason || 'This eCard is not eligible')
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not verify this eCard')
    } finally {
      setVerifying(false)
    }
  }

  const confirmRedemption = async () => {
    if (!business?.id || !redeemVerification?.eligible) return
    setConfirmingRedeem(true)
    try {
      await businessService.redeemECardByCode({
        code: redeemVerification.eCard.code,
        business_id: business.id,
        amount: redeemAmount ? Number(redeemAmount) : undefined,
        order_amount: redeemOrderAmount ? Number(redeemOrderAmount) : undefined,
        product_id: redeemProductId || undefined,
        location_id: redeemLocationId || undefined,
        idempotency_key: newIdempotencyKey(),
      })
      toast.success('eCard redeemed')
      setRedeemCode('')
      setRedeemAmount('')
      setRedeemOrderAmount('')
      setRedeemProductId('')
      setRedeemLocationId('')
      setRedeemVerification(null)
      loadData()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Redemption failed')
    } finally {
      setConfirmingRedeem(false)
    }
  }

  return (
    <div className="space-y-6">
      <Helmet><title>eCards &amp; Rules - Business - MCOMVCard</title></Helmet>

      <PageHeader
        title="eCards & Redemption Rules"
        subtitle="Issue digital value eCards with expiry dates, minimum spend, and Family/Friend subcard eligibility"
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              to="/b/rewards"
              className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200"
            >
              Back to Rewards
            </Link>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              disabled={!eCardsEnabled}
              className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600 disabled:opacity-50"
            >
              + Issue eCard
            </button>
          </div>
        }
      />

      {!eCardsEnabled && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 p-4 text-xs text-amber-800 dark:text-amber-200">
          eCards are not included in your current business plan. Upgrade your plan to issue value eCards.
        </div>
      )}

      {(maxIssued !== null || maxValue !== null) && (
        <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-4 text-xs text-gray-600 dark:text-gray-300 flex flex-wrap gap-4">
          {maxIssued !== null && <span>Live eCards: <strong>{liveECards} / {maxIssued}</strong></span>}
          {maxValue !== null && <span>Max face value: <strong>{currency} {maxValue.toFixed(2)}</strong></span>}
        </div>
      )}

      {business?.id && (
        <section className="rounded-2xl border border-emerald-100 dark:border-emerald-500/20 bg-white dark:bg-gray-900 p-5 space-y-3">
          <div>
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Redeem an eCard at the counter</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Verify the consumer&apos;s code and record the redemption against this business.
            </p>
          </div>
          <form onSubmit={verifyRedemption} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">eCard code</label>
              <input
                value={redeemCode}
                onChange={(e) => setRedeemCode(e.target.value)}
                placeholder="ECARD-..."
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Order total</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={redeemOrderAmount}
                onChange={(e) => setRedeemOrderAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
              />
            </div>
            {products.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Product (optional)</label>
                <select
                  value={redeemProductId}
                  onChange={(e) => setRedeemProductId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                >
                  <option value="">Any product</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.name || p.title || p.id}</option>
                  ))}
                </select>
              </div>
            )}
            {business.locations && business.locations.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Location (optional)</label>
                <select
                  value={redeemLocationId}
                  onChange={(e) => setRedeemLocationId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                >
                  <option value="">Any location</option>
                  {business.locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {[loc.address, loc.city].filter(Boolean).join(', ') || loc.id}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex items-end">
              <button
                type="submit"
                disabled={verifying || !redeemCode.trim()}
                className="w-full px-4 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-50"
              >
                {verifying ? 'Verifying…' : 'Verify eCard'}
              </button>
            </div>
          </form>

          {redeemVerification && (
            <div className={`rounded-xl border p-4 text-xs ${
              redeemVerification.eligible
                ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10'
                : 'border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10'
            }`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-gray-900 dark:text-white">{redeemVerification.eCard.title}</p>
                  <p className="font-mono text-gray-500">{redeemVerification.eCard.code}</p>
                  {redeemVerification.holder && (
                    <p className="text-gray-600 dark:text-gray-300">Holder: {redeemVerification.holder.name} ({redeemVerification.holder.email})</p>
                  )}
                </div>
                <p className="text-lg font-extrabold text-gray-900 dark:text-white">
                  {redeemVerification.eCard.currency} {redeemVerification.eCard.remaining_balance.toFixed(2)}
                </p>
              </div>
              {redeemVerification.eligible ? (
                <div className="mt-3 flex flex-col sm:flex-row sm:items-end gap-2">
                  <div className="sm:w-40">
                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Amount to redeem</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      max={redeemVerification.eCard.remaining_balance}
                      value={redeemAmount}
                      onChange={(e) => setRedeemAmount(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void confirmRedemption()}
                    disabled={confirmingRedeem}
                    className="px-4 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-50"
                  >
                    {confirmingRedeem ? 'Redeeming…' : 'Confirm redemption'}
                  </button>
                </div>
              ) : (
                <p className="mt-2 font-semibold text-red-700 dark:text-red-300">{redeemVerification.reason}</p>
              )}
            </div>
          )}
        </section>
      )}

      {loading ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-10 text-center text-sm text-gray-400">
          Loading issued eCards...
        </div>
      ) : ecards.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-gray-900 dark:text-white">No eCards issued yet</p>
          <p className="text-xs text-gray-500 dark:text-gray-400 max-w-md mx-auto">
            Create an eCard with a face value, optional product/location scope, minimum spend, and Family or Friend subcard attachment rules.
          </p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600"
          >
            Issue First eCard
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ecards.map((ec) => (
            <div
              key={ec.id}
              className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-gray-900 dark:text-white">{ec.title}</h2>
                    <p className="text-xs font-mono text-gray-500 dark:text-gray-400">{ec.code}</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-xs font-semibold uppercase bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                    {ec.status}
                  </span>
                </div>

                {ec.description && <p className="text-xs text-gray-600 dark:text-gray-300">{ec.description}</p>}
                {ec.recipient_email && (
                  <p className="text-xs text-gray-600 dark:text-gray-300">
                    Recipient: <span className="font-semibold">{ec.recipient_email}</span>
                  </p>
                )}
                {ec.status === 'AVAILABLE' && ec.claim_url && (
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    Waiting to be claimed — share the claim link with the recipient.
                  </p>
                )}
                {ec.claimed_at && (
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Claimed {new Date(ec.claimed_at).toLocaleDateString()}
                  </p>
                )}

                <div className="grid grid-cols-3 gap-2 rounded-xl bg-gray-50 dark:bg-gray-700/40 p-2.5 text-center">
                  <div>
                    <p className="text-xs text-gray-400">Face Value</p>
                    <p className="text-xs font-bold text-gray-900 dark:text-white">{ec.currency} {Number(ec.value).toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400">Remaining</p>
                    <p className="text-xs font-bold text-emerald-600">{ec.currency} {Number(ec.remaining_balance).toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400">Min Spend</p>
                    <p className="text-xs font-bold text-gray-900 dark:text-white">
                      {Number(ec.minimum_spend) > 0 ? `${ec.currency} ${Number(ec.minimum_spend).toFixed(2)}` : 'None'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 text-xs">
                  <span className="px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200">
                    Family subcards: {ec.allow_family_subcard ? 'Allowed' : 'Blocked'}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200">
                    Friend subcards: {ec.allow_friend_subcard ? 'Allowed' : 'Blocked'}
                  </span>
                  {ec.expires_at && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
                      Expires {new Date(ec.expires_at).toLocaleDateString()}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-100 dark:border-gray-700">
                <button
                  type="button"
                  onClick={() => openTransactions(ec)}
                  className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-semibold text-gray-700 dark:text-gray-200"
                >
                  Ledger
                </button>
                {(ec.status === 'AVAILABLE' || Boolean(ec.recipient_email)) && (
                  <button
                    type="button"
                    onClick={() => void copyClaimLink(ec)}
                    className="px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-700 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-500/10"
                  >
                    Copy Claim Link
                  </button>
                )}
                {ec.status !== 'cancelled' && ec.status !== 'redeemed' && (
                  <button
                    type="button"
                    onClick={() => handleCancel(ec)}
                    className="px-3 py-1.5 rounded-lg border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50"
                  >
                    Cancel eCard
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <BottomSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Issue New eCard"
      >
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
          Set value, validity dates, product/location restrictions, and subcard eligibility
        </p>
        <form onSubmit={handleCreate} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="e.g. £25 Coffee & Pastry eCard"
                className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Custom Code (optional)</label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Auto-generated if empty"
                className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Description (optional)</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Face Value</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Min Spend</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={minimumSpend}
                onChange={(e) => setMinimumSpend(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
              >
                <option value="GBP">GBP</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Valid From</label>
              <input
                type="date"
                value={validFrom}
                onChange={(e) => setValidFrom(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Expires At</label>
              <input
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
              />
            </div>
          </div>

          <div className="rounded-xl border border-gray-100 dark:border-gray-700 p-3 space-y-3">
            <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">Recipient</p>
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                Consumer email
              </label>
              <input
                type="email"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="customer@email.com"
                className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
              />
              <p className="text-xs text-gray-400 mt-1">
                If the email belongs to a consumer, the eCard is assigned to their wallet. Otherwise they receive a claim link.
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300">
              <input
                type="checkbox"
                checked={openClaim}
                onChange={(e) => setOpenClaim(e.target.checked)}
                className="rounded border-gray-300 text-orange-500"
              />
              Open claim — anyone with the claim link can claim this eCard
            </label>
            <details className="text-xs text-gray-500 dark:text-gray-400">
              <summary className="cursor-pointer font-medium">Advanced: assign by user ID</summary>
              <input
                type="text"
                value={assignedUserId}
                onChange={(e) => setAssignedUserId(e.target.value)}
                placeholder="Consumer user UUID"
                className="mt-2 w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
              />
            </details>
          </div>

          <div className="rounded-xl border border-gray-100 dark:border-gray-700 p-3 space-y-2">
            <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">Scope &amp; Subcard Rules</p>
            <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300">
              <input
                type="checkbox"
                checked={restrictToThisBusiness}
                onChange={(e) => setRestrictToThisBusiness(e.target.checked)}
                className="rounded border-gray-300 text-orange-500"
              />
              Restrict redemption to {business?.name || 'this business'}
            </label>
            <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300">
              <input
                type="checkbox"
                checked={allowFamily}
                onChange={(e) => setAllowFamily(e.target.checked)}
                className="rounded border-gray-300 text-orange-500"
              />
              Allow attachment to Family subcards
            </label>
            <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300">
              <input
                type="checkbox"
                checked={allowFriend}
                onChange={(e) => setAllowFriend(e.target.checked)}
                className="rounded border-gray-300 text-orange-500"
              />
              Allow attachment to Friend subcards
            </label>
          </div>

          {products.length > 0 && (
            <div className="rounded-xl border border-gray-100 dark:border-gray-700 p-3 space-y-2">
              <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">Restrict to Specific Products (optional)</p>
              <div className="flex flex-wrap gap-1.5">
                {products.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleSelection(selectedProductIds, setSelectedProductIds, p.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                      selectedProductIds.includes(p.id)
                        ? 'bg-orange-500 text-white'
                        : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200'
                    }`}
                  >
                    {p.name || p.title || p.id}
                  </button>
                ))}
              </div>
            </div>
          )}

          {business?.locations && business.locations.length > 0 && (
            <div className="rounded-xl border border-gray-100 dark:border-gray-700 p-3 space-y-2">
              <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">Restrict to Specific Locations (optional)</p>
              <div className="flex flex-wrap gap-1.5">
                {business.locations.map((loc) => (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => toggleSelection(selectedLocationIds, setSelectedLocationIds, loc.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                      selectedLocationIds.includes(loc.id)
                        ? 'bg-orange-500 text-white'
                        : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200'
                    }`}
                  >
                    {[loc.address, loc.city].filter(Boolean).join(', ') || loc.id}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600 disabled:opacity-50"
            >
              {saving ? 'Issuing...' : 'Issue eCard'}
            </button>
          </div>
        </form>
      </BottomSheet>

      <BottomSheet
        open={Boolean(txTarget)}
        onClose={() => setTxTarget(null)}
        title="eCard Transaction Ledger"
      >
        {txTarget && (
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
            {txTarget.title} ({txTarget.code})
          </p>
        )}
        {transactions.length === 0 ? (
          <p className="text-xs text-gray-500 dark:text-gray-400 py-2">No transactions recorded on this eCard yet.</p>
        ) : (
          <div className="space-y-2">
            {transactions.map((raw, idx) => {
              const t = raw as Record<string, unknown>
              return (
                <div key={String(t.id ?? idx)} className="rounded-xl border border-gray-100 dark:border-gray-700 p-3 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-gray-900 dark:text-white">{String(t.type ?? t.action ?? 'Redemption')}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {t.created_at ? new Date(String(t.created_at)).toLocaleString() : ''}
                    </p>
                  </div>
                  <span className="font-bold text-gray-900 dark:text-white">
                    {t.amount !== undefined ? `${Number(t.amount).toFixed(2)}` : ''}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </BottomSheet>
    </div>
  )
}
