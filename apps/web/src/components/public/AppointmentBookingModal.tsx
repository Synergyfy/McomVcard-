import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { useAuth } from '../../contexts/AuthContext'
import {
  publicBookingService,
  type PublicBookingConfig,
  type PublicBookingService,
} from '../../services/publicAppointments'

interface AppointmentBookingModalProps {
  open: boolean
  onClose: () => void
  businessId: string | null | undefined
  businessName: string
}

const isoDate = (date: Date) => date.toISOString().slice(0, 10)

const toMinutes = (value: string) => {
  const [hours, minutes] = value.split(':').map(Number)
  return (Number.isNaN(hours) ? 0 : hours) * 60 + (Number.isNaN(minutes) ? 0 : minutes)
}

/* Pick the first date that actually has a bookable slot after the lead-time.
   Without this the date picker can open on a date where the lead time has
   already consumed every available slot, making the widget look broken. */
function firstAvailableDate(config: PublicBookingConfig | null): string {
  if (!config) return ''
  const duration = config.default_duration || 60
  const start = new Date(Date.now() + (config.lead_time_hours ?? 0) * 60 * 60 * 1000)
  const latest = new Date(Date.now() + (config.advance_window_days ?? 30) * 24 * 60 * 60 * 1000)
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate())
  const availability = config.availability ?? []

  while (cursor.getTime() <= latest.getTime()) {
    const dayOfWeek = cursor.getDay()
    const earliestMinutes = cursor.toDateString() === start.toDateString()
      ? start.getHours() * 60 + start.getMinutes()
      : 0

    const hasSlot = availability.some((slot) => {
      if (slot.day_of_week !== dayOfWeek || slot.is_closed) return false
      const slotStart = toMinutes(slot.start_time)
      const slotEnd = toMinutes(slot.end_time)
      for (let time = slotStart; time + duration <= slotEnd; time += 30) {
        if (time >= earliestMinutes) return true
      }
      return false
    })

    if (hasSlot) return isoDate(cursor)
    cursor.setDate(cursor.getDate() + 1)
  }

  return isoDate(start)
}

const displayTime = (value: string) => {
  const [hours, minutes] = value.split(':').map(Number)
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return value
  const suffix = hours >= 12 ? 'PM' : 'AM'
  return `${hours % 12 === 0 ? 12 : hours % 12}:${String(minutes).padStart(2, '0')} ${suffix}`
}

const money = (price: number | null, currency: string) =>
  price == null ? '' : new Intl.NumberFormat(undefined, { style: 'currency', currency: currency || 'GBP' }).format(price)

export default function AppointmentBookingModal({ open, onClose, businessId, businessName }: AppointmentBookingModalProps) {
  const { user } = useAuth()
  const [config, setConfig] = useState<PublicBookingConfig | null>(null)
  const [loading, setLoading] = useState(false)
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [slots, setSlots] = useState<string[]>([])
  const [serviceId, setServiceId] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [form, setForm] = useState({ name: '', email: '', phone: '', notes: '' })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [booked, setBooked] = useState(false)

  const minDate = useMemo(() => {
    const leadHours = config?.lead_time_hours ?? 0
    return isoDate(new Date(Date.now() + leadHours * 60 * 60 * 1000))
  }, [config?.lead_time_hours])

  const maxDate = useMemo(() => {
    const days = config?.advance_window_days ?? 30
    return isoDate(new Date(Date.now() + days * 24 * 60 * 60 * 1000))
  }, [config?.advance_window_days])

  useEffect(() => {
    if (!open || !businessId) return

    let cancelled = false
    setLoading(true)
    setError('')
    setBooked(false)
    setSlots([])
    setTime('')
    setServiceId('')
    setForm({
      name: user ? [user.first_name, user.last_name].filter(Boolean).join(' ') : '',
      email: user?.email ?? '',
      phone: (user as { phone?: string | null } | null)?.phone ?? '',
      notes: '',
    })

    publicBookingService.getConfig(businessId).then((next) => {
      if (cancelled) return
      setConfig(next)
      if (!next?.enabled) setError('Online booking is not available for this business yet.')
      setDate(firstAvailableDate(next))
      setLoading(false)
    })

    return () => { cancelled = true }
  }, [open, businessId, user])

  useEffect(() => {
    if (!open || !businessId || !date || !config?.enabled) return

    let cancelled = false
    setSlotsLoading(true)
    setTime('')
    publicBookingService.getSlots(businessId, date, serviceId || undefined).then((result) => {
      if (cancelled) return
      setSlots(result?.slots ?? [])
      setSlotsLoading(false)
    })

    return () => { cancelled = true }
  }, [open, businessId, date, serviceId, config?.enabled])

  const services: PublicBookingService[] = config?.services ?? []
  const selectedService = services.find((service) => service.id === serviceId)

  const submit = async () => {
    if (!businessId) return

    if (!form.name.trim()) { setError('Please enter your name.'); return }
    if (!form.email.trim()) { setError('Please enter your email.'); return }
    if (!date) { setError('Please choose a date.'); return }
    if (!time) { setError('Please choose an available time.'); return }

    setSubmitting(true)
    setError('')

    try {
      const result = await publicBookingService.book(businessId, {
        service_id: serviceId || undefined,
        customer_name: form.name.trim(),
        customer_email: form.email.trim(),
        customer_phone: form.phone.trim() || undefined,
        date,
        start_time: time,
        notes: form.notes.trim() || undefined,
      })

      if (!result) {
        setError('That slot is no longer available. Please choose another time.')
        return
      }

      setBooked(true)
      toast.success('Appointment requested')
    } finally {
      setSubmitting(false)
    }
  }

  if (!open) return null

  const inputCls = 'w-full min-h-[46px] rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3.5 py-3 text-sm text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-orange-500'

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Book an appointment">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white shadow-2xl dark:bg-gray-900 sm:rounded-3xl">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-gray-100 bg-white px-5 py-4 dark:border-gray-800 dark:bg-gray-900">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-orange-500">Book an appointment</p>
            <h2 className="mt-0.5 text-lg font-extrabold text-gray-900 dark:text-white">{config?.business.name || businessName}</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close booking"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-500 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        <div className="space-y-5 px-5 py-5">
          {loading && <p className="py-8 text-center text-sm text-gray-400">Loading booking details…</p>}

          {!loading && booked && (
            <div className="space-y-4 py-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10">
                <svg className="h-7 w-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-gray-900 dark:text-white">Request sent</h3>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                  {config?.confirmation_message || `${config?.business.name || businessName} will confirm your appointment shortly.`}
                </p>
                <p className="mt-3 text-sm font-semibold text-gray-700 dark:text-gray-200">
                  {new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })} at {displayTime(time)}
                </p>
              </div>
              <button onClick={onClose} className="min-h-[46px] w-full rounded-xl bg-gray-900 px-4 py-3 text-sm font-bold text-white dark:bg-white dark:text-gray-900">Done</button>
            </div>
          )}

          {!loading && !booked && error && !config?.enabled && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
              {error}
            </div>
          )}

          {!loading && !booked && config?.enabled && (
            <>
              {services.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-semibold text-gray-500 dark:text-gray-400">Choose a service</p>
                  <div className="space-y-2">
                    {services.map((service) => (
                      <button
                        key={service.id}
                        onClick={() => setServiceId(service.id === serviceId ? '' : service.id)}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                          serviceId === service.id
                            ? 'border-orange-400 bg-orange-50 dark:border-orange-500/50 dark:bg-orange-500/10'
                            : 'border-gray-200 bg-white hover:border-gray-300 dark:border-gray-700 dark:bg-gray-800'
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-gray-900 dark:text-white">{service.name}</span>
                          {service.duration != null && <span className="block text-xs text-gray-500 dark:text-gray-400">{service.duration} min</span>}
                        </span>
                        {service.price != null && <span className="shrink-0 text-sm font-bold text-gray-700 dark:text-gray-200">{money(service.price, service.currency)}</span>}
                      </button>
                    ))}
                    <button
                      onClick={() => setServiceId('')}
                      className={`w-full rounded-xl border px-4 py-2.5 text-xs font-semibold ${
                        serviceId === '' ? 'border-orange-400 bg-orange-50 text-orange-700 dark:border-orange-500/50 dark:bg-orange-500/10' : 'border-gray-200 text-gray-500 dark:border-gray-700 dark:text-gray-400'
                      }`}
                    >
                      General appointment
                    </button>
                  </div>
                </div>
              )}

              <div>
                <p className="mb-2 text-xs font-semibold text-gray-500 dark:text-gray-400">Choose a date</p>
                <input
                  type="date"
                  value={date}
                  min={minDate}
                  max={maxDate}
                  onChange={(event) => setDate(event.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold text-gray-500 dark:text-gray-400">Choose a time</p>
                {slotsLoading ? (
                  <p className="rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-400 dark:bg-gray-800">Checking availability…</p>
                ) : slots.length === 0 ? (
                  <p className="rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-500 dark:bg-gray-800 dark:text-gray-400">
                    No times available on this date. Try another day.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {slots.map((slot) => (
                      <button
                        key={slot}
                        onClick={() => setTime(slot)}
                        className={`min-h-[42px] rounded-xl border px-2 py-2 text-xs font-bold transition-colors ${
                          time === slot
                            ? 'border-orange-500 bg-orange-500 text-white'
                            : 'border-gray-200 bg-white text-gray-700 hover:border-orange-300 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200'
                        }`}
                      >
                        {displayTime(slot)}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <p className="text-xs font-semibold text-gray-500 dark:text-gray-400">Your details</p>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Full name" className={inputCls} />
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Email address" className={inputCls} />
                <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Phone (optional)" className={inputCls} />
                <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Anything the business should know? (optional)" rows={2} className={`${inputCls} resize-none`} />
              </div>

              {config.cancellation_policy && (
                <p className="rounded-xl bg-gray-50 px-4 py-3 text-xs leading-relaxed text-gray-500 dark:bg-gray-800 dark:text-gray-400">
                  {config.cancellation_policy}
                </p>
              )}

              {selectedService?.duration != null && time && (() => {
                const endMinutes = (Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) + selectedService.duration) % (24 * 60)
                const endTime = `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`
                return <p className="text-xs text-gray-500 dark:text-gray-400">{selectedService.name} · {displayTime(time)}–{displayTime(endTime)}</p>
              })()}

              {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-400">{error}</p>}

              <button
                onClick={submit}
                disabled={submitting || !time}
                className="min-h-[48px] w-full rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 px-4 py-3 text-sm font-bold text-white shadow-md disabled:opacity-50"
              >
                {submitting ? 'Requesting…' : time ? `Request ${displayTime(time)}` : 'Choose a time'}
              </button>

              {config.require_payment && (
                <p className="text-center text-xs text-gray-500 dark:text-gray-400">The business may ask for payment when confirming your appointment.</p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
