import { useState } from 'react'
import { cardProtectionService, isValidPasscode } from '../../services/cardProtection'
import PasscodeInput from '../consumer/settings/PasscodeInput'

interface ProtectedCardGateProps {
    cardId: string
    hint?: string | null
    onUnlock: (unlockedSections?: unknown[]) => void
}

export default function ProtectedCardGate({ cardId, hint, onUnlock }: ProtectedCardGateProps) {
    const [passcode, setPasscode] = useState('')
    const [error, setError] = useState(false)
    const [checking, setChecking] = useState(false)

    const handleOpen = async () => {
        if (!isValidPasscode(passcode) || checking) return
        setChecking(true)
        try {
            const raw = (await cardProtectionService.unlockPublicCard(cardId, passcode)) as unknown as Record<string, unknown>
            const payload = (raw && typeof raw === 'object' && 'data' in raw ? raw.data : raw) as {
                unlocked?: boolean
                sections?: unknown[]
            }
            if (payload?.unlocked) {
                setError(false)
                onUnlock(Array.isArray(payload.sections) ? payload.sections : undefined)
            } else {
                setError(true)
                setPasscode('')
            }
        } catch {
            setError(true)
            setPasscode('')
        } finally {
            setChecking(false)
        }
    }

    return (
        <div className="rounded-3xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 shadow-lg p-6 sm:p-8 text-center">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-50 dark:bg-amber-500/10 flex items-center justify-center mb-4">
                <svg className="w-8 h-8 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
            </div>
            <p className="text-xs font-bold uppercase tracking-widest text-amber-600 dark:text-amber-400 mb-2">Protected Card</p>
            <h2 className="text-xl font-extrabold text-gray-900 dark:text-white">This card requires a passcode</h2>
            <p className="text-sm text-gray-600 dark:text-gray-300 mt-2">
                Ask the card owner for the 6-digit passcode to continue.
            </p>
            {hint && (
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Hint: {hint}</p>
            )}

            <div className="mt-6 max-w-xs mx-auto">
                <PasscodeInput
                    value={passcode}
                    onChange={(v) => { setPasscode(v); setError(false) }}
                    placeholder="6-digit passcode"
                    className={`w-full h-13 min-h-[52px] px-4 rounded-2xl border-2 bg-gray-50 dark:bg-gray-800 text-sm text-gray-900 dark:text-white outline-none transition-colors text-center font-bold tracking-[0.4em] ${
                        error
                            ? 'border-red-400 focus:border-red-400 focus:ring-2 focus:ring-red-500/20'
                            : 'border-gray-200 dark:border-gray-700 focus:border-accent-500 focus:ring-2 focus:ring-accent-500/20'
                    }`}
                />
                {error && (
                    <p className="text-xs font-semibold text-red-500 mt-2 flex items-center justify-center gap-1.5 animate-fadeIn">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
                        </svg>
                        Incorrect Passcode. Try Again.
                    </p>
                )}
                <button
                    onClick={handleOpen}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleOpen() }}
                    disabled={!isValidPasscode(passcode) || checking}
                    className="mt-3 w-full h-13 min-h-[52px] rounded-2xl bg-accent-500 text-white font-bold disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98] transition-transform"
                >
                    {checking ? 'Checking…' : 'Open Card'}
                </button>
            </div>
        </div>
    )
}
