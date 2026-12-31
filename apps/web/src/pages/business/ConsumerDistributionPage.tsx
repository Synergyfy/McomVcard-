import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import QRCode from 'qrcode'
import toast from 'react-hot-toast'
import { businessService, type Business, type ConsumerCardIssuanceItem, type Template, type VCard } from '../../services/businessApi'
import { useCapabilities } from '../../hooks/useCapabilities'
import { copyText } from '../../utils/clipboard'
import { templateAssignmentTiers } from '../../services/templateAssignment'
import { fillPersonalizationDeep } from '../../services/personalization'
import ScrollingVCard from '../../components/common/ScrollingVCard'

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
    const [copied, setCopied] = useState(false)
    const [pickerOpen, setPickerOpen] = useState(false)
    const [pickerStep, setPickerStep] = useState<'select' | 'preview'>('select')
    const [issueError, setIssueError] = useState('')
    const [loading, setLoading] = useState(true)
    const { capabilities } = useCapabilities()
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const copiedTimer = useRef<number | null>(null)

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
            setIssueTemplateId((current) => consumerTemplates.some(t => String(t.id) === current) ? current : '')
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

    useEffect(() => () => {
        if (copiedTimer.current) window.clearTimeout(copiedTimer.current)
    }, [])

    const copyLink = async () => {
        if (!claimUrl) return
        const copiedOk = await copyText(claimUrl)
        if (!copiedOk) {
            toast.error('Could not copy the claim link')
            return
        }
        setCopied(true)
        if (copiedTimer.current) window.clearTimeout(copiedTimer.current)
        copiedTimer.current = window.setTimeout(() => setCopied(false), 2000)
        toast.success('Claim link copied')
    }

    const openTemplatePicker = (event?: React.FormEvent) => {
        event?.preventDefault()
        if (!business || issuing) return
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(issueEmail.trim())) {
            toast.error('Enter a valid customer email first')
            return
        }
        if (templates.length === 0) {
            toast.error('No published Consumer VCard templates are available')
            return
        }
        if (!issueTemplateId || !templates.some(t => String(t.id) === issueTemplateId)) {
            setIssueTemplateId(String(templates[0].id))
        }
        setIssueError('')
        setPickerStep('select')
        setPickerOpen(true)
    }

    const sendInvitation = async () => {
        if (!business || issuing || !issueTemplateId) return
        setIssuing(true)
        setIssueError('')
        try {
            const { issuance: created, error } = await businessService.issueConsumerCardWithError(business.id, {
                email: issueEmail.trim(),
                template_id: issueTemplateId,
            })
            if (!created) {
                setIssueError(error || 'Could not issue that card invitation')
                toast.error(error || 'Could not issue that card invitation')
                return
            }
            toast.success(`Invitation sent to ${created.email}`)
            setIssueEmail('')
            setPickerOpen(false)
            setPickerStep('select')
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

    const selectedTemplate = templates.find(t => String(t.id) === issueTemplateId)
    const selectedLevels = selectedTemplate ? templateAssignmentTiers(selectedTemplate.content) : []
    const previewSections = selectedTemplate
        ? fillPersonalizationDeep(templatePreviewSections(selectedTemplate))
        : []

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
                                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white transition-colors disabled:opacity-50 ${
                                    copied ? 'bg-emerald-600' : 'bg-orange-500 hover:bg-orange-600'
                                }`}
                            >
                                {copied ? (
                                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                    </svg>
                                ) : (
                                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 5H6a2 2 0 00-2 2v11a2 2 0 002 2h9a2 2 0 002-2v-2M8 5a2 2 0 012-2h6a2 2 0 012 2v1M8 5a2 2 0 002 2h4a2 2 0 002-2M14 10h4a2 2 0 012 2v7a2 2 0 01-2 2h-4a2 2 0 01-2-2v-7a2 2 0 012-2z" />
                                    </svg>
                                )}
                                {copied ? 'Copied' : 'Copy claim link'}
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
                        Enter the customer’s email, choose one of your published Consumer VCard templates, preview it, then send the invitation.
                    </p>
                </div>

                {templates.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-4 py-3">
                        <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">No published Consumer VCard templates yet</p>
                        <p className="text-xs text-amber-700/80 dark:text-amber-300/80 mt-1">
                            Ask your Admin to publish one under Admin → VCard Management → Consumer VCard Templates. It will then appear in the template picker.
                        </p>
                    </div>
                ) : (
                    <form onSubmit={openTemplatePicker} className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
                        <input
                            type="email"
                            required
                            value={issueEmail}
                            onChange={(event) => setIssueEmail(event.target.value)}
                            placeholder="customer@email.com"
                            aria-label="Customer email"
                            className="h-11 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 text-sm text-gray-900 dark:text-white"
                        />
                        <button
                            type="submit"
                            disabled={issuing || remaining === 0}
                            className="h-11 px-4 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold disabled:opacity-50"
                        >
                            Select template
                        </button>
                    </form>
                )}

                {selectedTemplate && (
                    <div className="rounded-xl border border-orange-200 dark:border-orange-500/30 bg-orange-50/60 dark:bg-orange-500/5 px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
                        <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold uppercase tracking-wide text-orange-600 dark:text-orange-400">Selected template</p>
                            <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{selectedTemplate.name}</p>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                {selectedLevels.length ? `Allowed levels: ${selectedLevels.join(', ')}` : 'Allowed for all membership levels'}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => openTemplatePicker()}
                            className="shrink-0 px-3 py-1.5 rounded-lg border border-orange-200 dark:border-orange-500/40 text-xs font-semibold text-orange-700 dark:text-orange-300 hover:bg-orange-100 dark:hover:bg-orange-500/10"
                        >
                            Change template
                        </button>
                    </div>
                )}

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

            {pickerOpen && (
                <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => { if (!issuing) setPickerOpen(false) }}>
                    <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden" onClick={event => event.stopPropagation()}>
                        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-gray-100 dark:border-gray-800">
                            <div>
                                <h2 className="text-base font-bold text-gray-900 dark:text-white">
                                    {pickerStep === 'select' ? 'Select Consumer VCard Template' : 'Preview & Send'}
                                </h2>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                    {pickerStep === 'select'
                                        ? `Choose the template for ${issueEmail.trim() || 'this customer'}.`
                                        : 'Review the card before sending the invitation.'}
                                </p>
                            </div>
                            <button type="button" disabled={issuing} onClick={() => setPickerOpen(false)} className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-40">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                            </button>
                        </div>

                        <div className="flex items-center gap-2 px-5 py-3 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/40">
                            {[{ id: 'select', label: '1. Select template' }, { id: 'preview', label: '2. Preview & send' }].map((step, index) => {
                                const active = pickerStep === step.id
                                const done = pickerStep === 'preview' && step.id === 'select'
                                return (
                                    <div key={step.id} className="flex items-center gap-2">
                                        {index > 0 && <span className="w-6 h-px bg-gray-300 dark:bg-gray-700" />}
                                        <span className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-semibold ${active ? 'bg-orange-500 text-white' : done ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'text-gray-400'}`}>
                                            {done ? '✓' : index + 1}. {step.label.replace(/^\d+\.\s*/, '')}
                                        </span>
                                    </div>
                                )
                            })}
                        </div>

                        <div className="flex-1 overflow-y-auto p-5">
                            {pickerStep === 'select' ? (
                                <div className="space-y-3">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        {templates.map((template) => {
                                            const selected = String(template.id) === issueTemplateId
                                            const levels = templateAssignmentTiers(template.content)
                                            return (
                                                <button
                                                    key={template.id}
                                                    type="button"
                                                    onClick={() => setIssueTemplateId(String(template.id))}
                                                    className={`text-left rounded-xl border p-3 transition-colors ${selected
                                                        ? 'border-orange-400 bg-orange-50 dark:bg-orange-500/10 ring-2 ring-orange-200 dark:ring-orange-500/30'
                                                        : 'border-gray-200 dark:border-gray-700 hover:border-orange-300 dark:hover:border-orange-500/40'}`}
                                                >
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div className="min-w-0">
                                                            <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{template.name}</p>
                                                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{template.category || 'Consumer VCard'}</p>
                                                        </div>
                                                        <span className={`mt-0.5 w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center ${selected ? 'border-orange-500' : 'border-gray-300 dark:border-gray-600'}`}>
                                                            {selected && <span className="w-2 h-2 rounded-full bg-orange-500" />}
                                                        </span>
                                                    </div>
                                                    <span className={`inline-block mt-2 px-2 py-0.5 rounded-full text-xs font-medium ${levels.length ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'}`}>
                                                        {levels.length ? levels.join(', ') : 'All membership levels'}
                                                    </span>
                                                </button>
                                            )
                                        })}
                                    </div>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
                                    <div className="rounded-2xl bg-gradient-to-b from-gray-100 to-gray-200 dark:from-gray-800 dark:to-gray-900 p-4 flex justify-center">
                                        {previewSections.length > 0 ? (
                                            <ScrollingVCard sections={previewSections} widthClass="w-[280px]" heightClass="h-[52vh]" />
                                        ) : (
                                            <div className="w-[280px] h-[52vh] rounded-2xl border border-dashed border-gray-300 dark:border-gray-600 flex flex-col items-center justify-center text-center p-6">
                                                <p className="text-sm font-bold text-gray-700 dark:text-gray-200">{selectedTemplate?.name}</p>
                                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">This template has no preview sections.</p>
                                            </div>
                                        )}
                                    </div>
                                    <div className="space-y-4">
                                        <div className="rounded-xl border border-gray-200 dark:border-gray-700 p-4">
                                            <p className="text-xs font-bold uppercase tracking-wide text-gray-400 mb-2">Invitation details</p>
                                            <div className="space-y-2 text-sm">
                                                <div className="flex justify-between gap-3"><span className="text-gray-500 dark:text-gray-400">Customer</span><span className="font-medium text-gray-900 dark:text-white break-all text-right">{issueEmail.trim()}</span></div>
                                                <div className="flex justify-between gap-3"><span className="text-gray-500 dark:text-gray-400">Template</span><span className="font-medium text-gray-900 dark:text-white text-right">{selectedTemplate?.name}</span></div>
                                                <div className="flex justify-between gap-3"><span className="text-gray-500 dark:text-gray-400">Membership levels</span><span className="font-medium text-gray-900 dark:text-white text-right">{selectedLevels.length ? selectedLevels.join(', ') : 'All levels'}</span></div>
                                            </div>
                                        </div>
                                        <p className="text-xs text-gray-500 dark:text-gray-400">
                                            If this email already belongs to a customer, their membership level is checked before the invitation is sent. If they do not have an account yet, the same check runs when they sign up and claim the card.
                                        </p>
                                    </div>
                                </div>
                            )}

                            {issueError && (
                                <p role="alert" className="mt-3 rounded-lg border border-red-100 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400">
                                    {issueError}
                                </p>
                            )}
                        </div>

                        <div className="flex items-center justify-between gap-2 px-5 py-3 border-t border-gray-100 dark:border-gray-800 shrink-0">
                            <button
                                type="button"
                                disabled={issuing}
                                onClick={() => {
                                    if (pickerStep === 'preview') { setPickerStep('select'); return }
                                    setPickerOpen(false)
                                }}
                                className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40"
                            >
                                {pickerStep === 'preview' ? 'Back' : 'Cancel'}
                            </button>
                            {pickerStep === 'select' ? (
                                <button
                                    type="button"
                                    disabled={!issueTemplateId}
                                    onClick={() => { setIssueError(''); setPickerStep('preview') }}
                                    className="px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold disabled:opacity-50"
                                >
                                    Preview template
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    disabled={issuing || !issueTemplateId}
                                    onClick={() => void sendInvitation()}
                                    className="px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold disabled:opacity-50"
                                >
                                    {issuing ? 'Sending…' : 'Send invitation'}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}

            <p className="text-xs text-gray-500 dark:text-gray-400">
                Consumers never purchase access directly. Cards are issued through a participating business, campaign, loyalty milestone or invitation — and your plan allowance controls how many consumer VCards you can distribute.
            </p>
        </div>
    )
}

function templatePreviewSections(template: Template): unknown[] {
    const content = template.content as { sections?: unknown[] } | null | undefined
    return Array.isArray(content?.sections) ? content.sections : []
}

function Stat({ label, value, accent }: { label: string; value: string; accent: string }) {
    return (
        <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4 text-center">
            <p className={`text-xl font-extrabold ${accent}`}>{value}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{label}</p>
        </div>
    )
}
