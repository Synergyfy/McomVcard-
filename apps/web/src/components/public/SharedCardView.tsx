import { useEffect, useState, useMemo, type ReactNode } from 'react'
import toast from 'react-hot-toast'
import type { ConsumerProfile } from '../../services/consumer'
import type { CardProtectionState, ProtectedSectionKey } from '../../services/cardProtection'
import { businessService, type VCardSocialLink } from '../../services/businessApi'
import { publicCardUrl } from '../../services/publicUrls'
import type { ShareableContentItem } from '../../types'
import ProtectedCardGate from './ProtectedCardGate'
import ConsumerVCard from '../consumer/ConsumerVCard'
import { SectionCard, Row, ProtectedDivider, SECTION_STYLES } from './sharedCardSections'

interface SharedCardViewProps {
    profile: ConsumerProfile
    protection: CardProtectionState
    socialLinks?: VCardSocialLink[]
}

interface SectionDef {
    key: ProtectedSectionKey
    title: string
    icon: string
    color: string
    content: ReactNode
}

const CONTENT_META_KEYS = new Set(['order', 'centre', 'blocks', 'layout', 'face', 'fontSize', 'locked', 'blocksAllowed'])

/**
 * Config-only fields are never rendered as visitor-facing copy. The Share and
 * QR sections are shown by dedicated UI (top share bar / card QR), so their
 * builder settings must not leak into the public section list.
 */
const CONFIG_ONLY_KEYS = new Set([
    'shareLabel',
    'downloadLabel',
    'qrMode',
    'qrSize',
    'qrType',
    'heading',
    'qrPosition',
    'qrDestination',
    'qrDynamic',
    'qrImage',
    'qrColor',
    'qrBgColor',
    'qrLogo',
    'qrStyle',
    'button',
    'buttonLabel',
    'buttonUrl',
    'url',
])

const FIELD_LABELS: Record<string, string> = {
    name: 'Name',
    designation: 'Designation',
    description: 'About',
    label: 'Label',
    value: 'Value',
    title: 'Title',
    email: 'Email',
    phone: 'Phone',
    location: 'Location',
    website: 'Website',
    address: 'Address',
    price: 'Price',
    company: 'Company',
}

function humanLabel(key: string): string {
    if (FIELD_LABELS[key]) return FIELD_LABELS[key]
    const spaced = key
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .replace(/[_-]+/g, ' ')
        .trim()
    return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : key
}

function asText(value: unknown): string | null {
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (typeof value === 'number' && Number.isFinite(value)) return String(value)
    return null
}

type ContentIcon = 'phone' | 'email' | 'location' | 'share'

function contactIcon(type: string | null | undefined): ContentIcon | undefined {
    const value = String(type || '').toLowerCase()
    if (value.includes('phone') || value.includes('mobile') || value.includes('tel')) return 'phone'
    if (value.includes('mail') || value.includes('email')) return 'email'
    if (value.includes('location') || value.includes('address') || value.includes('map')) return 'location'
    if (value.includes('website') || value.includes('web') || value.includes('link')) return 'share'
    return undefined
}

interface ContentRow {
    title: string
    desc?: string
    value?: string
    icon?: ContentIcon
    href?: string
}

/**
 * Turn a builder section's `values`/`items` into visitor-friendly rows. The
 * builder stores internal field keys; rendering those keys directly (the old
 * behaviour) leaked strings like "shareLabel" and "qrMode" onto public cards.
 */
function contentRows(schemaId: string, content: Record<string, unknown>): ContentRow[] {
    const schema = String(schemaId || '').toLowerCase()
    if (schema === 'share' || schema === 'qr' || schema === 'social') return []

    const valuesRaw = content && typeof content.values === 'object' ? content.values : {}
    const itemsRaw = content && typeof content.items === 'object' ? content.items : {}
    const values = (valuesRaw || {}) as Record<string, unknown>
    const items = (itemsRaw || {}) as Record<string, unknown>
    const rows: ContentRow[] = []

    // Contact cards: { type, label, value }
    if (Array.isArray(items.cards)) {
        for (const card of items.cards) {
            if (!card || typeof card !== 'object') continue
            const entry = card as Record<string, unknown>
            const value = asText(entry.value)
            if (!value) continue
            const label = asText(entry.label) ?? asText(entry.type)
            const icon = contactIcon(label ?? asText(entry.type))
            const href =
                icon === 'email'
                    ? `mailto:${value}`
                    : icon === 'phone'
                      ? `tel:${value.replace(/\s+/g, '')}`
                      : icon === 'share'
                        ? value
                        : undefined
            rows.push({ title: value, desc: label ?? undefined, icon, href })
        }
    }

    // Service / product / benefit cards: { icon, title, description, price }
    if (Array.isArray(items.items)) {
        for (const item of items.items) {
            if (!item || typeof item !== 'object') continue
            const entry = item as Record<string, unknown>
            const title = asText(entry.title) ?? asText(entry.name)
            const desc = asText(entry.description) ?? asText(entry.summary)
            const value = asText(entry.price) ?? asText(entry.value)
            if (!title && !desc) continue
            rows.push({ title: title ?? 'Details', desc: desc ?? undefined, value: value ?? undefined })
        }
    }

    // Profile values are rendered once, without repeating the label "name".
    if (schema === 'profile') {
        const name = asText(values.name)
        const designation = asText(values.designation)
        const description = asText(values.description)
        if (name || designation || description) {
            rows.push({
                title: name ?? 'Member',
                desc: [designation, description].filter(Boolean).join(' · ') || undefined,
            })
        }
    }

    // Remaining scalar values, using human labels.
    for (const [key, raw] of Object.entries(values)) {
        if (CONTENT_META_KEYS.has(key) || CONFIG_ONLY_KEYS.has(key)) continue
        if (schema === 'profile' && ['name', 'designation', 'description'].includes(key)) continue
        if (raw && typeof raw === 'object') continue
        const value = asText(raw)
        if (!value) continue
        rows.push({ title: humanLabel(key), value })
    }

    return rows
}


const SECTION_KEYS: ProtectedSectionKey[] = ['services', 'appointments', 'wallet', 'rewards', 'exchange', 'redeem', 'offers']

function sectionKeyFor(schemaId: string): ProtectedSectionKey {
    const normalized = String(schemaId || '').toLowerCase().replace(/[^a-z]/g, '')
    if (normalized.includes('appointment') || normalized.includes('booking')) return 'appointments'
    if (normalized.includes('wallet')) return 'wallet'
    if (normalized.includes('reward')) return 'rewards'
    if (normalized.includes('exchange')) return 'exchange'
    if (normalized.includes('redeem')) return 'redeem'
    if (normalized.includes('offer') || normalized.includes('promotion')) return 'offers'
    return SECTION_KEYS.includes(normalized as ProtectedSectionKey) ? (normalized as ProtectedSectionKey) : 'services'
}

function ExpiredNotice() {
    return (
        <div className="rounded-3xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 shadow-lg p-6 sm:p-8 text-center">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-red-50 dark:bg-red-500/10 flex items-center justify-center mb-4">
                <svg className="w-8 h-8 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
            </div>
            <p className="text-xs font-bold uppercase tracking-widest text-red-700 dark:text-red-400 mb-2">Access Expired</p>
            <h2 className="text-xl font-extrabold text-gray-900 dark:text-white">Temporary access has expired</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
                The card owner set a time limit on this link. Ask them to renew access before you can open the card again.
            </p>
        </div>
    )
}

export default function SharedCardView({ profile, protection, socialLinks = [] }: SharedCardViewProps) {
    const [unlocked, setUnlocked] = useState(false)
    const [unlockedRawSections, setUnlockedRawSections] = useState<ConsumerProfile['sharedSections']>([])
    const [localShareContent, setLocalShareContent] = useState<ShareableContentItem[]>([])
    const [copiedShare, setCopiedShare] = useState(false)
    const enabled = protection.enabled
    const expired = enabled && protection.expiresAt !== null && Date.now() > new Date(protection.expiresAt).getTime()

    useEffect(() => {
        let cancelled = false
        businessService
            .listShareableContent(
                profile.primaryIssuingBusinessId ? { business_id: profile.primaryIssuingBusinessId } : undefined,
            )
            .then((items) => {
                if (!cancelled) setLocalShareContent(items.slice(0, 4))
            })
            .catch(() => {})
        return () => {
            cancelled = true
        }
    }, [profile.primaryIssuingBusinessId])

    const connectedBusinesses = useMemo(() => {
        const list: { name: string; isPrimary: boolean }[] = []
        if (profile.primaryIssuingBusiness) list.push({ name: profile.primaryIssuingBusiness, isPrimary: true })
        ;(profile.savedCards || []).forEach((c) => {
            if (!list.some((b) => b.name === c.business)) list.push({ name: c.business, isPrimary: false })
        })
        return list
    }, [profile])

    const effectiveRawSections = useMemo(() => {
        if (!unlocked || !unlockedRawSections?.length) return profile.sharedSections || []
        const byId = new Map((profile.sharedSections || []).map((s) => [s.id, s]))
        unlockedRawSections.forEach((sec) => byId.set(sec.id, sec))
        return Array.from(byId.values())
    }, [profile.sharedSections, unlocked, unlockedRawSections])

    const sections: SectionDef[] = effectiveRawSections
        .filter((section) => section.enabled !== false)
        .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0))
        .map((section): SectionDef | null => {
            const key = sectionKeyFor(section.schema_id)
            const rows = contentRows(section.schema_id, section.content || {})
            const isProtected = Boolean(enabled && protection.protectedSections[key])
            // Empty sections are noise, but a protected section must survive so
            // the passcode gate still has something to gate.
            if (!rows.length && !isProtected) return null
            return {
                key,
                ...SECTION_STYLES[key],
                title: section.name,
                content: rows.length ? (
                    <>
                        {rows.map((row, index) => (
                            <Row
                                key={`${row.title}-${index}`}
                                title={row.title}
                                desc={row.desc}
                                value={row.value}
                                icon={row.icon}
                                href={row.href}
                            />
                        ))}
                    </>
                ) : null,
            }
        })
        .filter((section): section is SectionDef => section !== null)

    const alwaysSections = expired
        ? []
        : sections.filter((s) => !enabled || !protection.protectedSections[s.key])
    const protectedSections = enabled && !expired ? sections.filter((s) => protection.protectedSections[s.key]) : []

    const shareUrl = profile.cardId ? publicCardUrl(profile.cardId) : (typeof window !== 'undefined' ? window.location.href : '')

    const handleOneTapShare = async (title = `${profile.name}'s MCOM VCard`, url = shareUrl) => {
        if (profile.cardId) {
            businessService.trackCardEvent(profile.cardId, 'share')
        }
        if (typeof navigator !== 'undefined' && navigator.share) {
            try {
                await navigator.share({ title, url })
                return
            } catch {
                // fall through to copy
            }
        }
        try {
            await navigator.clipboard?.writeText(url)
            setCopiedShare(true)
            toast.success('Link copied to share!')
            setTimeout(() => setCopiedShare(false), 2000)
        } catch {
            toast.error('Unable to copy link')
        }
    }

    const safeLink = (raw?: string) => {
        if (!raw) return undefined
        try {
            const parsed = new URL(raw)
            if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.href
        } catch {
            // invalid URL
        }
        return undefined
    }

    return (
        <div className="space-y-5">
            {/* Top Social Sharing Section (distinct Consumer VCard layout) */}
            <section className="rounded-3xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 shadow-sm p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">Consumer Social Hub</p>
                        <h2 className="text-base font-bold text-gray-900 dark:text-white">Share &amp; Connect with {profile.name}</h2>
                    </div>
                    <button
                        type="button"
                        onClick={() => handleOneTapShare()}
                        className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold transition-colors shadow-sm"
                    >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                        </svg>
                        {copiedShare ? 'Link Copied!' : 'One-Tap Share'}
                    </button>
                </div>

                {socialLinks.filter((l) => l.is_active !== false).length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                        {socialLinks
                            .filter((l) => l.is_active !== false)
                            .map((link) => {
                                const href = safeLink(link.url)
                                if (!href) return null
                                return (
                                    <a
                                        key={link.id}
                                        href={href}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-800 text-xs font-semibold text-gray-800 dark:text-gray-200 hover:bg-orange-50 hover:text-orange-700 dark:hover:bg-orange-500/10 dark:hover:text-orange-300 transition-colors"
                                    >
                                        <span className="capitalize">{link.platform}</span>
                                    </a>
                                )
                            })}
                    </div>
                )}
            </section>

            {/* Membership card — always public */}
            <ConsumerVCard profile={profile} />

            {/* Inline Level & Wallet Snapshot */}
            <section className="rounded-3xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 shadow-sm p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                    <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Membership Level</p>
                        <p className="text-base font-extrabold text-gray-900 dark:text-white">{profile.membership}</p>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200 text-xs font-bold capitalize">
                        {profile.membershipStatus}
                    </span>
                </div>
                <div className="grid grid-cols-3 gap-2.5 text-center">
                    <div className="rounded-2xl bg-gray-50 dark:bg-gray-800/60 p-3">
                        <p className="text-sm font-extrabold text-gray-900 dark:text-white">{profile.stats?.scans ?? 0}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">Scans</p>
                    </div>
                    <div className="rounded-2xl bg-gray-50 dark:bg-gray-800/60 p-3">
                        <p className="text-sm font-extrabold text-gray-900 dark:text-white">{connectedBusinesses.length}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">Businesses</p>
                    </div>
                    <div className="rounded-2xl bg-gray-50 dark:bg-gray-800/60 p-3">
                        <p className="text-sm font-extrabold text-gray-900 dark:text-white">{profile.wallet?.vouchers ?? 0}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">eCards</p>
                    </div>
                </div>
            </section>

            {/* Local & Business Shareable Content */}
            {localShareContent.length > 0 && (
                <section className="rounded-3xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 shadow-sm p-5 space-y-3">
                    <div className="flex items-center justify-between">
                        <h2 className="text-base font-bold text-gray-900 dark:text-white">Local &amp; Business Highlights</h2>
                        <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">{localShareContent.length} active</span>
                    </div>
                    <div className="space-y-2.5">
                        {localShareContent.map((item) => {
                            const safeTarget = safeLink(item.target_url ?? undefined)
                            return (
                                <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-gray-50 dark:bg-gray-800/60">
                                    <div className="min-w-0">
                                        <span className="inline-block text-xs font-bold uppercase text-orange-600 dark:text-orange-400">{item.content_type.replace('_', ' ')}</span>
                                        <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{item.title}</p>
                                        {item.summary && <p className="text-xs text-gray-600 dark:text-gray-300 line-clamp-2">{item.summary}</p>}
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => handleOneTapShare(item.title, safeTarget || shareUrl)}
                                        className="shrink-0 px-3 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800"
                                    >
                                        Share
                                    </button>
                                </div>
                            )
                        })}
                    </div>
                </section>
            )}

            {/* Connected businesses — always public */}
            <section className="rounded-3xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 shadow-sm p-5">
                <div className="flex items-center gap-3 mb-4">
                    <span className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                        </svg>
                    </span>
                    <h2 className="text-base font-bold text-gray-900 dark:text-white flex-1">Connected Businesses</h2>
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 text-xs font-bold">{connectedBusinesses.length}</span>
                </div>
                <div className="space-y-2.5">
                    {connectedBusinesses.length === 0 ? (
                        <p className="text-xs text-gray-500 dark:text-gray-400">No connected businesses listed yet.</p>
                    ) : (
                        connectedBusinesses.map((b) => (
                            <div key={b.name} className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-gray-50 dark:bg-gray-800/60">
                                <div className="flex items-center gap-3 min-w-0">
                                    <span className="w-9 h-9 rounded-xl bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 flex items-center justify-center text-sm font-bold text-gray-700 dark:text-gray-200 shrink-0">
                                        {b.name.charAt(0)}
                                    </span>
                                    <div className="min-w-0">
                                        <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{b.name}</p>
                                        {b.isPrimary && <p className="text-xs text-gray-500 dark:text-gray-400">Primary issuing business</p>}
                                    </div>
                                </div>
                                {b.isPrimary && (
                                    <span className="text-xs font-bold uppercase tracking-wide text-accent-600 dark:text-accent-400 shrink-0">Primary</span>
                                )}
                            </div>
                        ))
                    )}
                </div>
            </section>

            {/* Basic contact — always public */}
            <section className="rounded-3xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 shadow-sm p-5">
                <h2 className="text-base font-bold text-gray-900 dark:text-white mb-3">Contact</h2>
                <div className="space-y-2.5">
                    {profile.phone && <Row title={profile.phone} icon="phone" value="Call" href={`tel:${profile.phone.replace(/\s+/g, '')}`} />}
                    {profile.email && <Row title={profile.email} icon="email" value="Email" href={`mailto:${profile.email}`} />}
                    {profile.location && (
                        <Row
                            title={profile.location}
                            icon="location"
                            value="Map"
                            href={`https://maps.google.com/?q=${encodeURIComponent(profile.location)}`}
                        />
                    )}
                    <Row title={`${profile.name} on MCOM`} icon="share" value={copiedShare ? 'Copied!' : 'Share'} onClick={() => handleOneTapShare()} />
                </div>
            </section>

            {expired ? (
                <ExpiredNotice />
            ) : (
                <>
                    {/* Public sections (toggled OFF or protection disabled) */}
                    {alwaysSections.map((s, index) => (
                        <SectionCard key={`${s.key}-${index}`} title={s.title} icon={s.icon} color={s.color} locked={false}>
                            {s.content}
                        </SectionCard>
                    ))}

                    {/* Protected content */}
                    {enabled && protectedSections.length > 0 && (
                        <>
                            <ProtectedDivider />

                            {unlocked ? (
                                <div className="space-y-5 animate-fadeIn">
                                    {protectedSections.map((s, index) => (
                                        <SectionCard key={`${s.key}-${index}`} title={s.title} icon={s.icon} color={s.color} locked>
                                            {s.content}
                                        </SectionCard>
                                    ))}
                                </div>
                            ) : (
                                <ProtectedCardGate
                                    cardId={profile.cardId}
                                    hint={protection.hint}
                                    onUnlock={(secs) => {
                                        if (Array.isArray(secs)) {
                                            setUnlockedRawSections(secs as ConsumerProfile['sharedSections'])
                                        }
                                        setUnlocked(true)
                                    }}
                                />
                            )}
                        </>
                    )}
                </>
            )}
        </div>
    )
}
