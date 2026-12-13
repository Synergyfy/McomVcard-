interface NotificationBadgeProps {
    count: number
    dot?: boolean
    className?: string
}

export default function NotificationBadge({ count, dot = false, className = '' }: NotificationBadgeProps) {
    if (!dot && count <= 0) return null
    return (
        <span className={`relative inline-flex shrink-0 ${className}`}>
            {dot ? (
                <span className="w-2 h-2 rounded-full bg-red-500" aria-label={`${count} unread`} />
            ) : (
                <span
                    className="min-w-5 h-5 px-1.5 rounded-full bg-red-600 text-white text-xs font-bold flex items-center justify-center"
                    aria-label={`${count} unread`}
                >
                    {count > 99 ? '99+' : count}
                </span>
            )}
        </span>
    )
}
