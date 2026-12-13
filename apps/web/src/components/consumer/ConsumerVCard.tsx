import { useEffect, useMemo, useRef, useState } from 'react'
import QRCode from 'qrcode'
import type { ConsumerProfile } from '../../services/consumer'
import { publicCardUrl } from '../../services/publicUrls'
import QRExpandOverlay from './vcard/QRExpandOverlay'

interface ConsumerVCardProps {
    profile: ConsumerProfile
    onTap?: () => void
    seasonLabel?: string
}

function getMembershipGradient(membership: string): string {
    const m = membership.toLowerCase()
    if (m.includes('platinum')) return 'from-slate-700 via-slate-800 to-slate-950'
    if (m.includes('gold')) return 'from-amber-700 via-yellow-800 to-amber-950'
    if (m.includes('silver')) return 'from-slate-600 via-slate-700 to-slate-900'
    return 'from-orange-700 via-amber-800 to-amber-950'
}

function getMembershipBadge(membership: string): string {
    const m = membership.toLowerCase()
    if (m.includes('platinum')) return 'bg-slate-900/60 text-white border-white/35'
    if (m.includes('gold')) return 'bg-amber-950/60 text-white border-white/35'
    if (m.includes('silver')) return 'bg-slate-900/60 text-white border-white/35'
    return 'bg-amber-950/60 text-white border-white/35'
}

export default function ConsumerVCard({ profile, onTap, seasonLabel }: ConsumerVCardProps) {
    const [qrOpen, setQrOpen] = useState(false)
    const qrRef = useRef<HTMLCanvasElement>(null)
    const gradient = getMembershipGradient(profile.membership)
    const badge = getMembershipBadge(profile.membership)

    const qrValue = profile.cardId
        ? publicCardUrl(profile.cardId)
        : (typeof window !== 'undefined' ? window.location.origin : '')

    const connectedBusinesses = useMemo(() => {
        const list: { name: string; isPrimary: boolean }[] = []
        if (profile.primaryIssuingBusiness) list.push({ name: profile.primaryIssuingBusiness, isPrimary: true })
        ;(profile.savedCards || []).forEach((c) => {
            if (!list.some((b) => b.name === c.business)) list.push({ name: c.business, isPrimary: false })
        })
        return list
    }, [profile])

    useEffect(() => {
        if (qrRef.current) {
            QRCode.toCanvas(qrRef.current, qrValue, { width: 92, margin: 1, errorCorrectionLevel: 'H' })
                .catch(() => { /* ignore */ })
        }
    }, [qrValue])

    const handleTap = () => {
        onTap?.()
        setQrOpen(true)
    }

    return (
        <>
            <button
                onClick={handleTap}
                className="w-full text-left group relative overflow-hidden rounded-[28px] p-6 shadow-2xl shadow-black/30 transition-transform active:scale-[0.98] animate-zoomPulse"
            >
                <div className={`absolute inset-0 bg-gradient-to-br ${gradient}`} />
                {/* Animated shine sweep */}
                <div className="absolute inset-0 overflow-hidden rounded-[28px]">
                    <div className="absolute -inset-x-20 top-0 h-full w-44 bg-white/15 blur-2xl rotate-12 animate-shine" />
                </div>
                {/* Decorative circles */}
                <div className="absolute -top-16 -right-16 w-52 h-52 rounded-full bg-white/10 animate-float" />
                <div className="absolute -bottom-24 -left-12 w-60 h-60 rounded-full bg-black/10" />
                <div className="absolute top-1/2 left-1/2 w-72 h-72 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/10" />

                <div className="relative">
                    {/* Top row: badges */}
                    <div className="flex items-center justify-between mb-6">
                        <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider border ${badge}`}>
                            {profile.membership}
                        </span>
                        <span className="px-3 py-1 rounded-full bg-black/25 text-white text-xs font-semibold border border-white/25 capitalize">
                            {seasonLabel || profile.vcardStatus || 'Active'}
                        </span>
                    </div>

                    {/* Card body: identity + QR */}
                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                            <div className="w-16 h-16 rounded-2xl bg-white/20 backdrop-blur flex items-center justify-center text-white text-2xl font-bold border border-white/25 shadow-inner shrink-0">
                                {profile.name.charAt(0)}
                            </div>
                            <div className="min-w-0">
                                <p className="text-white text-lg font-bold leading-tight truncate">{profile.name}</p>
                                <p className="text-white/90 text-xs mt-0.5 font-mono tracking-wide truncate">{profile.cardId}</p>
                                {profile.primaryIssuingBusiness && (
                                    <p className="text-white/90 text-xs mt-1 truncate">Issued by {profile.primaryIssuingBusiness}</p>
                                )}
                            </div>
                        </div>
                        <div className="shrink-0 bg-white rounded-2xl p-2.5 shadow-lg">
                            <canvas ref={qrRef} className="w-[84px] h-[84px]" />
                        </div>
                    </div>

                    {/* Connected businesses */}
                    {connectedBusinesses.length > 0 && (
                        <div className="mt-4">
                            <p className="text-xs uppercase tracking-widest text-white/90 font-bold mb-1.5 flex items-center gap-1.5">
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                                </svg>
                                Connected businesses
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border bg-black/25 border-white/40 text-white min-w-0">
                                    <span className="w-5 h-5 rounded-md bg-white/25 flex items-center justify-center text-xs font-bold shrink-0">
                                        {connectedBusinesses[0].name.charAt(0)}
                                    </span>
                                    <span className="truncate max-w-[130px]">{connectedBusinesses[0].name}</span>
                                    <span className="text-xs uppercase tracking-wider text-white/90 shrink-0">Issuer</span>
                                </span>
                                {connectedBusinesses.length > 1 && (
                                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold border bg-black/20 border-white/30 text-white shrink-0">
                                        +{connectedBusinesses.length - 1}
                                    </span>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Bottom hint */}
                    <div className="mt-6 flex items-center justify-between">
                        <div className="flex items-center gap-2 text-white/95 text-xs">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h.01M5 20h2m-2-4h4m0-8h.01M17 8h.01" />
                            </svg>
                            Tap to show QR code
                        </div>
                        <div className="flex items-center gap-2 text-white/95 text-xs">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7v8a2 2 0 002 2h4m0-10V7a2 2 0 00-2-2H8a2 2 0 00-2 2v10a2 2 0 002 2h4a2 2 0 002-2v-3" />
                            </svg>
                            NFC Ready
                        </div>
                    </div>
                </div>
            </button>

            <QRExpandOverlay open={qrOpen} onClose={() => setQrOpen(false)} profile={profile} />
        </>
    )
}
