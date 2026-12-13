import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import toast from 'react-hot-toast'
import { consumerService, type ConsumerProfile, type ExchangeItem, type RedeemVerifyResult } from '../../../services/consumer'
import { publicCardUrl } from '../../../services/publicUrls'
import { newIdempotencyKey } from '../../../services/payments'

export type VCardAction = 'share' | 'exchange' | 'redeem'

interface VCardActionModalProps {
    open: boolean
    action: VCardAction | null
    onClose: () => void
    profile: ConsumerProfile
    exchange: ExchangeItem[]
    redeem: ExchangeItem[]
}

const actionConfig: Record<VCardAction, {
    title: string
    subtitle: string
    gradient: string
    buttonClass: string
    icon: string
}> = {
    share: {
        title: 'Share',
        subtitle: 'Everything on your VCard you can share — persisted with share analytics.',
        gradient: 'from-accent-500 to-accent-600',
        buttonClass: 'bg-accent-500 hover:bg-accent-600 text-white',
        icon: 'M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z',
    },
    exchange: {
        title: 'Exchange',
        subtitle: 'Generate a cryptographic time-limited exchange code or accept a partner code.',
        gradient: 'from-blue-500 to-indigo-600',
        buttonClass: 'bg-blue-500 hover:bg-blue-600 text-white',
        icon: 'M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4',
    },
    redeem: {
        title: 'Redeem',
        subtitle: 'Verify and redeem eCards or coupons with transactional confirmation.',
        gradient: 'from-emerald-500 to-teal-600',
        buttonClass: 'bg-emerald-700 hover:bg-emerald-800 text-white',
        icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z',
    },
}

const vcardIcon = 'M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 002-2v-1a2 2 0 012-2h1.945M8 16.5V18a1.5 1.5 0 01-3 0v-1.5M16 9.5h2.5a1.5 1.5 0 010 3H16v3a1.5 1.5 0 01-3 0v-7a1.5 1.5 0 013 0z'

export default function VCardActionModal({ open, action, onClose, profile, exchange, redeem }: VCardActionModalProps) {
    const [done, setDone] = useState<Record<string, boolean>>({})
    const [copied, setCopied] = useState<string | null>(null)
    const [selected, setSelected] = useState<{ item?: ExchangeItem; code: string; expiresAt?: string } | null>(null)
    const [codeCopied, setCodeCopied] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [acceptCodeInput, setAcceptCodeInput] = useState('')
    const [redeemCodeInput, setRedeemCodeInput] = useState('')
    const [redeemVerify, setRedeemVerify] = useState<RedeemVerifyResult | null>(null)
    const qrRef = useRef<HTMLCanvasElement>(null)

    useEffect(() => {
        if (!open || !action) {
            setSelected(null)
            setCodeCopied(false)
            setCopied(null)
            setAcceptCodeInput('')
            setRedeemCodeInput('')
            setRedeemVerify(null)
        }
    }, [open, action])

    useEffect(() => {
        if (!open) return
        const handler = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose()
        }
        window.addEventListener('keydown', handler)
        return () => window.removeEventListener('keydown', handler)
    }, [open, onClose])

    useEffect(() => {
        if (!open || !selected || !qrRef.current) return
        const base = profile.cardId ? publicCardUrl(profile.cardId) : window.location.origin
        const value = `${base}?exchange=${encodeURIComponent(selected.code)}`
        QRCode.toCanvas(qrRef.current, value, { width: 160, margin: 1, errorCorrectionLevel: 'H' }).catch(() => { /* ignore */ })
    }, [open, selected, profile.cardId])

    if (!open || !action) return null
    const cfg = actionConfig[action]
    const isExchange = action === 'exchange'

    const markDone = (key: string) => {
        setDone((prev) => ({ ...prev, [key]: true }))
        window.setTimeout(() => {
            setDone((prev) => {
                const next = { ...prev }
                delete next[key]
                return next
            })
        }, 2500)
    }

    const share = async (key: string, url: string, text: string, shareableContentId?: string) => {
        try {
            await consumerService.recordShare({
                card_id: profile.savedCards?.[0]?.id,
                shareable_content_id: shareableContentId,
                platform: typeof navigator?.share === 'function' ? 'native' : 'clipboard',
                metadata: { url, title: text },
            })
        } catch {
            // best-effort analytics
        }
        if (typeof navigator !== 'undefined' && navigator.share) {
            try {
                await navigator.share({ title: text, text, url })
                markDone(key)
                toast.success('Shared!')
                return
            } catch {
                /* dismissed by user */
            }
        }
        try {
            await navigator.clipboard?.writeText(url)
        } catch {
            /* clipboard unavailable */
        }
        setCopied(key)
        toast.success('Link copied & share recorded')
        window.setTimeout(() => setCopied(null), 2000)
    }

    const startExchange = async (item?: ExchangeItem) => {
        setSubmitting(true)
        try {
            const initiated = await consumerService.initiateExchange({
                initiator_card_id: profile.savedCards?.[0]?.id,
                channel: 'code',
                ttl_minutes: 30,
            })
            setSelected({
                item,
                code: initiated.exchange_code,
                expiresAt: initiated.expires_at,
            })
            toast.success('Exchange code generated')
        } catch (err: any) {
            toast.error(err?.response?.data?.message || 'Could not initiate exchange')
        } finally {
            setSubmitting(false)
        }
    }

    const handleAcceptExchange = async () => {
        if (!acceptCodeInput.trim()) return
        setSubmitting(true)
        try {
            await consumerService.acceptExchange({
                exchange_code: acceptCodeInput.trim(),
                recipient_card_id: profile.savedCards?.[0]?.id,
            })
            toast.success('Contact exchange completed!')
            setAcceptCodeInput('')
            markDone('exchange-accept')
        } catch (err: any) {
            toast.error(err?.response?.data?.message || 'Invalid or expired exchange code')
        } finally {
            setSubmitting(false)
        }
    }

    const handleVerifyRedeem = async (codeOverride?: string) => {
        const code = (codeOverride ?? redeemCodeInput).trim()
        if (!code) return
        setSubmitting(true)
        try {
            const res = await consumerService.verifyRedeem({ code })
            setRedeemVerify(res)
            if (!res.valid) {
                toast.error(res.reason || 'Code is not valid for redemption')
            }
        } catch (err: any) {
            toast.error(err?.response?.data?.message || 'Could not verify code')
        } finally {
            setSubmitting(false)
        }
    }

    const handleConfirmRedeem = async () => {
        const code = (redeemVerify?.code || redeemCodeInput).trim()
        if (!code) return
        setSubmitting(true)
        try {
            const key = newIdempotencyKey()
            await consumerService.confirmRedeem({ code, idempotency_key: key }, key)
            toast.success('Redeemed successfully!')
            setRedeemVerify(null)
            setRedeemCodeInput('')
            markDone('redeem-confirm')
        } catch (err: any) {
            toast.error(err?.response?.data?.message || 'Redemption failed')
        } finally {
            setSubmitting(false)
        }
    }

    const copyCode = async () => {
        if (!selected) return
        try {
            await navigator.clipboard?.writeText(selected.code)
        } catch {
            /* clipboard unavailable */
        }
        setCodeCopied(true)
        window.setTimeout(() => setCodeCopied(false), 2000)
    }

    const vcardUrl = profile.cardId ? publicCardUrl(profile.cardId) : (typeof window !== 'undefined' ? window.location.origin : '')

    const actionButton = (key: string, label: string, doneLabel: string, extra: () => void) => {
        const isDone = done[key]
        const isCopied = action === 'share' && copied === key
        return (
            <button
                type="button"
                disabled={submitting}
                onClick={extra}
                className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all active:scale-[0.97] shrink-0 disabled:opacity-50 ${
                    isDone || isCopied ? 'bg-green-500 hover:bg-green-600 text-white' : cfg.buttonClass
                }`}
            >
                {isDone || isCopied ? (
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                    </svg>
                ) : null}
                {isCopied ? 'Link Copied!' : isDone ? doneLabel : label}
            </button>
        )
    }

    const renderItemRow = (key: string, item: ExchangeItem) => (
        <div key={key} className="flex items-center gap-3 rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 p-3">
            <div className={`w-11 h-11 rounded-xl ${item.color} flex items-center justify-center shrink-0`}>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={item.icon} />
                </svg>
            </div>
            <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{item.title}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{item.business}</p>
            </div>
            <div className="text-right shrink-0">
                <p className="text-xs font-bold text-gray-900 dark:text-white">{item.value}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">until {item.expires}</p>
            </div>
            {actionButton(
                key,
                isExchange ? 'Exchange' : 'Verify',
                isExchange ? 'Exchanged!' : 'Verified!',
                () => {
                    if (isExchange) {
                        void startExchange(item)
                    } else {
                        setRedeemCodeInput(item.id)
                        void handleVerifyRedeem(item.id)
                    }
                }
            )}
        </div>
    )

    const renderDetail = () => {
        if (!selected) return null
        const { item, code, expiresAt } = selected
        const expiresLabel = expiresAt ? new Date(expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : (item?.expires || '30 mins')

        return (
            <div className="space-y-4">
                <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors"
                >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                    Back to Exchange
                </button>

                {item && (
                    <div className="flex items-center gap-3 rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 p-3">
                        <div className={`w-11 h-11 rounded-xl ${item.color} flex items-center justify-center shrink-0`}>
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={item.icon} />
                            </svg>
                        </div>
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{item.title}</p>
                            <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{item.business}</p>
                        </div>
                    </div>
                )}

                <div className="rounded-2xl border-2 border-dashed border-gray-200 dark:border-gray-700 p-4 flex items-center justify-center gap-4">
                    <canvas ref={qrRef} className="w-24 h-24 shrink-0 rounded-xl bg-white p-1.5" />
                    <div className="text-center">
                        <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                            Verified exchange code
                        </p>
                        <p className="text-xl font-mono font-extrabold tracking-widest text-gray-900 dark:text-white mt-1">{code}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Expires {expiresLabel}</p>
                        <button
                            type="button"
                            onClick={copyCode}
                            className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 text-xs font-semibold hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                        >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                            </svg>
                            {codeCopied ? 'Copied!' : 'Copy code'}
                        </button>
                    </div>
                </div>
            </div>
        )
    }

    return (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end justify-center animate-fadeIn" onClick={onClose}>
            <div
                className="bg-white dark:bg-gray-900 w-full max-w-lg rounded-t-[28px] shadow-2xl pb-safe flex flex-col max-h-[88vh]"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="mx-auto w-10 h-1.5 rounded-full bg-gray-300 dark:bg-gray-700 mt-3" />

                {/* Header */}
                <div className="px-5 pt-4 pb-3 flex items-start gap-3 border-b border-gray-100 dark:border-gray-800">
                    <div className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${cfg.gradient} flex items-center justify-center text-white shrink-0 shadow-lg`}>
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={cfg.icon} />
                        </svg>
                    </div>
                    <div className="flex-1 min-w-0">
                        <h2 className="text-lg font-bold text-gray-900 dark:text-white">{cfg.title}</h2>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 leading-snug">{cfg.subtitle}</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-9 h-9 rounded-full bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-400 flex items-center justify-center shrink-0 transition-colors tap-target"
                        aria-label="Close"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                {/* Body */}
                <div className="overflow-y-auto px-5 py-4 space-y-3">
                    {action === 'share' && !selected && (
                        <>
                            <div className="flex items-center gap-3 rounded-2xl border border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/60 p-3">
                                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-accent-500 to-accent-600 flex items-center justify-center text-white shrink-0">
                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={vcardIcon} />
                                    </svg>
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{profile.name}&apos;s VCard</p>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{vcardUrl}</p>
                                </div>
                                {actionButton('vcard', 'Share', 'Shared!', () => share('vcard', vcardUrl, `Check out my MCOMVCard — ${profile.name}`))}
                            </div>

                            {profile.shareContent.length > 0 && (
                                <>
                                    <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 pt-1">Content you can share</p>
                                    {profile.shareContent.map((s) => (
                                        <div key={s.id} className="flex items-center gap-3 rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 p-3">
                                            <div className="w-11 h-11 rounded-xl bg-accent-50 dark:bg-accent-500/10 text-accent-600 dark:text-accent-400 flex items-center justify-center shrink-0">
                                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                                                </svg>
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{s.title}</p>
                                                <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{s.source} · valid till {s.availableUntil}</p>
                                            </div>
                                            {actionButton(`share-${s.id}`, 'Share', 'Shared!', () => share(`share-${s.id}`, `${vcardUrl}?offer=${s.id}`, s.title, s.id))}
                                        </div>
                                    ))}
                                </>
                            )}
                        </>
                    )}

                    {action === 'exchange' && !selected && (
                        <>
                            <div className="rounded-2xl bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-800/30 p-3.5 space-y-3">
                                <p className="text-xs font-bold text-blue-700 dark:text-blue-300">Initiate or Accept Contact Exchange</p>
                                <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={() => startExchange()}
                                    className="w-full py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 disabled:opacity-50"
                                >
                                    {submitting ? 'Generating…' : 'Generate Exchange Code'}
                                </button>
                                <div className="flex gap-2">
                                    <input
                                        value={acceptCodeInput}
                                        onChange={(e) => setAcceptCodeInput(e.target.value)}
                                        placeholder="Enter received exchange code"
                                        className="flex-1 px-3 py-2 rounded-xl border border-blue-200 dark:border-blue-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white"
                                    />
                                    <button
                                        type="button"
                                        disabled={submitting || !acceptCodeInput.trim()}
                                        onClick={handleAcceptExchange}
                                        className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold disabled:opacity-50"
                                    >
                                        Accept
                                    </button>
                                </div>
                            </div>

                            {exchange.map((e) => renderItemRow(`exchange-${e.id}`, e))}
                        </>
                    )}

                    {action === 'redeem' && !selected && (
                        <>
                            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-900/10 border border-emerald-100 dark:border-emerald-800/30 p-3.5 space-y-3">
                                <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">Verify &amp; Redeem eCard or Coupon Code</p>
                                <div className="flex gap-2">
                                    <input
                                        value={redeemCodeInput}
                                        onChange={(e) => setRedeemCodeInput(e.target.value)}
                                        placeholder="Enter eCard or coupon code"
                                        className="flex-1 px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white"
                                    />
                                    <button
                                        type="button"
                                        disabled={submitting || !redeemCodeInput.trim()}
                                        onClick={() => handleVerifyRedeem()}
                                        className="px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                                    >
                                        Verify
                                    </button>
                                </div>
                                {redeemVerify && redeemVerify.valid && (
                                    <div className="rounded-xl bg-white dark:bg-gray-900 border border-emerald-200 dark:border-emerald-700 p-3 flex items-center justify-between gap-2">
                                        <div>
                                            <p className="text-xs font-bold text-gray-900 dark:text-white">{redeemVerify.title || redeemVerify.code}</p>
                                            <p className="text-xs text-emerald-600 dark:text-emerald-400">
                                                {redeemVerify.remaining_balance !== undefined ? `Balance: £${Number(redeemVerify.remaining_balance).toFixed(2)}` : 'Valid for redemption'}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            disabled={submitting}
                                            onClick={handleConfirmRedeem}
                                            className="px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800"
                                        >
                                            Confirm Redeem
                                        </button>
                                    </div>
                                )}
                            </div>

                            {redeem.map((e) => renderItemRow(`redeem-${e.id}`, e))}
                        </>
                    )}

                    {selected && renderDetail()}
                </div>
            </div>
        </div>
    )
}
