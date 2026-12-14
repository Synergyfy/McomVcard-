import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import {
  consumerService,
  type ConsumerProfile,
  type RedeemVerifyResult,
} from '../../services/consumer'
import { newIdempotencyKey } from '../../services/payments'
import { publicCardUrl } from '../../services/publicUrls'
import type { ContactExchangeItem, ShareableContentItem } from '../../types'
import ErrorState from '../../components/common/ErrorState'

type ActionTab = 'share' | 'exchange' | 'redeem'

export default function ConsumerActionsPage() {
  const [tab, setTab] = useState<ActionTab>('share')
  const [profile, setProfile] = useState<ConsumerProfile | null>(null)
  const [shareables, setShareables] = useState<ShareableContentItem[]>([])
  const [exchanges, setExchanges] = useState<ContactExchangeItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  // Exchange state
  const [channel, setChannel] = useState<'qr' | 'link' | 'nfc' | 'code'>('code')
  const [acceptCode, setAcceptCode] = useState('')
  const [exchangeBusy, setExchangeBusy] = useState(false)

  // Redeem state
  const [redeemCode, setRedeemCode] = useState('')
  const [orderAmount, setOrderAmount] = useState('')
  const [verifyResult, setVerifyResult] = useState<RedeemVerifyResult | null>(null)
  const [redeemBusy, setRedeemBusy] = useState(false)

  const loadData = () => {
    setLoading(true)
    setError(false)
    Promise.all([
      consumerService.getProfile().catch(() => null),
      consumerService.listShareableContent().catch(() => [] as ShareableContentItem[]),
      consumerService.listExchanges().catch(() => [] as ContactExchangeItem[]),
    ])
      .then(([prof, shares, ex]) => {
        setProfile(prof)
        setShareables(shares)
        setExchanges(ex)
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadData()
  }, [])

  const cardUrl = profile?.cardId ? publicCardUrl(profile.cardId) : `${window.location.origin}/find-a-business`

  const handleShare = async (platform: string, item?: ShareableContentItem) => {
    const shareUrl = item?.target_url || cardUrl
    const shareTitle = item ? item.title : `${profile?.name || 'My'} MCOM VCard`

    if (platform === 'copy' && navigator.clipboard) {
      await navigator.clipboard.writeText(shareUrl).catch(() => {})
      toast.success('Link copied to clipboard')
    } else if (platform === 'webshare' && navigator.share) {
      await navigator.share({ title: shareTitle, url: shareUrl }).catch(() => {})
    } else if (platform === 'whatsapp') {
      window.open(`https://wa.me/?text=${encodeURIComponent(`${shareTitle} ${shareUrl}`)}`, '_blank', 'noopener,noreferrer')
    } else if (platform === 'x') {
      window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareTitle)}&url=${encodeURIComponent(shareUrl)}`, '_blank', 'noopener,noreferrer')
    } else if (platform === 'linkedin') {
      window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`, '_blank', 'noopener,noreferrer')
    }

    try {
      await consumerService.recordShare({
        card_id: item ? undefined : profile?.savedCards?.[0]?.id,
        shareable_content_id: item?.id,
        platform,
      })
      toast.success('Share recorded toward your progression')
    } catch {
      toast.error('Shared link, could not log share metric')
    }
  }

  const handleInitiateExchange = async () => {
    setExchangeBusy(true)
    try {
      const created = await consumerService.initiateExchange({
        initiator_card_id: profile?.savedCards?.[0]?.id,
        channel,
        ttl_minutes: 30,
      })
      setExchanges((prev) => [created, ...prev])
      toast.success(`Exchange code created: ${created.exchange_code}`)
    } catch {
      toast.error('Could not initiate contact exchange')
    } finally {
      setExchangeBusy(false)
    }
  }

  const handleAcceptExchange = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!acceptCode.trim()) return
    setExchangeBusy(true)
    try {
      const updated = await consumerService.acceptExchange({
        exchange_code: acceptCode.trim(),
        recipient_card_id: profile?.savedCards?.[0]?.id,
      })
      setExchanges((prev) => [updated, ...prev.filter((x) => x.id !== updated.id)])
      setAcceptCode('')
      toast.success('Contact exchange completed!')
    } catch {
      toast.error('Invalid or expired exchange code')
    } finally {
      setExchangeBusy(false)
    }
  }

  const handleCancelExchange = async (id: string) => {
    setExchangeBusy(true)
    try {
      await consumerService.cancelExchange(id)
      setExchanges((prev) => prev.filter((x) => x.id !== id))
      toast.success('Exchange cancelled')
    } catch {
      toast.error('Could not cancel exchange')
    } finally {
      setExchangeBusy(false)
    }
  }

  const handleVerifyRedeem = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!redeemCode.trim()) return
    setRedeemBusy(true)
    setVerifyResult(null)
    try {
      const res = await consumerService.verifyRedeem({
        code: redeemCode.trim(),
        order_amount: orderAmount ? Number(orderAmount) : undefined,
      })
      setVerifyResult(res)
      if (!res.valid) {
        toast.error(res.reason || 'Code is not eligible')
      }
    } catch {
      toast.error('Could not verify code')
    } finally {
      setRedeemBusy(false)
    }
  }

  const handleConfirmRedeem = async () => {
    if (!redeemCode.trim()) return
    setRedeemBusy(true)
    try {
      const key = newIdempotencyKey()
      await consumerService.confirmRedeem(
        {
          code: redeemCode.trim(),
          order_amount: orderAmount ? Number(orderAmount) : undefined,
          idempotency_key: key,
        },
        key,
      )
      toast.success('Redemption confirmed!')
      setRedeemCode('')
      setOrderAmount('')
      setVerifyResult(null)
    } catch {
      toast.error('Could not confirm redemption')
    } finally {
      setRedeemBusy(false)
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
        <Helmet><title>Share, Exchange & Redeem - Consumer - MCOM VCard</title></Helmet>
        <ErrorState title="Could not load consumer actions" message="Please try again." onRetry={loadData} />
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-8">
      <Helmet><title>Share, Exchange & Redeem - Consumer - MCOM VCard</title></Helmet>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 mb-1">
            <Link to="/c/vcard" className="hover:underline">My VCard</Link>
            <span>/</span>
            <span>Actions</span>
          </div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">Share, Exchange & Redeem</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            Every action calls live server workflows and counts toward your membership progress
          </p>
        </div>
        <Link
          to="/c/progress"
          className="inline-flex items-center px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
        >
          View Level Progress
        </Link>
      </div>

      <div className="flex gap-2">
        {([
          { id: 'share', label: 'Share Content & Card' },
          { id: 'exchange', label: 'Contact Exchange' },
          { id: 'redeem', label: 'Verify & Redeem' },
        ] as const).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              tab === item.id
                ? 'bg-accent-600 text-white'
                : 'bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'share' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-5 space-y-3">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Share Your VCard</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 break-all">{cardUrl}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => handleShare('copy')} className="px-3 py-1.5 rounded-lg bg-accent-600 text-white text-xs font-semibold hover:bg-accent-700">
                Copy Link
              </button>
              <button type="button" onClick={() => handleShare('whatsapp')} className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200">
                WhatsApp
              </button>
              <button type="button" onClick={() => handleShare('x')} className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200">
                X / Twitter
              </button>
              <button type="button" onClick={() => handleShare('linkedin')} className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200">
                LinkedIn
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-5 space-y-3">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Local & Business Shareable Stories</h2>
            {shareables.length === 0 ? (
              <p className="text-xs text-gray-500 dark:text-gray-400">No active shareable stories or offers right now.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {shareables.map((item) => (
                  <div key={item.id} className="rounded-xl border border-gray-100 dark:border-gray-800 p-3.5 flex flex-col justify-between gap-2">
                    <div>
                      <span className="inline-block px-2 py-0.5 rounded-full text-xs font-semibold uppercase bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300">
                        {item.content_type.replace('_', ' ')}
                      </span>
                      <h3 className="text-sm font-semibold text-gray-900 dark:text-white mt-1">{item.title}</h3>
                      {item.summary && <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{item.summary}</p>}
                    </div>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleShare('copy', item)}
                        className="px-3 py-1 rounded-lg bg-accent-600 text-white text-xs font-semibold hover:bg-accent-700"
                      >
                        Share & Record
                      </button>
                      <button
                        type="button"
                        onClick={() => handleShare('whatsapp', item)}
                        className="px-3 py-1 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200"
                      >
                        WhatsApp
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'exchange' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-5 space-y-4">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Start New Exchange</h2>
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Channel</label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as 'qr' | 'link' | 'nfc' | 'code')}
                className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
              >
                <option value="code">One-time Code</option>
                <option value="qr">QR Scan</option>
                <option value="link">Direct Link</option>
                <option value="nfc">NFC Tap</option>
              </select>
            </div>
            <button
              type="button"
              disabled={exchangeBusy}
              onClick={handleInitiateExchange}
              className="px-4 py-2 rounded-lg bg-accent-600 text-white text-xs font-semibold hover:bg-accent-700 disabled:opacity-50"
            >
              Generate Exchange Code
            </button>

            <form onSubmit={handleAcceptExchange} className="pt-4 border-t border-gray-100 dark:border-gray-800 space-y-3">
              <h3 className="text-xs font-bold text-gray-900 dark:text-white">Accept Someone&apos;s Exchange Code</h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={acceptCode}
                  onChange={(e) => setAcceptCode(e.target.value)}
                  placeholder="Enter exchange code"
                  className="flex-1 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={exchangeBusy || !acceptCode.trim()}
                  className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50"
                >
                  Accept
                </button>
              </div>
            </form>
          </div>

          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-5 space-y-3">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Recent Exchanges</h2>
            {exchanges.length === 0 ? (
              <p className="text-xs text-gray-500 dark:text-gray-400">No contact exchanges yet.</p>
            ) : (
              <div className="space-y-2.5">
                {exchanges.map((ex) => (
                  <div key={ex.id} className="rounded-xl border border-gray-100 dark:border-gray-800 p-3 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-mono font-bold text-gray-900 dark:text-white">{ex.exchange_code}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {ex.channel.toUpperCase()} · {ex.status} · expires {new Date(ex.expires_at).toLocaleTimeString()}
                      </p>
                    </div>
                    {ex.status === 'pending' && (
                      <button
                        type="button"
                        disabled={exchangeBusy}
                        onClick={() => handleCancelExchange(ex.id)}
                        className="px-2.5 py-1 rounded-lg border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'redeem' && (
        <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-5 max-w-xl space-y-4">
          <h2 className="text-sm font-bold text-gray-900 dark:text-white">Verify & Redeem eCard or Coupon Code</h2>
          <form onSubmit={handleVerifyRedeem} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Code</label>
              <input
                type="text"
                value={redeemCode}
                onChange={(e) => setRedeemCode(e.target.value)}
                placeholder="e.g. EC-XXXX or COUPON-123"
                required
                className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Order Total (optional)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={orderAmount}
                onChange={(e) => setOrderAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={redeemBusy}
              className="px-4 py-2 rounded-lg bg-accent-600 text-white text-xs font-semibold hover:bg-accent-700 disabled:opacity-50"
            >
              {redeemBusy ? 'Checking...' : 'Verify Eligibility'}
            </button>
          </form>

          {verifyResult && (
            <div className={`rounded-xl border p-4 space-y-2 ${
              verifyResult.valid
                ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/20'
                : 'border-red-200 bg-red-50/60 dark:border-red-800 dark:bg-red-950/20'
            }`}>
              <p className="text-xs font-bold text-gray-900 dark:text-white">
                {verifyResult.valid ? 'Eligible for Redemption' : 'Not Eligible'}
              </p>
              {verifyResult.title && <p className="text-xs text-gray-700 dark:text-gray-300">{verifyResult.title}</p>}
              {verifyResult.remaining_balance !== undefined && (
                <p className="text-xs text-gray-700 dark:text-gray-300">
                  Remaining Balance: {Number(verifyResult.remaining_balance).toFixed(2)}
                </p>
              )}
              {verifyResult.reason && <p className="text-xs text-red-700 dark:text-red-300">{verifyResult.reason}</p>}
              {verifyResult.valid && (
                <button
                  type="button"
                  disabled={redeemBusy}
                  onClick={handleConfirmRedeem}
                  className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50"
                >
                  Confirm Redemption
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
