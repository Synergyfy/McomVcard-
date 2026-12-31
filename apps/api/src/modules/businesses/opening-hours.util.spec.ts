import { parseOpeningHours } from './opening-hours.util'

describe('parseOpeningHours', () => {
  it('parses the Central onboarding per-day format', () => {
    const parsed = parseOpeningHours(
      'Monday: 09:00 - 17:00, Tuesday: 09:00 - 17:00, Wednesday: 09:00 - 17:00, Thursday: 09:00 - 17:00, Friday: 09:00 - 17:00',
    )

    expect(parsed).toEqual([
      { dayOfWeek: 1, opensAt: '09:00', closesAt: '17:00', isClosed: false },
      { dayOfWeek: 2, opensAt: '09:00', closesAt: '17:00', isClosed: false },
      { dayOfWeek: 3, opensAt: '09:00', closesAt: '17:00', isClosed: false },
      { dayOfWeek: 4, opensAt: '09:00', closesAt: '17:00', isClosed: false },
      { dayOfWeek: 5, opensAt: '09:00', closesAt: '17:00', isClosed: false },
    ])
  })

  it('parses weekday ranges and 12-hour shorthand', () => {
    expect(parseOpeningHours('Mon-Fri 9-5')).toEqual([
      { dayOfWeek: 1, opensAt: '09:00', closesAt: '17:00', isClosed: false },
      { dayOfWeek: 2, opensAt: '09:00', closesAt: '17:00', isClosed: false },
      { dayOfWeek: 3, opensAt: '09:00', closesAt: '17:00', isClosed: false },
      { dayOfWeek: 4, opensAt: '09:00', closesAt: '17:00', isClosed: false },
      { dayOfWeek: 5, opensAt: '09:00', closesAt: '17:00', isClosed: false },
    ])

    expect(parseOpeningHours('Mon-Sat 8am-6pm')).toHaveLength(6)
    expect(parseOpeningHours('Mon-Sat 8am-6pm')?.[0]).toEqual({
      dayOfWeek: 1,
      opensAt: '08:00',
      closesAt: '18:00',
      isClosed: false,
    })
  })

  it('parses day lists, closed days and extra intervals', () => {
    expect(parseOpeningHours('Mon, Wed, Fri: 10:00 - 16:00')).toEqual([
      { dayOfWeek: 1, opensAt: '10:00', closesAt: '16:00', isClosed: false },
      { dayOfWeek: 3, opensAt: '10:00', closesAt: '16:00', isClosed: false },
      { dayOfWeek: 5, opensAt: '10:00', closesAt: '16:00', isClosed: false },
    ])

    expect(parseOpeningHours('Sunday: Closed, Monday: 09:00 - 17:00')).toEqual([
      { dayOfWeek: 0, opensAt: null, closesAt: null, isClosed: true },
      { dayOfWeek: 1, opensAt: '09:00', closesAt: '17:00', isClosed: false },
    ])

    expect(parseOpeningHours('Monday: 09:00 - 12:00, 13:00 - 17:00')).toEqual([
      { dayOfWeek: 1, opensAt: '09:00', closesAt: '17:00', isClosed: false },
    ])
  })

  it('expands 24/7 and explicit closed values', () => {
    expect(parseOpeningHours('Open 24/7')).toHaveLength(7)
    expect(parseOpeningHours('Open 24/7')?.[0]).toEqual({
      dayOfWeek: 0,
      opensAt: '00:00',
      closesAt: '23:59',
      isClosed: false,
    })

    expect(parseOpeningHours('Closed')).toHaveLength(7)
    expect(parseOpeningHours('Closed')?.every((day) => day.isClosed)).toBe(true)
    expect(parseOpeningHours('Not specified')).toEqual([])
  })

  it('returns null for missing or unrecognised free text', () => {
    expect(parseOpeningHours(null)).toBeNull()
    expect(parseOpeningHours('whenever we feel like it')).toBeNull()
  })
})
