import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import QRCode from 'qrcode'
import toast from 'react-hot-toast'
import { businessService, type Business, type ConsumerCardIssuanceItem, type Template, type VCard } from '../../services/businessApi'
import { useCapabilities } from '../../hooks/useCapabilities'

function formatDate(value: string | null | undefined): string {
    if (!value) return '—'
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function ConsumerDistributionPage() {
    const [business, setBusiness] = useState<Business | null>(null)
    const [cards, setCards] = useState<VCard[]>([])
    const [issuances, setIssuances] = useState<ConsumerCardIssuanceItem[]>([])
    const [templates, setTemplates] = useState<Template[]>([])
    const [issueEmail, setIssueEmail] = useState('')
    const [issueTemplateId, setIssueTemplateId] = useState('')
    const [issuing, setIssuing] = useState(false)
    const [busyId, setBusyId] = useState<string | null>(null)
    const [loading, setLoading] = useState(true)
    const { capabilities } = useCapabilities()
    const canvasRef = useRef<HTMLCanvasElement>(null)

    const claimUrl = useMemo(() => {
        if (!business) return ''
        if (typeof window === 'undefined') return `/find-a-business/${business.id}`
        return `${window.location.origin}/find-a-business/${business.id}`
    }, [business])

    const configuredLimit = capabilities?.quotas?.maxConsumerCardsIssued
    const limit = typeof configuredLimit === 'number' ? configuredLimit : 50
    const pending = issuances.filter((item) => item.status === 'pending')
    const remaining = limit < 0 ? null : Math.max(0, limit - cards.length - pending.length)

    const load = async () => {
        setLoading(true)
        try {
            const businesses = await businessService.getMyBusinesses()
            if (!businesses.length) {
                setBusiness(null)
                return
            }
            const detailed = await businessService.getBusiness(businesses[0].id)
            setBusiness(detailed)
            const [issued, invitations, allTemplates] = await Promise.all([
                businessService.getIssuedConsumerCards(businesses[0].id),
                businessService.getConsumerCardIssuances(businesses[0].id),
                businessService.listTemplates(),
            ])
            setCards(issued)
            setIssuances(invitations)
            const consumerTemplates = allTemplates.filter((template) => template.status === 'published' && template.is_consumer)
            setTemplates(consumerTemplates)
            setIssueTemplateId((current) => current || consumerTemplates[0]?.id || '')
        } catch {
            toast.error('Could not load your consumer distribution')
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        void load()
    }, [])

    useEffect(() => {
        if (!canvasRef.current || !claimUrl) return
        QRCode.toCanvas(canvasRef.current, claimUrl, { width: 148, margin: 1, errorCorrectionLevel: 'H' }).catch(() => {})
    }, [claimUrl])

    const copyLink = async () => {
        if (!claimUrl) return
        try {
            await navigator.clipboard.writeText(claimUrl)
            toast.success('Claim link copied')
        } catch {
            toast.error('Could not copy the claim link')
        }
    }

    const issue = async (event: React.FormEvent) => {
        event.preventDefault()
        if (!business || issuing) return
        setIssuing(true)
        try {
            const created = await businessService.issueConsumerCard(business.id, {
                email: issueEmail.trim(),
                template_id: issueTemplateId || undefined,
            })
            if (!created) {
                toast.error('Could not issue that card invitation')
                return
            }
            toast.success(`Invitation sent to ${created.email}`)
            setIssueEmail('')
            await load()
        } finally {
            setIssuing(false)
        }
    }

    const resend = async (issuance: ConsumerCardIssuanceItem) => {
        if (!business || busyId) return
        setBusyId(issuance.id)
        try {
            const updated = await businessService.resendConsumerCardIssuance(business.id, issuance.id)
            if (updated) toast.success('Invitation resent')
            else toast.error('Could not resend that invitation')
            await load()
        } finally {
            setBusyId(null)
        }
    }

    const revoke = async (issuance: ConsumerCardIssuanceItem) => {
        if (!business || busyId) return
        setBusyId(issuance.id)
        try {
            const updated = await businessService.revokeConsumerCardIssuance(business.id, issuance.id)
            if (updated) toast.success('Invitation revoked')
            else toast.error('Could not revoke that invitation')
            await load()
        } finally {
            setBusyId(null)
        }
    }

    return (
        <div className="space-y-6 animate-fadeIn">
            <Helmet><title>Consumer Distribution - Business Dashboard - MCOMVCard</title></Helmet>

            <div>
                <p className="text-xs font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">Consumers</p>
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">Consumer VCard Distribution</h1>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                    Give your VCard to customers. They claim it from your public business page and their level, subcards and eCard entitlements are applied automatically.
                </p>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <Stat label="Issued" value={String(cards.length)} accent="text-gray-900 dark:text-white" />
                <Stat label="Plan allowance" value={limit < 0 ? 'Unlimited' : String(limit)} accent="text-gray-900 dark:text-white" />
                <Stat label="Remaining" value={remaining === null ? 'Unlimited' : String(remaining)} accent="text-emerald-600" />
                <Stat label="Active" value={String(cards.filter((card) => card.status === 'active').length)} accent="text-orange-600" />
            </div>

            <section className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row gap-6 sm:items-center">
                    <div className="shrink-0 rounded-2xl bg-white p-2 border border-gray-200 dark:border-gray-700 self-center sm:self-auto">
                        <canvas ref={canvasRef} className="w-[148px] h-[148px]" aria-label="Consumer claim QR code" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-3">
                        <div>
                            <h2 className="text-base font-bold text-gray-900 dark:text-white">Customer claim link</h2>
                            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                                Share this link or QR with a customer. They sign in with their MCOM account, connect with your business and receive their Consumer VCard.
                            </p>
                        </div>
                        <p className="text-xs font-mono break-all rounded-xl bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-200 px-3 py-2">
                            {claimUrl || 'Loading…'}
                        </p>
                        <div className="flex flex-wrap gap-2">
                            <button
                                type="button"
                                onClick={copyLink}
                                disabled={!claimUrl}
                                className="px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold disabled:opacity-50"
                            >
                                Copy claim link
                            </button>
                            {business && (
                                <Link
                                    to={`/find-a-business/${business.id}`}
                                    className="px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
                                >
                                    View public business page
                                </Link>
                            )}
                        </div>
                    </div>
                </div>
            </section>

            <section className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-5 sm:p-6 space-y-4">
                <div>
                    <h2 className="text-base font-bold text-gray-900 dark:text-white">Issue a VCard to a customer</h2>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                        Send an invitation to their email. They claim it with their MCOM account, and the card appears below once accepted.
                    </p>
                </div>
                <form onSubmit={issue} className="grid grid-cols-1 sm:grid-cols-[1fr_220px_auto] gap-2">
                    <input
                        type="email"
                        required
                        value={issueEmail}
                        onChange={(event) => setIssueEmail(event.target.value)}
                        placeholder="customer@email.com"
                        aria-label="Customer email"
                        className="h-11 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 text-sm text-gray-900 dark:text-white"
                    />
                    <select
                        value={issueTemplateId}
                        onChange={(event) => setIssueTemplateId(event.target.value)}
                        aria-label="Consumer card template"
                        className="h-11 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 text-sm text-gray-900 dark:text-white"
                    >
                        {templates.length === 0 && <option value="">No published consumer template</option>}
                        {templates.map((template) => (
                            <option key={template.id} value={template.id}>{template.name}</option>
                        ))}
                    </select>
                    <button
                        type="submit"
                        disabled={issuing || !issueEmail.trim() || !issueTemplateId || remaining === 0}
                        className="h-11 px-4 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold disabled:opacity-50"
                    >
                        {issuing ? 'Sending…' : 'Send invitation'}
                    </button>
                </form>
                {remaining === 0 && <p className="text-xs text-red-600">Your plan allowance is fully used. Revoke a pending invitation or upgrade the plan.</p>}
            </section>

            {issuances.length > 0 && (
                <section className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 overflow-hidden">
                    <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800">
                        <h2 className="text-base font-bold text-gray-900 dark:text-white">Card invitations</h2>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Pending, claimed, revoked and expired business-issued invitations</p>
                    </div>
                    <div className="divide-y divide-gray-100 dark:divide-gray-800">
                        {issuances.map((issuance) => (
                            <div key={issuance.id} className="flex flex-col sm:flex-row sm:items-center gap-3 px-5 py-4">
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{issuance.email}</p>
                                    <p className="text-xs text-gray-500 dark:text-gray-400">
                                        {issuance.status === 'pending' ? `Expires ${formatDate(issuance.expires_at)}` : `Updated ${formatDate(issuance.updated_at)}`}
                                    </p>
                                </div>
                                <span className={`self-start sm:self-auto px-2 py-0.5 rounded-full text-xs font-bold uppercase ${
                                    issuance.status === 'claimed'
                                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                                        : issuance.status === 'pending'
                                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200'
                                            : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'
                                }`}>
                                    {issuance.status}
                                </span>
                                {issuance.status === 'pending' && (
                                    <div className="flex gap-2">
                                        <button
                                            type="button"
                                            disabled={busyId === issuance.id}
                                            onClick={() => void resend(issuance)}
                                            className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200 disabled:opacity-50"
                                        >
                                            Resend
                                        </button>
                                        <button
                                            type="button"
                                            disabled={busyId === issuance.id}
                                            onClick={() => void revoke(issuance)}
                                            className="px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/40 text-xs font-semibold text-red-600 dark:text-red-300 disabled:opacity-50"
                                        >
                                            Revoke
                                        </button>
                                    </div>
                                )}
                                {issuance.status === 'claimed' && issuance.claimed_card_id && (
                                    <span className="text-xs text-gray-500 dark:text-gray-400">Claimed</span>
                                )}
                            </div>
                        ))}
                    </div>
                </section>
            )}

            <section className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 overflow-hidden">
                <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between gap-3">
                    <div>
                        <h2 className="text-base font-bold text-gray-900 dark:text-white">Issued consumer VCards</h2>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Cards claimed by your customers</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-orange-50 dark:bg-orange-500/10 text-orange-600 dark:text-orange-300 text-xs font-bold">
                        {cards.length} issued
                    </span>
                </div>

                {loading ? (
                    <p className="p-8 text-center text-sm text-gray-500 dark:text-gray-400">Loading issued cards…</p>
                ) : cards.length === 0 ? (
                    <div className="p-10 text-center">
                        <p className="text-sm font-semibold text-gray-900 dark:text-white">No consumer VCards issued yet</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-md mx-auto">
                            Share your claim link with a customer. Their card appears here as soon as they connect with your business.
                        </p>
                    </div>
                ) : (
                    <div className="divide-y divide-gray-100 dark:divide-gray-800">
                        {cards.map((card) => {
                            const ownerName = [card.owner?.first_name, card.owner?.last_name].filter(Boolean).join(' ') || card.owner?.email || 'Customer'
                            return (
                                <div key={card.id} className="flex flex-col sm:flex-row sm:items-center gap-3 px-5 py-4">
                                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-400 to-orange-600 text-white flex items-center justify-center font-bold shrink-0">
                                        {ownerName.charAt(0).toUpperCase()}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{ownerName}</p>
                                        <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{card.owner?.email || 'No email on file'}</p>
                                    </div>
                                    <div className="text-xs text-gray-500 dark:text-gray-400 sm:text-right">
                                        <p className="font-mono truncate">{card.slug}</p>
                                        <p>Issued {formatDate(card.created_at)}</p>
                                    </div>
                                    <span className={`self-start sm:self-auto px-2 py-0.5 rounded-full text-xs font-bold uppercase ${card.status === 'active' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'}`}>
                                        {card.status}
                                    </span>
                                    <Link
                                        to={`/c/${card.slug}`}
                                        className="self-start sm:self-auto px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
                                    >
                                        View card
                                    </Link>
                                </div>
                            )
                        })}
                    </div>
                )}
            </section>

            <p className="text-xs text-gray-500 dark:text-gray-400">
                Consumers never purchase access directly. Cards are issued through a participating business, campaign, loyalty milestone or invitation — and your plan allowance controls how many consumer VCards you can distribute.
            </p>
        </div>
    )
}

function Stat({ label, value, accent }: { label: string; value: string; accent: string }) {
    return (
        <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4 text-center">
            <p className={`text-xl font-extrabold ${accent}`}>{value}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{label}</p>
        </div>
    )
}
