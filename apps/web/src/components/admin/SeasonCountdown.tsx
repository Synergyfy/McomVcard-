import { useEffect, useState } from 'react'
import { loadSeasons, onSeasonsChange, seasonStatus, splitSeasonIds, type Season } from '../../services/catalogStore'

/* ------------------------------------------------------------------ */
/*  Season countdown — a live D : H : M : S countdown.                 */
/*  Only active seasons drive the countdown, which runs to the season's */
/*  end date. Upcoming and ended seasons are ignored. Used by the       */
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

/* The season that currently drives a countdown: the selected active season
   ending soonest. Returns undefined when nothing eligible is selected. */
export function chosenActiveSeason(seasonIds: string, now = new Date()): Season | undefined {
  const all = loadSeasons()
  const selected = splitSeasonIds(seasonIds)
    .map(id => all.find(s => s.id === id))
    .filter((s): s is Season => Boolean(s))
  return selected
    .filter(s => seasonStatus(s, now) === 'active')
    .sort((a, b) => new Date(a.endDate).getTime() - new Date(b.endDate).getTime())[0]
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
  /* Only a season that is running right now drives the countdown — the
     one ending soonest wins. Upcoming and ended seasons are ignored. */
  const chosen = chosenActiveSeason(seasonIds, nowDate)

  if (!chosen) {
    if (!showIdle) return null
    return (
      <div className="w-full flex items-center justify-center gap-1 text-xs text-gray-600 dark:text-gray-300">
        No season selected
      </div>
    )
  }

  const { days, hours, minutes, seconds } = diffParts(new Date(chosen.endDate).getTime(), now)
  const cells = [
    { v: hours, l: 'h' },
    { v: minutes, l: 'm' },
    { v: seconds, l: 's' },
  ]
  const accent = color || chosen.color || '#F97316'
  const displayLabel = label?.trim() || 'Season ends in'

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
      <p className="font-bold leading-tight" style={{ color: accent, fontSize: size === 'xs' ? '13px' : '15px' }}>
        {days} {days === 1 ? 'day' : 'days'} left
      </p>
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
/*  Only active seasons can be selected; upcoming and ended seasons    */
/*  are intentionally unavailable.                                     */
/* ------------------------------------------------------------------ */

export function CountdownSectionBody({ values, setValue }: {
  values: Record<string, string>
  setValue: (key: string, value: string) => void
}) {
  /* Re-read the season store whenever it changes — seasons are fetched
     asynchronously, so the list can arrive after this editor mounts. */
  const [all, setAll] = useState<Season[]>(() => loadSeasons())
  useEffect(() => onSeasonsChange(() => setAll(loadSeasons())), [])

  const seasons = all.filter(s => seasonStatus(s) === 'active')
  const selected = splitSeasonIds(values.seasonIds)
  /* Tabs are single-select — clicking a season makes it the one driving the
     countdown and the preview accent. Clicking it again clears the choice. */
  const chosen = chosenActiveSeason(values.seasonIds)

  const select = (id: string) => {
    setValue('seasonIds', selected.length === 1 && selected[0] === id ? '' : id)
  }

  const inputCls = 'w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-orange-500/40 focus:border-orange-400'

  const fmtDate = (iso: string) => {
    const d = new Date(iso)
    return Number.isFinite(d.getTime()) ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'
  }
  const daysLeft = chosen
    ? Math.max(0, Math.ceil((new Date(chosen.endDate).getTime() - Date.now()) / 86400000))
    : 0

  return (
    <div className="space-y-3">
      <div>
        <label className="flex items-center gap-1 text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">
          Season
          <span className="relative group/tip inline-flex">
            <svg className="w-3.5 h-3.5 text-gray-300 group-hover/tip:text-orange-500 cursor-help" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            <span className="hidden group-hover/tip:block absolute left-1/2 -translate-x-1/2 top-full mt-1 z-30 w-60 rounded-lg bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 text-[10px] leading-snug px-2.5 py-1.5 shadow-lg pointer-events-none">
              Only running seasons can be selected. The countdown runs to the season’s end date.
            </span>
          </span>
        </label>
        {all.length === 0 ? (
          <p className="text-xs text-gray-400 dark:text-gray-500">
            No seasons yet — create one under Settings → Seasons. A season can be selected while today falls between its start and end dates.
          </p>
        ) : seasons.length === 0 ? (
          <p className="text-xs text-gray-400 dark:text-gray-500">
            No active seasons right now — a season counts down while today falls between its start and end dates (Settings → Seasons).
          </p>
        ) : (
          <>
            <div className="flex gap-1 border-b border-gray-200 dark:border-gray-600 overflow-x-auto">
              {seasons.map(s => {
                const on = selected.includes(s.id)
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => select(s.id)}
                    title={s.description || `${s.name} · ${fmtDate(s.startDate)} → ${fmtDate(s.endDate)}`}
                    className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors ${on ? 'border-transparent' : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'}`}
                    style={on ? { color: s.color, borderBottomColor: s.color } : undefined}
                  >
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                    {s.name}
                  </button>
                )
              })}
            </div>
            {chosen && (
              <div className="rounded-lg border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-700/30 p-3 space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full shrink-0" style={{ backgroundColor: chosen.color }} />
                  <span className="text-xs font-bold text-gray-900 dark:text-white">{chosen.name}</span>
                  <span className="text-[10px] font-mono text-gray-400">{chosen.color}</span>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-gray-500 dark:text-gray-400">
                  <span>{fmtDate(chosen.startDate)} → {fmtDate(chosen.endDate)}</span>
                  <span className="font-semibold" style={{ color: chosen.color }}>{daysLeft} {daysLeft === 1 ? 'day' : 'days'} left</span>
                </div>
                {chosen.description && <p className="text-[11px] text-gray-400 dark:text-gray-500">{chosen.description}</p>}
              </div>
            )}
          </>
        )}
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Label (optional)</label>
        <input
          type="text"
          value={values.label ?? ''}
          onChange={e => setValue('label', e.target.value)}
          placeholder="e.g. Season ends in"
          className={inputCls}
        />
      </div>

      {selected.length > 0 && (
        <div className="rounded-lg bg-gray-50 dark:bg-gray-700/30 border border-gray-100 dark:border-gray-700 p-3">
          <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">Live preview</label>
          <div className="rounded-md bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-700 p-2">
            <SeasonCountdown seasonIds={values.seasonIds ?? ''} label={values.label || 'Season ends in'} size="sm" showIdle />
          </div>
          <p className="text-xs text-gray-400 mt-1.5">The selected season appears on the card while it is active, counting down to its end date.</p>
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
