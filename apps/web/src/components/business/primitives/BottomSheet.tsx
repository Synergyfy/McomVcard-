import type { ReactNode } from 'react'

interface BottomSheetProps {
    open: boolean
    onClose: () => void
    title?: string
    children: ReactNode
    className?: string
    showClose?: boolean
}

export default function BottomSheet({ open, onClose, title, children, className = '', showClose = false }: BottomSheetProps) {
    if (!open) return null

    return (
        <div className="fixed inset-0 z-50">
            <button
                onClick={onClose}
                className="absolute inset-0 bg-black/40 backdrop-blur-sm animate-fadeIn"
                aria-label="Close"
            />
            <div className={`absolute bottom-0 inset-x-0 bg-white dark:bg-gray-900 rounded-t-3xl shadow-2xl pb-safe animate-slideDown max-h-[85vh] overflow-y-auto ${className}`}>
                <div className="flex justify-center pt-3 pb-1 md:hidden">
                    <div className="w-10 h-1 rounded-full bg-gray-300 dark:bg-gray-600" />
                </div>
                {title && (
                    <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-4 py-3 border-b border-gray-100 dark:border-gray-800 bg-white/95 dark:bg-gray-900/95 backdrop-blur">
                        <h2 className="text-base font-semibold text-gray-900 dark:text-white">{title}</h2>
                        {showClose && (
                            <button
                                type="button"
                                onClick={onClose}
                                aria-label="Close dialog"
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-500 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
                            >
                                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                            </button>
                        )}
                    </div>
                )}
                <div className="p-4">{children}</div>
            </div>
        </div>
    )
}