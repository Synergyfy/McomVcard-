import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import BottomSheet from '../../components/business/primitives/BottomSheet'
import {
  businessService,
  type AvailabilitySlot,
  type BookingRule,
  type BusinessService,
} from '../../services/businessApi'

interface AppointmentBookingSettingsProps {
  open: boolean
  onClose: () => void
  businessId: string
  onSaved: () => void
}

type DayRow = { day: number; open: boolean; start: string; end: string }

const DAYS: { day: number; label: string }[] = [
  { day: 1, label: 'Monday' },
  { day: 2, label: 'Tuesday' },
  { day: 3, label: 'Wednesday' },
  { day: 4, label: 'Thursday' },
  { day: 5, label: 'Friday' },
  { day: 6, label: 'Saturday' },
  { day: 0, label: 'Sunday' },
]

const DEFAULT_SCHEDULE: DayRow[] = DAYS.map(({ day }) => ({
  day,
  open: day !== 0 && day !== 6,
  start: '09:00',
  end: '17:00',
}))

const DEFAULT_RULE: BookingRule = {
  id: null,
  business_id: null,
  enabled: true,
  default_duration: 60,
  buffer: 15,
  lead_time_hours: 24,
  advance_window_days: 30,
  require_payment: false,
  confirmation_message: '',
  cancellation_policy: '',
}

interface EditableService {
  id: string
  name: string
  duration: number
  price: string
  isNew: boolean
}

const inputCls = 'w-full min-h-[44px] rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2.5 text-sm text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-orange-500'
const labelCls = 'mb-1.5 block text-xs font-semibold text-gray-500 dark:text-gray-400'

export default function AppointmentBookingSettings({ open, onClose, businessId, onSaved }: AppointmentBookingSettingsProps) {
  const [rules, setRules] = useState<BookingRule>(DEFAULT_RULE)
  const [schedule, setSchedule] = useState<DayRow[]>(DEFAULT_SCHEDULE)
  const [services, setServices] = useState<EditableService[]>([])
  const [originalServices, setOriginalServices] = useState<BusinessService[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return

    let cancelled = false
    setLoading(true)

    Promise.all([
      businessService.getBookingRules(businessId),
      businessService.getAvailability(businessId),
      businessService.getServices(businessId),
    ]).then(([rule, availability, loadedServices]) => {
      if (cancelled) return

      setRules(rule ?? DEFAULT_RULE)
      setSchedule(mergeSchedule(availability))
      setServices(loadedServices.map((service) => ({
        id: service.id,
        name: service.name,
        duration: service.duration ?? 60,
        price: service.price != null ? String(service.price) : '',
        isNew: false,
      })))
      setOriginalServices(loadedServices)
      setLoading(false)
    })

    return () => { cancelled = true }
  }, [open, businessId])

  const openDays = useMemo(() => schedule.filter((row) => row.open).length, [schedule])

  const save = async () => {
    if (openDays === 0) {
      toast.error('Open at least one day so customers can book.')
      return
    }

    const badDay = schedule.find((row) => row.open && row.start >= row.end)
    if (badDay) {
      toast.error(`${DAYS.find((day) => day.day === badDay.day)?.label}: opening time must be before closing time.`)
      return
    }

    const badService = services.find((service) => !service.name.trim())
    if (badService) {
      toast.error('Every service needs a name.')
      return
    }

    setSaving(true)

    try {
      const savedRule = await businessService.saveBookingRules(businessId, rules, {
        enabled: rules.enabled,
        default_duration: rules.default_duration,
        buffer: rules.buffer,
        lead_time_hours: rules.lead_time_hours,
        advance_window_days: rules.advance_window_days,
        require_payment: rules.require_payment,
        confirmation_message: rules.confirmation_message || null,
        cancellation_policy: rules.cancellation_policy || null,
      })

      if (!savedRule) {
        toast.error('Could not save booking rules.')
        return
      }

      await businessService.saveAvailability(
        businessId,
        schedule.map((row) => ({
          day_of_week: row.day,
          start_time: row.start,
          end_time: row.end,
          is_closed: !row.open,
        })),
      )

      const keptIds = new Set(services.filter((service) => !service.isNew).map((service) => service.id))
      const removed = originalServices.filter((service) => !keptIds.has(service.id))

      await Promise.all(removed.map((service) => businessService.removeService(service.id)))

      for (const service of services) {
        const payload = {
          name: service.name.trim(),
          duration: service.duration,
          price: service.price.trim() ? Number(service.price) : undefined,
        }

        if (service.isNew) {
          await businessService.createService(businessId, payload)
        } else {
          await businessService.updateService(service.id, payload)
        }
      }

      toast.success('Booking settings saved')
      onSaved()
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const patchRule = (patch: Partial<BookingRule>) => setRules((current) => ({ ...current, ...patch }))

  const patchDay = (day: number, patch: Partial<DayRow>) =>
    setSchedule((current) => current.map((row) => (row.day === day ? { ...row, ...patch } : row)))

  const patchService = (id: string, patch: Partial<EditableService>) =>
    setServices((current) => current.map((service) => (service.id === id ? { ...service, ...patch } : service)))

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Booking settings"
      showClose
      className="md:inset-x-auto md:bottom-8 md:left-1/2 md:w-[min(1080px,calc(100vw-3rem))] md:-translate-x-1/2 md:max-h-[88vh] md:rounded-3xl"
    >
      {loading ? (
        <p className="py-10 text-center text-sm text-gray-400">Loading booking settings…</p>
      ) : (
        <div className="space-y-5 lg:grid lg:grid-cols-12 lg:items-start lg:gap-x-6 lg:gap-y-5 lg:space-y-0">
          <label className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 bg-gray-50 px-4 py-3 dark:border-gray-700 dark:bg-gray-800 lg:col-span-12">
            <span>
              <span className="block text-sm font-semibold text-gray-900 dark:text-white">Accept online bookings</span>
              <span className="block text-xs text-gray-500 dark:text-gray-400">Shows the booking widget on your public card.</span>
            </span>
            <button
              type="button"
              onClick={() => patchRule({ enabled: !rules.enabled })}
              aria-pressed={rules.enabled}
              className={`h-6 w-11 shrink-0 rounded-full transition-colors ${rules.enabled ? 'bg-orange-500' : 'bg-gray-300 dark:bg-gray-600'}`}
            >
              <span className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${rules.enabled ? 'translate-x-5' : 'translate-x-0.5'}`} />
            </button>
          </label>

          <section className="lg:col-span-7 lg:rounded-2xl lg:border lg:border-gray-100 lg:bg-gray-50/50 lg:p-5 dark:border-gray-700 dark:lg:bg-gray-800/30">
            <div className="mb-3">
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">Booking rules</h3>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">Control appointment length, notice period and how customers book.</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Slot duration" value={rules.default_duration} suffix="min" onChange={(value) => patchRule({ default_duration: value })} />
              <NumberField label="Buffer between slots" value={rules.buffer} suffix="min" min={0} onChange={(value) => patchRule({ buffer: value })} />
              <NumberField label="Minimum notice" value={rules.lead_time_hours} suffix="hrs" min={0} onChange={(value) => patchRule({ lead_time_hours: value })} />
              <NumberField label="Book up to" value={rules.advance_window_days} suffix="days" min={1} onChange={(value) => patchRule({ advance_window_days: value })} />
            </div>
            <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-gray-100 bg-white px-4 py-3 dark:border-gray-700 dark:bg-gray-800">
              <span>
                <span className="block text-sm font-medium text-gray-700 dark:text-gray-200">Require payment to confirm</span>
                <span className="block text-xs text-gray-500 dark:text-gray-400">Customers pay before their appointment is confirmed.</span>
              </span>
              <button
                type="button"
                onClick={() => patchRule({ require_payment: !rules.require_payment })}
                aria-pressed={rules.require_payment}
                className={`h-6 w-11 shrink-0 rounded-full transition-colors ${rules.require_payment ? 'bg-orange-500' : 'bg-gray-300 dark:bg-gray-600'}`}
              >
                <span className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${rules.require_payment ? 'translate-x-5' : 'translate-x-0.5'}`} />
              </button>
            </div>
            <div className="mt-3 space-y-3 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
              <div>
                <label className={labelCls}>Confirmation message</label>
                <textarea rows={2} value={rules.confirmation_message ?? ''} onChange={(event) => patchRule({ confirmation_message: event.target.value })} className={`${inputCls} resize-none`} placeholder="Thanks! We'll confirm your appointment shortly." />
              </div>
              <div>
                <label className={labelCls}>Cancellation policy</label>
                <textarea rows={2} value={rules.cancellation_policy ?? ''} onChange={(event) => patchRule({ cancellation_policy: event.target.value })} className={`${inputCls} resize-none`} placeholder="Please give at least 24 hours notice to cancel." />
              </div>
            </div>
          </section>

          <section className="lg:col-span-5 lg:rounded-2xl lg:border lg:border-gray-100 lg:bg-gray-50/50 lg:p-5 dark:border-gray-700 dark:lg:bg-gray-800/30">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-gray-900 dark:text-white">Weekly hours</h3>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">When customers can book appointments.</p>
              </div>
              <span className="text-xs font-medium text-gray-500 dark:text-gray-400">{openDays} open {openDays === 1 ? 'day' : 'days'}</span>
            </div>
            <div className="space-y-2">
              {DAYS.map(({ day, label }) => {
                const row = schedule.find((item) => item.day === day) ?? { day, open: false, start: '09:00', end: '17:00' }
                return (
                  <div key={day} className="rounded-xl border border-gray-100 bg-white p-3 dark:border-gray-700 dark:bg-gray-800/60">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-gray-800 dark:text-gray-100">{label}</span>
                      <button
                        type="button"
                        onClick={() => patchDay(day, { open: !row.open })}
                        className={`rounded-full px-2.5 py-1 text-xs font-bold ${row.open ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10' : 'bg-rose-50 text-rose-500 dark:bg-rose-500/10'}`}
                      >
                        {row.open ? 'Open' : 'Closed'}
                      </button>
                    </div>
                    {row.open && (
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <input type="time" value={row.start} onChange={(event) => patchDay(day, { start: event.target.value })} className={inputCls} aria-label={`${label} opening time`} />
                        <input type="time" value={row.end} onChange={(event) => patchDay(day, { end: event.target.value })} className={inputCls} aria-label={`${label} closing time`} />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </section>

          <section className="lg:col-span-12 lg:rounded-2xl lg:border lg:border-gray-100 lg:bg-gray-50/50 lg:p-5 dark:border-gray-700 dark:lg:bg-gray-800/30">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-gray-900 dark:text-white">Services</h3>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">Optional appointment types customers can choose when booking.</p>
              </div>
              <button
                type="button"
                onClick={() => setServices((current) => [...current, { id: `new-${Date.now()}`, name: '', duration: rules.default_duration, price: '', isNew: true }])}
                className="shrink-0 rounded-lg bg-orange-50 px-2.5 py-1.5 text-xs font-bold text-orange-600 hover:bg-orange-100 dark:bg-orange-500/10"
              >
                + Add service
              </button>
            </div>
            <div className="space-y-2 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
              {services.map((service) => (
                <div key={service.id} className="rounded-xl border border-gray-100 bg-white p-3 dark:border-gray-700 dark:bg-gray-800/60">
                  <div className="flex items-center gap-2">
                    <input value={service.name} onChange={(event) => patchService(service.id, { name: event.target.value })} placeholder="Service name" className={inputCls} />
                    <button
                      type="button"
                      onClick={() => setServices((current) => current.filter((item) => item.id !== service.id))}
                      aria-label="Remove service"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10"
                    >
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                    </button>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <NumberField label="Duration" value={service.duration} suffix="min" onChange={(value) => patchService(service.id, { duration: value })} />
                    <div>
                      <label className={labelCls}>Price</label>
                      <input type="number" min={0} step="0.01" value={service.price} onChange={(event) => patchService(service.id, { price: event.target.value })} placeholder="45" className={inputCls} />
                    </div>
                  </div>
                </div>
              ))}
              {services.length === 0 && (
                <p className="rounded-xl border border-dashed border-gray-200 px-3 py-3 text-xs text-gray-400 dark:border-gray-700 lg:col-span-2">
                  No services yet — customers will request a general appointment.
                </p>
              )}
            </div>
          </section>

          <div className="flex gap-2 pb-2 lg:sticky lg:bottom-0 lg:z-10 lg:col-span-12 lg:-mx-4 lg:-mb-4 lg:justify-end lg:border-t lg:border-gray-100 lg:bg-white/95 lg:px-4 lg:pb-4 lg:pt-3 lg:backdrop-blur dark:border-gray-700 dark:lg:bg-gray-900/95">
            <button onClick={onClose} className="min-h-[46px] flex-1 rounded-xl bg-gray-100 px-4 py-3 text-sm font-bold text-gray-700 dark:bg-gray-800 dark:text-gray-200 lg:flex-none lg:min-w-[120px]">Cancel</button>
            <button onClick={save} disabled={saving} className="min-h-[46px] flex-1 rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 px-4 py-3 text-sm font-bold text-white shadow-md disabled:opacity-50 lg:flex-none lg:min-w-[150px]">
              {saving ? 'Saving…' : 'Save settings'}
            </button>
          </div>
        </div>
      )}
    </BottomSheet>
  )
}

function mergeSchedule(availability: AvailabilitySlot[]): DayRow[] {
  if (availability.length === 0) return DEFAULT_SCHEDULE

  return DAYS.map(({ day }) => {
    const matches = availability.filter((slot) => slot.day_of_week === day)
    const openSlot = matches.find((slot) => !slot.is_closed)
    return {
      day,
      open: Boolean(openSlot),
      start: (openSlot ?? matches[0])?.start_time?.slice(0, 5) || '09:00',
      end: (openSlot ?? matches[0])?.end_time?.slice(0, 5) || '17:00',
    }
  })
}

function NumberField({ label, value, onChange, suffix, min = 0 }: {
  label: string
  value: number
  onChange: (value: number) => void
  suffix?: string
  min?: number
}) {
  return (
    <div>
      <label className={labelCls}>{label}</label>
      <div className="relative">
        <input
          type="number"
          min={min}
          value={value}
          onChange={(event) => onChange(Math.max(min, Number(event.target.value) || 0))}
          className={inputCls}
        />
        {suffix && <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-gray-400">{suffix}</span>}
      </div>
    </div>
  )
}
