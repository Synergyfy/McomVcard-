import { useEffect, useState } from 'react'
import { comingSoonService, type ComingSoonModule } from '../../services/comingSoon'

interface ComingSoonSectionProps {
  audience: 'business' | 'consumer'
  title?: string
  subtitle?: string
  compact?: boolean
}

export default function ComingSoonSection({
  audience,
  title = 'Ecosystem Extensions',
  subtitle = 'Configured by Admin and ready for upcoming MCOM ecosystem integrations.',
  compact = false,
}: ComingSoonSectionProps) {
  const [modules, setModules] = useState<ComingSoonModule[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    comingSoonService
      .getModules(audience)
      .then((rows) => {
        if (!cancelled) {
          setModules(
            rows
              .filter((m) => m.is_visible !== false)
              .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0)),
          )
        }
      })
      .catch(() => {
        if (!cancelled) setModules([])
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [audience])

  if (loading || modules.length === 0) return null

  return (
    <section className={compact ? 'space-y-3' : 'bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm p-5 space-y-4'}>
      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-gray-900 dark:text-white">{title}</h2>
          <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200 text-xs font-semibold">
            {modules.length} {modules.length === 1 ? 'module' : 'modules'}
          </span>
        </div>
        {subtitle && <p className="text-xs text-gray-600 dark:text-gray-300 mt-0.5">{subtitle}</p>}
      </div>

      <div className={`grid gap-3 ${compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'}`}>
        {modules.map((mod) => (
          <div
            key={mod.id || mod.key}
            className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-800/60 p-4 flex flex-col justify-between gap-3"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-bold text-gray-900 dark:text-white">{mod.title}</h3>
                <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200 text-xs font-semibold">
                  {mod.badge_text || 'Coming Soon'}
                </span>
              </div>
              <p className="text-xs text-gray-600 dark:text-gray-300 mt-1.5 leading-relaxed">
                {mod.custom_message}
              </p>
            </div>
            {mod.cta_label && (
              <div className="pt-2 border-t border-gray-200/70 dark:border-gray-700/70 flex items-center justify-between">
                <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">{mod.cta_label}</span>
                <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Managed by Admin</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
