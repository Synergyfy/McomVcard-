import { useEffect, useState } from 'react'
import { loadSeasons, seasonStatus, splitSeasonIds, type Season } from '../../services/catalogStore'

/* ------------------------------------------------------------------ */
/*  Season countdown — a live D : H : M : S countdown.                 */
/*  Active seasons count down to the end date; upcoming seasons count  */
/*  down to the start date. Ended seasons are ignored. Used by the      */
/*  card previews, season settings and the vcard phone preview.        */
/* ------------------------------------------------------------------ */

function diffParts(target: number, now: number) {
  const ms = Math.max(0, target - now)
  return {
    days: Math.floor(ms / 86400000),
    hours: Math.floor((ms % 86400000) / 3600000),
    minutes: Math.floor((ms % 3600000) / 60000),
    seconds: Math.floor((ms % 60000) / 1000),
  }
}

export function SeasonCountdown({ seasonIds, label, color, size = 'sm', showIdle = false }: {
  seasonIds: string
  label?: string
  color?: string
  size?: 'xs' | 'sm'
  showIdle?: boolean
}) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [])

  const nowDate = new Date(now)
  const all = loadSeasons()
  const selected = splitSeasonIds(seasonIds)
    .map(id => all.find(s => s.id === id))
    .filter((s): s is Season => Boolean(s))

  /* Prefer a season that is running right now, then the soonest upcoming
     season. Ended seasons never drive the countdown. */
  const active = selected.find(s => seasonStatus(s, nowDate) === 'active')
  const upcoming = selected
    .filter(s => seasonStatus(s, nowDate) === 'upcoming')
    .sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime())
  const chosen = active ?? upcoming[0]

  if (!chosen) {
    if (!showIdle) return null
    return (
      <div className="w-full flex items-center justify-center gap-1 text-xs text-gray-600 dark:text-gray-300">
        No season selected
      </div>
    )
  }

  const status = seasonStatus(chosen, nowDate)
  const target = status === 'active' ? chosen.endDate : chosen.startDate
  const { days, hours, minutes, seconds } = diffParts(new Date(target).getTime(), now)
  const cells = [
    { v: days, l: 'd' },
    { v: hours, l: 'h' },
    { v: minutes, l: 'm' },
    { v: seconds, l: 's' },
  ]
  const accent = color || chosen.color || '#F97316'
  const displayLabel = label?.trim() || (status === 'active' ? 'Season ends in' : 'Season starts in')

  return (
    <div className="w-full">
      <div className="flex items-center justify-between gap-1">
        <p className="truncate font-semibold text-xs" style={{ color: accent }}>
          {displayLabel}
        </p>
        <p className="truncate font-semibold opacity-80 text-xs" style={{ color: accent }} title={chosen.name}>
          {chosen.name}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-0.5 mt-0.5">
        {cells.map((c, i) => (
          <span key={c.l} className="flex items-center gap-0.5">
            <span
              className={`rounded-[2px] font-mono font-bold text-white flex items-center justify-center text-xs ${size === 'xs' ? 'min-w-5 h-4 px-0.5' : 'w-6 h-5'}`}
              style={{ backgroundColor: accent }}
            >
              {String(c.v).padStart(2, '0')}
            </span>
            <span className="text-xs text-current opacity-80">{c.l}</span>
            {i < cells.length - 1 && <span className="mx-0.5 opacity-60">:</span>}
          </span>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Countdown section editor — used by the card and vcard builders.    */
/*  Only upcoming seasons can be selected; running and ended seasons   */
/*  are intentionally unavailable.                                     */
/* ------------------------------------------------------------------ */

export function CountdownSectionBody({ values, setValue }: {
  values: Record<string, string>
  setValue: (key: string, value: string) => void
}) {
  const seasons = loadSeasons().filter(s => seasonStatus(s) === 'upcoming')
  const selected = splitSeasonIds(values.seasonIds)

  const toggle = (id: string) => {
    const next = selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id]
    setValue('seasonIds', next.join(','))
  }

  const inputCls = 'w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-orange-500/40 focus:border-orange-400'

  return (
    <div className="space-y-3">
      <div>
        <label className="flex items-center gap-1 text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">
          Upcoming seasons to count down
          <span className="relative group/tip inline-flex">
            <svg className="w-3.5 h-3.5 text-gray-300 group-hover/tip:text-orange-500 cursor-help" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            <span className="hidden group-hover/tip:block absolute left-1/2 -translate-x-1/2 top-full mt-1 z-30 w-60 rounded-lg bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 text-[10px] leading-snug px-2.5 py-1.5 shadow-lg pointer-events-none">
              {seasons.length === 0
                ? 'No upcoming seasons yet — create a future season under Settings → Seasons to enable a countdown.'
                : 'Running and ended seasons can’t be selected. Upcoming seasons count down to their start date.'}
            </span>
          </span>
        </label>
        {seasons.length === 0 ? null : (
          <div className="flex flex-wrap gap-1.5">
            {seasons.map(s => {
              const on = selected.includes(s.id)
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => toggle(s.id)}
                  title={s.description || `${s.name} · ${new Date(s.startDate).toLocaleDateString('en-GB')} → ${new Date(s.endDate).toLocaleDateString('en-GB')}`}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${on ? 'text-white border-transparent' : 'bg-gray-50 dark:bg-gray-700/50 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-600 hover:border-orange-300'}`}
                  style={on ? { backgroundColor: s.color } : undefined}
                >
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: on ? '#fff' : s.color }} />
                  {s.name}
                </button>
              )
            })}
          </div>
        )}
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Label (optional)</label>
        <input
          type="text"
          value={values.label ?? ''}
          onChange={e => setValue('label', e.target.value)}
          placeholder="e.g. Season starts in"
          className={inputCls}
        />
      </div>

      {selected.length > 0 && (
        <div className="rounded-lg bg-gray-50 dark:bg-gray-700/30 border border-gray-100 dark:border-gray-700 p-3">
          <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">Live preview</label>
          <div className="rounded-md bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-700 p-2">
            <SeasonCountdown seasonIds={values.seasonIds ?? ''} label={values.label || 'Season starts in'} size="sm" showIdle />
          </div>
          <p className="text-xs text-gray-400 mt-1.5">The selected season appears on the card until its countdown finishes.</p>
        </div>
      )}
    </div>
  )
}

/* Resolve a stored season id list into Season objects for display. */
export function resolveSeasons(ids: string[]): Season[] {
  const all = loadSeasons()
  return ids.map(id => all.find(s => s.id === id)).filter((s): s is Season => Boolean(s))
}
