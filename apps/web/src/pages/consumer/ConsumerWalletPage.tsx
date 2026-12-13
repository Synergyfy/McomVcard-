import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import {
  consumerService,
  type ConsumerWallet,
  type ConsumerWalletECard,
  type ConsumerProgressionSummary,
  type ExchangeItem,
  type NearbyOffer,
  type ConsumerWishItem,
} from '../../services/consumer'
import BottomSheet from '../../components/business/primitives/BottomSheet'
import FundCardSheet from '../../components/consumer/wallet/FundCardSheet'
import ComingSoonSection from '../../components/common/ComingSoonSection'
import ErrorState from '../../components/common/ErrorState'
import { newIdempotencyKey, paymentsService, type WalletSummary } from '../../services/payments'
import { useAuth } from '../../contexts/AuthContext'

type WalletKey = 'giftCards' | 'vouchers' | 'coupons' | 'deals' | 'cashback' | 'rewards' | 'redeemable' | 'wishlist'

interface WalletTransaction {
  id: string
  type: 'CREDIT' | 'DEBIT'
  amount: number
  balance_after: number
  description: string | null
  created_at: string
}

export default function ConsumerWalletPage() {
  const { user } = useAuth()
  const isMcomLinked = Boolean(
    (user as { mcom_user_id?: string | null } | null)?.mcom_user_id ||
      (user?.access && user.access.source && user.access.source !== 'none'),
  )
  const [wallet, setWallet] = useState<ConsumerWallet | null>(null)
  const [walletSummary, setWalletSummary] = useState<WalletSummary | null>(null)
  const [transactions, setTransactions] = useState<WalletTransaction[]>([])
  const [fundOpen, setFundOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [detail, setDetail] = useState<WalletKey | null>(null)
  const [wishlist, setWishlist] = useState<ConsumerWishItem[]>([])
  const [redeemItems, setRedeemItems] = useState<ExchangeItem[]>([])
  const [nearbyOffers, setNearbyOffers] = useState<NearbyOffer[]>([])
  const [progression, setProgression] = useState<ConsumerProgressionSummary | null>(null)
  const [attachTargetECard, setAttachTargetECard] = useState<ConsumerWalletECard | null>(null)
  const [ecardActionBusy, setEcardActionBusy] = useState<string | null>(null)

  const loadWallet = () => {
    setLoading(true)
    setError(false)

    Promise.all([
      consumerService.getWallet(),
      consumerService.getWishlist(),
      consumerService.getWalletTransactions(1, 20),
      consumerService.getRedeemItems(1, 100),
      consumerService.getNearbyOffers(1, 20),
      isMcomLinked ? paymentsService.getWallet().catch(() => null) : Promise.resolve(null),
      consumerService.getProgression().catch(() => null),
    ])
      .then(([w, wish, txPage, redeem, offers, ws, prog]) => {
        setWallet(w)
        setWishlist(wish)
        setTransactions(txPage.items || [])
        setRedeemItems(redeem)
        setNearbyOffers(offers)
        setWalletSummary(ws)
        setProgression(prog)
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadWallet()
  }, [isMcomLinked])

  if (loading) {
    return <div className="flex justify-center py-20"><div className="w-8 h-8 border-2 border-accent-500 border-t-transparent rounded-full animate-spin" /></div>
  }

  if (error || !wallet) {
    return (
      <div className="space-y-4 pb-2">
        <Helmet><title>Wallet - Consumer - MCOM VCard</title></Helmet>
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">My Wallet</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">Everything you can use</p>
        </div>
        <div className="lg:max-w-2xl">
          <ErrorState title="We couldn't load your wallet" message="Please try again in a moment." onRetry={loadWallet} />
        </div>
      </div>
    )
  }

  const redeemable = redeemItems.length
  const deals = nearbyOffers.length

  const items: { key: WalletKey; label: string; value: string; sub: string; icon: string; color: string; bg: string; to?: string }[] = [
    { key: 'giftCards', label: 'Gift Cards', value: wallet.giftCards.toString(), sub: 'In your wallet', icon: 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z', color: 'text-blue-600 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-900/20' },
    { key: 'vouchers', label: 'Vouchers', value: wallet.vouchers.toString(), sub: 'Active vouchers', icon: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z', color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-900/20' },
    { key: 'coupons', label: 'Coupons', value: wallet.coupons.toString(), sub: 'Ready to use', icon: 'M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z', color: 'text-pink-600 dark:text-pink-400', bg: 'bg-pink-50 dark:bg-pink-900/20' },
    { key: 'deals', label: 'Deals', value: deals.toString(), sub: 'Nearby offers', icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z', color: 'text-fuchsia-600 dark:text-fuchsia-400', bg: 'bg-fuchsia-50 dark:bg-fuchsia-900/20' },
    { key: 'cashback', label: 'Cashback', value: `£${wallet.cashback.toFixed(2)}`, sub: 'Available to use', icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z', color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-900/20' },
    { key: 'rewards', label: 'Rewards', value: wallet.points.toLocaleString(), sub: 'Points balance', icon: 'M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z', color: 'text-purple-600 dark:text-purple-400', bg: 'bg-purple-50 dark:bg-purple-900/20' },
    { key: 'redeemable', label: 'Redeemable', value: redeemable.toString(), sub: 'Ready to redeem now', icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z', color: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-50 dark:bg-rose-900/20' },
    { key: 'wishlist', label: 'My Wishlist', value: wishlist.length.toString(), sub: 'Things you want', icon: 'M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z', color: 'text-indigo-600 dark:text-indigo-400', bg: 'bg-indigo-50 dark:bg-indigo-900/20' },
  ]

  const detailContent: Record<WalletKey, { title: string; rows: { label: string; value: string }[]; cta: string; to?: string }> = {
    giftCards: {
      title: 'Gift Cards',
      rows: [{ label: 'Gift cards in wallet', value: wallet.giftCards.toString() }],
      cta: 'Back to Wallet',
    },
    vouchers: {
      title: 'Vouchers',
      rows: redeemItems.length
        ? redeemItems.map((v) => ({ label: v.title, value: v.value }))
        : [{ label: 'Active vouchers', value: wallet.vouchers.toString() }],
      cta: 'View Redeemable',
    },
    coupons: {
      title: 'Coupons',
      rows: [{ label: 'Active coupons', value: wallet.coupons.toString() }],
      cta: 'Back to Wallet',
    },
    deals: {
      title: 'Deals Near You',
      rows: nearbyOffers.length
        ? nearbyOffers.map((o) => ({ label: o.offer, value: o.discount }))
        : [{ label: 'No nearby offers', value: '—' }],
      cta: 'Browse Deals',
    },
    cashback: {
      title: 'Cashback',
      rows: [{ label: 'Available cashback', value: `£${wallet.cashback.toFixed(2)}` }],
      cta: 'Back to Wallet',
    },
    rewards: {
      title: 'Rewards',
      rows: [
        { label: 'Points balance', value: wallet.points.toLocaleString() },
        { label: 'Active vouchers', value: wallet.vouchers.toString() },
      ],
      cta: 'Back to Wallet',
    },
    redeemable: {
      title: 'Redeemable Now',
      rows: redeemItems.length
        ? redeemItems.map((r) => ({ label: r.title, value: r.value }))
        : [{ label: 'Nothing to redeem yet', value: '—' }],
      cta: 'Back to Wallet',
    },
    wishlist: {
      title: 'My Wishlist',
      rows: [{ label: 'Saved items', value: wishlist.length.toString() }],
      cta: 'Back to Wallet',
    },
  }

  const handleAttachToSubcard = async (ecardId: string, childCardId: string) => {
    setEcardActionBusy(ecardId)
    try {
      await consumerService.attachECardToSubcard(ecardId, childCardId)
      toast.success('eCard attached to subcard')
      setAttachTargetECard(null)
      loadWallet()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not attach eCard')
    } finally {
      setEcardActionBusy(null)
    }
  }

  const handleDetachFromSubcard = async (ecardId: string) => {
    setEcardActionBusy(ecardId)
    try {
      await consumerService.detachECardFromSubcard(ecardId)
      toast.success('eCard detached from subcard')
      loadWallet()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not detach eCard')
    } finally {
      setEcardActionBusy(null)
    }
  }

  const handleQuickRedeemECard = async (ec: ConsumerWalletECard) => {
    setEcardActionBusy(ec.id)
    try {
      const key = newIdempotencyKey()
      await consumerService.redeemECard(
        ec.id,
        {
          amount: ec.remainingBalance,
          order_amount: Math.max(ec.minimumSpend || 0, ec.remainingBalance),
          idempotency_key: key,
        },
        key,
      )
      toast.success(`${ec.title} redeemed!`)
      loadWallet()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Redemption failed — check minimum spend or expiry rules')
    } finally {
      setEcardActionBusy(null)
    }
  }

  const centralBalance = wallet.balance
  const centralAvailable = wallet.available
  const centralPending = wallet.pending
  const subcards = wallet.subcards || []
  const eCards = wallet.eCards || []
  const allowance = wallet.unallocatedSubcardAllowance

  const txMeta = (t: WalletTransaction) => {
    if (t.type === 'CREDIT') return { cat: 'Funding', color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-900/20' }
    return { cat: 'Spending', color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-900/20' }
  }

  return (
    <div className="space-y-4 pb-2">
      <Helmet><title>Wallet - Consumer - MCOM VCard</title></Helmet>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">My Wallet</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">Central consumer wallet: cards, subcards, eCards &amp; level progression</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/c/ecards" className="px-3.5 py-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-700 dark:text-gray-200 hover:bg-gray-50">
            eCards ({eCards.length})
          </Link>
          <Link to="/c/progress" className="px-3.5 py-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-700 dark:text-gray-200 hover:bg-gray-50">
            My Level
          </Link>
          <Link to="/c/actions" className="px-3.5 py-2 rounded-xl bg-accent-500 text-white text-xs font-bold hover:bg-accent-600">
            Share / Exchange / Redeem
          </Link>
        </div>
      </div>

      {/* 1. Main Consumer VCard & Consumer Card */}
      {wallet.mainCard && (
        <section className="rounded-3xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-orange-700 dark:text-orange-400">Main Consumer Card</p>
            <h2 className="text-base font-extrabold text-gray-900 dark:text-white mt-0.5 truncate">{wallet.mainCard.name}</h2>
            <p className="text-xs text-gray-600 dark:text-gray-300 break-all">/{wallet.mainCard.slug} · {wallet.mainCard.type} · {wallet.mainCard.status}</p>
          </div>
          <div className="flex gap-2">
            <Link to="/c/vcard" className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-xs font-bold text-gray-800 dark:text-gray-200">
              Open My VCard
            </Link>
            <Link to={`/c/${encodeURIComponent(wallet.mainCard.slug)}`} className="px-4 py-2 rounded-xl bg-orange-500 text-white text-xs font-bold">
              Public View
            </Link>
          </div>
        </section>
      )}

      {!walletSummary && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
          MCOM Pay is not connected to this account yet. Your card balance, e-cards and rewards still work.
        </div>
      )}

      <section className="rounded-3xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Wallet balance</p>
            <p className="text-4xl font-extrabold mt-1 text-gray-900 dark:text-white">
              {centralBalance.toFixed(2)} <span className="text-base font-semibold text-gray-600 dark:text-gray-300">{wallet.currency}</span>
            </p>
          </div>
          {walletSummary?.topUpUrl && (
            <a
              href={walletSummary.topUpUrl}
              target="_blank"
              rel="noreferrer"
              title="Top up your centralized MCOM Wallet on the Central Hub"
              className="shrink-0 px-4 h-10 inline-flex items-center rounded-2xl bg-accent-500 text-white text-xs font-bold shadow-lg shadow-accent-500/25"
            >
              Top up
            </a>
          )}
        </div>
        <div className="grid grid-cols-2 gap-4 mt-4">
          <div>
            <p className="text-xs uppercase text-gray-600 dark:text-gray-300">Available</p>
            <p className="text-sm font-bold text-gray-900 dark:text-white mt-0.5">{centralAvailable.toFixed(2)} {wallet.currency}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-gray-600 dark:text-gray-300">Held</p>
            <p className="text-sm font-bold text-gray-900 dark:text-white mt-0.5">{centralPending.toFixed(2)} {wallet.currency}</p>
          </div>
        </div>
        <p className="text-xs text-gray-600 dark:text-gray-300 mt-3">
          MCOM credits held in your centralized MCOM Wallet — separate from your card balance, E-Card value and reward points.
        </p>
      </section>

      <section className="rounded-3xl bg-gradient-to-br from-accent-700 to-accent-800 p-5 text-white shadow-lg shadow-accent-700/25">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs text-white/95 font-semibold uppercase tracking-wide">Card balance</p>
            <p className="text-4xl font-extrabold mt-1">£{wallet.cardBalance.toFixed(2)}</p>
            <p className="text-xs text-white/95 mt-2">Usable at MCOM Mall, Expo &amp; partner merchants.</p>
          </div>
          <button
            onClick={() => setFundOpen(true)}
            title="Move MCOM credits from your wallet onto your card balance"
            className="flex items-center gap-1.5 px-4 h-11 rounded-2xl bg-white text-accent-700 text-sm font-bold shadow-lg active:scale-[0.97] transition-transform shrink-0"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 4v16m8-8H4" />
            </svg>
            Fund Card
          </button>
        </div>
        <div className="flex items-center gap-2 mt-4">
          <svg className="w-4 h-4 text-white/80" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 11c0 3.517-1.009 6.799-2.753 9.571m-3.44-2.04l.054-.09A13.916 13.916 0 008 8a4 4 0 118 0c0 1.017-.07 2.019-.203 3m-2.118 6.844A21.88 21.88 0 0015.171 17h3.839a.75.75 0 00.53-.919c-.083-.322-.173-.657-.263-1.003m0 0a15.976 15.976 0 00-2.595-6.625" />
          </svg>
          <Link to="/c/family" className="text-xs font-semibold text-white underline underline-offset-2">
            Send money to family cards
          </Link>
        </div>
      </section>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {items.map((item) => {
          const body = (
            <>
              <div className={`w-10 h-10 rounded-xl ${item.bg} flex items-center justify-center mb-3`}>
                <svg className={`w-5 h-5 ${item.color}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={item.icon} />
                </svg>
              </div>
              <p className="text-lg font-extrabold text-gray-900 dark:text-white leading-tight">{item.value}</p>
              <p className="text-xs font-semibold text-gray-600 dark:text-gray-300">{item.label}</p>
              <p className="text-xs text-gray-600 dark:text-gray-300 mt-0.5">{item.sub}</p>
            </>
          )
          return item.to ? (
            <Link
              key={item.key}
              to={item.to}
              className="text-left bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm p-4 active:scale-[0.98] transition-transform"
            >
              {body}
            </Link>
          ) : (
            <button
              key={item.key}
              onClick={() => setDetail(item.key)}
              className="text-left bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm p-4 active:scale-[0.98] transition-transform"
            >
              {body}
            </button>
          )
        })}
      </div>


      <BottomSheet open={!!detail} onClose={() => setDetail(null)} title={detail ? detailContent[detail].title : ''}>
        {detail && (
          <div>
            <div className="space-y-3 mb-6">
              {detailContent[detail].rows.map((row) => (
                <div key={row.label} className="flex items-center justify-between py-3 border-b border-gray-50 dark:border-gray-800 last:border-0">
                  <span className="text-sm text-gray-600 dark:text-gray-300">{row.label}</span>
                  <span className="text-sm font-bold text-gray-900 dark:text-white">{row.value}</span>
                </div>
              ))}
            </div>
            {detailContent[detail].to ? (
              <Link to={detailContent[detail].to!} className="block w-full py-3.5 min-h-[46px] rounded-2xl bg-accent-500 text-white text-sm font-bold hover:bg-accent-600 transition-colors text-center">
                {detailContent[detail].cta}
              </Link>
            ) : (
              <button onClick={() => setDetail(null)} className="w-full py-3.5 min-h-[46px] rounded-2xl bg-accent-500 text-white text-sm font-bold hover:bg-accent-600 transition-colors">
                {detailContent[detail].cta}
              </button>
            )}
          </div>
        )}
      </BottomSheet>

      <FundCardSheet open={fundOpen} onClose={() => setFundOpen(false)} onFunded={loadWallet} />

      {/* 2. Allocated & Unallocated Subcards (FAMILY vs FRIEND) */}
      <section className="rounded-3xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">Family &amp; Friend Subcards</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {allowance
                ? `Family: ${allowance.familyUsed}/${allowance.familyLimit} allocated (${allowance.familyRemaining} unallocated) · Friend: ${allowance.friendUsed}/${allowance.friendLimit} allocated (${allowance.friendRemaining} unallocated)`
                : `${subcards.length} active subcards`}
            </p>
          </div>
          <Link to="/c/family" className="text-xs font-bold text-accent-600 dark:text-accent-400 hover:underline">
            Manage Subcards →
          </Link>
        </div>

        {subcards.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-200 dark:border-gray-700 p-5 text-center text-xs text-gray-500 dark:text-gray-400">
            No subcards allocated yet. Visit Family &amp; Friends to invite someone using your unallocated allowance.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {subcards.map((sc) => (
              <Link
                key={sc.id}
                to={`/c/family/${sc.id}`}
                className="rounded-2xl border border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/50 p-4 hover:border-accent-300 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-gray-900 dark:text-white truncate">{sc.childName}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{sc.relationship} · {sc.childEmail}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${sc.relationshipType === 'FRIEND' ? 'bg-purple-100 text-purple-800 dark:bg-purple-500/20 dark:text-purple-200' : 'bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-200'}`}>
                      {sc.relationshipType}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${sc.isLocked ? 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200' : 'bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-200'}`}>
                      {sc.isLocked ? 'Locked' : 'Unlocked'}
                    </span>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-gray-600 dark:text-gray-300">
                  <span>Wallet allocation: £{Number(sc.walletAllocation || 0).toFixed(2)}</span>
                  <span>{sc.attachedECardsCount} attached eCards</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 3. Individual Active & Attached eCards */}
      <section className="rounded-3xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">My Active &amp; Attached eCards</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Total remaining eCard balance: £{Number(wallet.eCardsBalance ?? 0).toFixed(2)}
            </p>
          </div>
          <Link to="/c/ecards" className="text-xs font-bold text-accent-600 dark:text-accent-400 hover:underline">
            All eCards →
          </Link>
        </div>

        {eCards.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-200 dark:border-gray-700 p-5 text-center text-xs text-gray-500 dark:text-gray-400">
            No eCards in your wallet yet.
          </div>
        ) : (
          <div className="space-y-3">
            {eCards.map((ec) => {
              const attachedSubcard = subcards.find((s) => s.id === ec.assignedChildCardId)
              const busy = ecardActionBusy === ec.id
              return (
                <div key={ec.id} className="rounded-2xl border border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/50 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-gray-900 dark:text-white">{ec.title}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {ec.businessName} · Code: <span className="font-mono font-semibold">{ec.code}</span>
                      </p>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200 text-xs font-bold capitalize">
                      {ec.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div>
                      <span className="text-gray-500 dark:text-gray-400">Face Value: </span>
                      <span className="font-bold text-gray-900 dark:text-white">£{Number(ec.faceValue).toFixed(2)}</span>
                    </div>
                    <div>
                      <span className="text-gray-500 dark:text-gray-400">Remaining: </span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">£{Number(ec.remainingBalance).toFixed(2)}</span>
                    </div>
                    <div>
                      <span className="text-gray-500 dark:text-gray-400">Min Spend: </span>
                      <span className="font-bold text-gray-900 dark:text-white">£{Number(ec.minimumSpend || 0).toFixed(2)}</span>
                    </div>
                    <div>
                      <span className="text-gray-500 dark:text-gray-400">Expires: </span>
                      <span className="font-bold text-gray-900 dark:text-white">{ec.expiresAt ? new Date(ec.expiresAt).toLocaleDateString() : 'No expiry'}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-200/60 dark:border-gray-700/60">
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {attachedSubcard ? `Attached to ${attachedSubcard.childName} (${attachedSubcard.relationshipType})` : 'Unattached (Main wallet)'}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {ec.assignedChildCardId ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDetachFromSubcard(ec.id)}
                          className="px-3 py-1.5 rounded-xl border border-gray-300 dark:border-gray-600 text-xs font-bold text-gray-700 dark:text-gray-200"
                        >
                          Detach
                        </button>
                      ) : subcards.length > 0 ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setAttachTargetECard(ec)}
                          className="px-3 py-1.5 rounded-xl border border-accent-300 dark:border-accent-500/40 text-xs font-bold text-accent-700 dark:text-accent-300"
                        >
                          Attach to Subcard
                        </button>
                      ) : null}
                      {ec.remainingBalance > 0 && !['redeemed', 'cancelled', 'expired'].includes(String(ec.status || '').toLowerCase()) && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleQuickRedeemECard(ec)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50"
                        >
                          Redeem
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* 4. Current Membership Level & Real Progression Rules */}
      {progression && (
        <section className="rounded-3xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white">
                Level &amp; Progression · {progression.current_tier?.name || 'Member'}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {progression.next_tier ? `Next level: ${progression.next_tier.name}` : 'Highest active level reached'}
              </p>
            </div>
            <Link to="/c/progress" className="text-xs font-bold text-accent-600 dark:text-accent-400 hover:underline">
              Full Progress →
            </Link>
          </div>
          {progression.rules.slice(0, 3).map((rule) => (
            <div key={rule.id} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-gray-700 dark:text-gray-200 capitalize">
                  {rule.metric.replace(/_/g, ' ')} {rule.target_tier_name ? `→ ${rule.target_tier_name}` : ''}
                </span>
                <span className="font-bold text-gray-900 dark:text-white">
                  {rule.current_value} / {rule.threshold}
                </span>
              </div>
              <div className="h-2 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                <div className="h-full rounded-full bg-accent-500" style={{ width: `${Math.min(100, rule.progress_percent)}%` }} />
              </div>
            </div>
          ))}
        </section>
      )}

      {/* 5. Admin-Toggleable Coming Soon Ecosystem Modules */}
      <ComingSoonSection audience="consumer" title="Coming Soon in Your Wallet" />

      <BottomSheet
        open={!!attachTargetECard}
        onClose={() => setAttachTargetECard(null)}
        title={attachTargetECard ? `Attach ${attachTargetECard.title}` : 'Attach eCard'}
      >
        {attachTargetECard && (
          <div className="space-y-2.5">
            {subcards
              .filter((s) => (s.relationshipType === 'FRIEND' ? attachTargetECard.allowFriendSubcard : attachTargetECard.allowFamilySubcard))
              .map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => handleAttachToSubcard(attachTargetECard.id, sc.id)}
                  className="w-full flex items-center justify-between p-3.5 rounded-2xl border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 text-left"
                >
                  <div>
                    <p className="text-sm font-bold text-gray-900 dark:text-white">{sc.childName}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">{sc.relationship} · {sc.relationshipType}</p>
                  </div>
                  <span className="text-xs font-bold text-accent-600 dark:text-accent-400">Attach</span>
                </button>
              ))}
          </div>
        )}
      </BottomSheet>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-gray-600 dark:text-gray-300 uppercase tracking-wider">Transactions</h2>
          {transactions.length > 0 && <span className="text-xs text-gray-600 dark:text-gray-300">{transactions.length}</span>}
        </div>
        {transactions.length > 0 ? (
          <div className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm divide-y divide-gray-50 dark:divide-gray-800">
            {transactions.map((t) => {
              const meta = txMeta(t)
              const time = new Date(t.created_at).toLocaleString()
              return (
                <div key={t.id} className="flex items-center gap-3 p-4">
                  <span className={`w-9 h-9 rounded-xl ${meta.bg} flex items-center justify-center shrink-0`}>
                    <svg className={`w-4 h-4 ${meta.color}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                    </svg>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{t.description || (t.type === 'CREDIT' ? 'Wallet credit' : 'Wallet debit')}</p>
                    <p className="text-xs text-gray-600 dark:text-gray-300">{time} · Card balance</p>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-bold uppercase ${meta.bg} ${meta.color}`}>{meta.cat}</span>
                    <span className="text-xs font-bold text-gray-900 dark:text-white">
                      {t.type === 'CREDIT' ? '+' : '−'}£{t.amount.toFixed(2)}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="py-8 px-4 bg-gray-50 dark:bg-gray-800/30 rounded-3xl border-2 border-dashed border-gray-200 dark:border-gray-700 text-center">
            <p className="text-sm text-gray-500 dark:text-gray-400">No transactions yet</p>
          </div>
        )}
      </section>
    </div>
  )
}
