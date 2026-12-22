/**
 * Parser for the free-text `openingHours` value stored on a Central Hub
 * business profile.
 *
 * Central lets owners enter a few different shapes (the onboarding wizard
 * writes "Monday: 09:00 - 17:00, Tuesday: ..." / "Mon-Fri 09:00 - 17:00" /
 * "Open 24/7", and the dashboard editor allows free text such as
 * "Mon-Sat 8am-6pm"). VCard stores structured `business_hours` rows, so we
 * normalise these shapes here.
 */

export interface ParsedBusinessHour {
  /** 0 = Sunday, 6 = Saturday */
  dayOfWeek: number
  opensAt: string | null
  closesAt: string | null
  isClosed: boolean
}

const DAY_VALUES: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tues: 2,
  tue: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thurs: 4,
  thur: 4,
  thu: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
}

const DAY_ALT =
  'sunday|sun|monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat'

const DAY_RANGE_RE = new RegExp(
  `^(${DAY_ALT})\\s*(?:-|–|—|to|through)\\s*(${DAY_ALT})$`,
  'i',
)

const LEADING_DAY_RE = new RegExp(
  `^\\s*((?:${DAY_ALT})(?:\\s*(?:-|–|—|to|through)\\s*(?:${DAY_ALT})|\\s*(?:,|&|/|\\band\\b)\\s*(?:${DAY_ALT}))*)\\s*[:\\-]?\\s*(.*)$`,
  'i',
)

const TIME_TOKEN = '(\\d{1,2}(?::\\d{2})?(?::\\d{2})?\\s*(?:a\\.?m\\.?|p\\.?m\\.?)?)'
const TIME_RANGE_RE = new RegExp(
  `${TIME_TOKEN}\\s*(?:-|–|—|\\bto\\b|\\buntil\\b)\\s*${TIME_TOKEN}`,
  'gi',
)

function parseDayToken(token: string): number | null {
  const key = token.toLowerCase().replace(/\./g, '').trim()
  return Object.prototype.hasOwnProperty.call(DAY_VALUES, key)
    ? DAY_VALUES[key]
    : null
}

function parseDayExpression(expression: string): number[] {
  const cleaned = expression.toLowerCase().replace(/\./g, '').trim()
  if (!cleaned) return []

  if (/^(daily|everyday|every\s+day|all\s+days|7\s+days)$/.test(cleaned)) {
    return [0, 1, 2, 3, 4, 5, 6]
  }
  if (/^(weekdays?|working\s+days?)$/.test(cleaned)) {
    return [1, 2, 3, 4, 5]
  }
  if (/^(weekends?)$/.test(cleaned)) {
    return [6, 0]
  }

  const items = cleaned
    .split(/\s*(?:,|&|\/|\band\b)\s*/i)
    .map((item) => item.trim())
    .filter(Boolean)

  const days = new Set<number>()
  for (const item of items) {
    const range = item.match(DAY_RANGE_RE)
    if (range) {
      const start = parseDayToken(range[1])
      const end = parseDayToken(range[2])
      if (start === null || end === null) continue
      if (start <= end) {
        for (let day = start; day <= end; day += 1) days.add(day)
      } else {
        // Wrapping range such as Sat-Mon.
        for (let day = start; day <= 6; day += 1) days.add(day)
        for (let day = 0; day <= end; day += 1) days.add(day)
      }
      continue
    }

    const single = parseDayToken(item)
    if (single !== null) days.add(single)
  }

  return [...days].sort((a, b) => a - b)
}

function parseTime(raw: string): { hour: number; minute: number; hasMeridiem: boolean } | null {
  const match = raw
    .trim()
    .match(/^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*(a\.?m\.?|p\.?m\.?)?$/i)
  if (!match) return null

  let hour = Number(match[1])
  const minute = Number(match[2] ?? 0)
  if (!Number.isFinite(hour) || !Number.isFinite(minute) || minute > 59) return null

  const meridiem = match[3]?.toLowerCase().replace(/\./g, '')
  if (meridiem) {
    if (hour < 1 || hour > 12) return null
    if (meridiem === 'am') hour = hour === 12 ? 0 : hour
    else hour = hour === 12 ? 12 : hour + 12
  } else {
    if (hour > 24) return null
    if (hour === 24) {
      if (minute > 0) return null
      hour = 23
      return { hour, minute: 59, hasMeridiem: false }
    }
  }

  return { hour, minute, hasMeridiem: Boolean(meridiem) }
}

function formatTime(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

interface ParsedSchedule {
  isClosed: boolean
  opensAt: string | null
  closesAt: string | null
}

function parseSchedule(schedule: string): ParsedSchedule | null {
  const value = schedule.trim()
  if (!value) return null

  if (/\bclosed\b/i.test(value)) {
    return { isClosed: true, opensAt: null, closesAt: null }
  }
  if (/\b24\s*\/\s*7\b|\bopen\s*24\b|\b24\s*hours?\b|\b24h\b/i.test(value)) {
    return { isClosed: false, opensAt: '00:00', closesAt: '23:59' }
  }

  const starts: string[] = []
  const ends: string[] = []
  TIME_RANGE_RE.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = TIME_RANGE_RE.exec(value)) !== null) {
    const start = parseTime(match[1])
    const end = parseTime(match[2])
    if (!start || !end) continue

    const endAdjusted = { ...end }
    // Shorthand such as "9-5" / "Mon-Sat 8am-6pm".
    if (start.hour >= 1 && start.hour <= 12 && endAdjusted.hour <= 11) {
      if (endAdjusted.hour < start.hour || (!endAdjusted.hasMeridiem && start.hasMeridiem)) {
        endAdjusted.hour += 12
      }
    }

    starts.push(formatTime(start.hour, start.minute))
    ends.push(formatTime(endAdjusted.hour, endAdjusted.minute))
  }

  if (starts.length === 0) return null
  starts.sort()
  ends.sort()
  return { isClosed: false, opensAt: starts[0], closesAt: ends[ends.length - 1] }
}

function splitDayAndSchedule(part: string): { days: number[]; schedule: string | null } {
  const trimmed = part.trim()
  if (!trimmed) return { days: [], schedule: null }

  const colonIndex = trimmed.indexOf(':')
  if (colonIndex > 0) {
    const left = trimmed.slice(0, colonIndex).trim()
    if (!/\d/.test(left)) {
      const days = parseDayExpression(left)
      if (days.length > 0) {
        return { days, schedule: trimmed.slice(colonIndex + 1).trim() || null }
      }
    }
  }

  const leading = trimmed.match(LEADING_DAY_RE)
  if (leading) {
    const days = parseDayExpression(leading[1])
    if (days.length > 0) {
      return { days, schedule: leading[2].trim() || null }
    }
  }

  return { days: [], schedule: trimmed }
}

/**
 * Parse a Central opening-hours string into structured per-day rows.
 *
 * Returns:
 * - a sorted array (possibly empty when Central explicitly says there are no
 *   hours / "Not specified"),
 * - `null` when the value is missing or could not be understood, so callers can
 *   avoid wiping valid local hours on a free-text format we don't recognise.
 */
export function parseOpeningHours(input: unknown): ParsedBusinessHour[] | null {
  if (input === null || input === undefined) return null

  const raw = Array.isArray(input)
    ? input.filter((value): value is string => typeof value === 'string').join(', ')
    : String(input)
  const text = raw.trim()
  if (!text) return []
  if (/^(not\s+specified|none|n\/a|unknown|-+)$/i.test(text)) return []

  const allDaysClosed = (): ParsedBusinessHour[] =>
    [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      dayOfWeek,
      opensAt: null,
      closesAt: null,
      isClosed: true,
    }))

  if (/^closed$/i.test(text)) return allDaysClosed()

  if (
    /^(open\s*)?24\s*\/\s*7$/i.test(text) ||
    (/24\s*\/\s*7/i.test(text) && !/\d{1,2}:\d{2}/.test(text)) ||
    (/^(open\s*)?24\s*hours?$/i.test(text) && !/\d{1,2}:\d{2}/.test(text))
  ) {
    return [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      dayOfWeek,
      opensAt: '00:00',
      closesAt: '23:59',
      isClosed: false,
    }))
  }

  const result = new Map<number, ParsedBusinessHour>()
  const pendingDays: number[] = []
  let lastDays: number[] = []
  let recognized = false

  const applySchedule = (days: number[], schedule: ParsedSchedule) => {
    recognized = true
    for (const dayOfWeek of days) {
      const existing = result.get(dayOfWeek)
      if (schedule.isClosed) {
        result.set(dayOfWeek, { dayOfWeek, opensAt: null, closesAt: null, isClosed: true })
        continue
      }
      if (!schedule.opensAt || !schedule.closesAt) continue
      if (existing && !existing.isClosed && existing.opensAt && existing.closesAt) {
        result.set(dayOfWeek, {
          dayOfWeek,
          opensAt: schedule.opensAt < existing.opensAt ? schedule.opensAt : existing.opensAt,
          closesAt: schedule.closesAt > existing.closesAt ? schedule.closesAt : existing.closesAt,
          isClosed: false,
        })
      } else {
        result.set(dayOfWeek, {
          dayOfWeek,
          opensAt: schedule.opensAt,
          closesAt: schedule.closesAt,
          isClosed: false,
        })
      }
    }
  }

  const segments = text
    .replace(/\r/g, '\n')
    .split(/[\n;]+/)
    .map((segment) => segment.trim())
    .filter(Boolean)

  for (const segment of segments) {
    const parts = segment
      .split(/\s*,\s*/)
      .map((part) => part.trim())
      .filter(Boolean)

    for (const part of parts) {
      const { days, schedule } = splitDayAndSchedule(part)
      if (days.length > 0 && schedule) {
        const combined = [...pendingDays, ...days]
        pendingDays.length = 0
        const parsedSchedule = parseSchedule(schedule)
        if (parsedSchedule) {
          applySchedule(combined, parsedSchedule)
          lastDays = combined
        }
        continue
      }

      if (days.length > 0) {
        pendingDays.push(...days)
        continue
      }

      if (schedule) {
        const parsedSchedule = parseSchedule(schedule)
        if (!parsedSchedule) continue
        if (pendingDays.length > 0) {
          applySchedule([...pendingDays], parsedSchedule)
          lastDays = [...pendingDays]
          pendingDays.length = 0
        } else if (lastDays.length > 0) {
          applySchedule(lastDays, parsedSchedule)
        }
      }
    }
  }

  if (!recognized) return null
  return [...result.values()].sort((a, b) => a.dayOfWeek - b.dayOfWeek)
}
