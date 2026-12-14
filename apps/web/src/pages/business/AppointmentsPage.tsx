import { useEffect, useMemo, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import BottomSheet from '../../components/business/primitives/BottomSheet'
import InfoTooltip from '../../components/common/InfoTooltip'
import AppointmentBookingSettings from './AppointmentBookingSettings'
import { businessService, type AppointmentItem, type Business, type BusinessService } from '../../services/businessApi'

type Filter = 'all' | 'pending' | 'confirmed' | 'completed' | 'cancelled'
type ViewMode = 'table' | 'grid'
const filters: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' }, { key: 'pending', label: 'Pending' }, { key: 'confirmed', label: 'Confirmed' },
  { key: 'completed', label: 'Completed' }, { key: 'cancelled', label: 'Cancelled' },
]
const statusStyles: Record<string, string> = {
  pending: 'bg-amber-50 dark:bg-amber-900/20 text-amber-600', confirmed: 'bg-blue-50 dark:bg-blue-900/20 text-blue-600',
  completed: 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600', cancelled: 'bg-gray-100 dark:bg-gray-700 text-gray-500',
}
const AVATARS = ['bg-orange-500', 'bg-blue-500', 'bg-emerald-500', 'bg-purple-500', 'bg-rose-500', 'bg-cyan-500']
const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const todayIso = () => new Date().toISOString().slice(0, 10)
const toDisplayTime = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  if (isNaN(h) || isNaN(m)) return t
  const suffix = h >= 12 ? 'PM' : 'AM'
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${suffix}`
}

export default function AppointmentsPage() {
  const [filter, setFilter] = useState<Filter>('all')
  const [paidOnly, setPaidOnly] = useState(false)
  const [viewMode, setViewMode] = useState<ViewMode>('table')
  const [query, setQuery] = useState('')
  const [appointments, setAppointments] = useState<AppointmentItem[]>([])
  const [business, setBusiness] = useState<Business | null>(null)
  const [services, setServices] = useState<BusinessService[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [showBooking, setShowBooking] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [rescheduleTarget, setRescheduleTarget] = useState<AppointmentItem | null>(null)
  const [rescheduleForm, setRescheduleForm] = useState({ date: todayIso(), time: '10:00' })
  const [rescheduling, setRescheduling] = useState(false)
  const [form, setForm] = useState({ customer: '', email: '', phone: '', serviceId: '', date: todayIso(), time: '10:00', paid: false })
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const businesses = await businessService.getMyBusinesses()
        const first = businesses[0] ?? null
        if (cancelled) return
        setBusiness(first)
        if (first) {
          const [list, svc] = await Promise.all([businessService.getAppointments(first.id), businessService.getServices(first.id)])
          if (!cancelled) { setAppointments(list); setServices(svc) }
        }
      } finally { if (!cancelled) setLoading(false) }
    }
    load()
    return () => { cancelled = true }
  }, [])

  const counts = useMemo<Record<Filter, number>>(() => ({
    all: appointments.length,
    pending: appointments.filter((a) => a.status === 'pending').length,
    confirmed: appointments.filter((a) => a.status === 'confirmed').length,
    completed: appointments.filter((a) => a.status === 'completed').length,
    cancelled: appointments.filter((a) => a.status === 'cancelled').length,
  }), [appointments])

  const list = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return appointments.filter((a) => {
      if (filter !== 'all' && a.status !== filter) return false
      if (paidOnly && !a.is_paid) return false
      if (!needle) return true
      return [a.customer_name, a.customer_email, a.customer_phone, a.service?.name, a.date, a.status]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle))
    })
  }, [appointments, filter, paidOnly, query])

  const statusBadge = (status: AppointmentItem['status']) => (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${statusStyles[status] ?? statusStyles.pending}`}>{status}</span>
  )

  const appointmentActions = (a: AppointmentItem, compact = false, includePaid = true) => {
    const base = compact
      ? 'rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors'
      : 'py-2.5 min-h-[44px] rounded-xl text-xs font-bold transition-colors'
    return (
      <>
        {includePaid && (
          <button
            onClick={() => togglePaid(a)}
            className={`${base} ${a.is_paid ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600' : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600'}`}
          >
            {a.is_paid ? 'Paid' : 'Mark Paid'}
          </button>
        )}
        {a.status !== 'cancelled' && a.status !== 'completed' && (
          <>
            <button
              onClick={() => advanceStatus(a)}
              className={`${base} bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600`}
            >
              {a.status === 'confirmed' ? 'Complete' : 'Confirm'}
            </button>
            <button
              onClick={() => openReschedule(a)}
              className={`${base} bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600`}
            >
              Reschedule
            </button>
            <button
              onClick={() => cancelAppointment(a)}
              className={`${base} bg-rose-50 dark:bg-rose-900/20 text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-900/30`}
            >
              Cancel
            </button>
          </>
        )}
      </>
    )
  }

  const togglePaid = async (a: AppointmentItem) => {
    const updated = await businessService.updateAppointmentStatus(a.id, { status: a.status, is_paid: !a.is_paid })
    if (!updated) { toast.error('Could not update payment status'); return }
    setAppointments((prev) => prev.map((x) => x.id === a.id ? updated : x))
    toast.success(updated.is_paid ? 'Appointment marked as paid' : 'Appointment marked as unpaid')
  }

  const advanceStatus = async (a: AppointmentItem) => {
    const next: AppointmentItem['status'] = a.status === 'pending' ? 'confirmed' : a.status === 'confirmed' ? 'completed' : a.status
    if (next === a.status) return
    const updated = await businessService.updateAppointmentStatus(a.id, { status: next })
    if (!updated) { toast.error('Could not update appointment'); return }
    setAppointments((prev) => prev.map((x) => x.id === a.id ? updated : x))
    toast.success(`Appointment ${next}`)
  }

  const cancelAppointment = async (a: AppointmentItem) => {
    if (!window.confirm(`Cancel the appointment with ${a.customer_name}?`)) return
    const updated = await businessService.updateAppointmentStatus(a.id, { status: 'cancelled' })
    if (!updated) { toast.error('Could not cancel the appointment'); return }
    setAppointments((prev) => prev.map((x) => (x.id === a.id ? updated : x)))
    toast.success('Appointment cancelled')
  }

  const openReschedule = (a: AppointmentItem) => {
    setRescheduleTarget(a)
    setRescheduleForm({ date: a.date, time: a.start_time.slice(0, 5) })
  }

  const handleReschedule = async () => {
    if (!rescheduleTarget) return
    if (!rescheduleForm.date || !rescheduleForm.time) { toast.error('Choose a new date and time'); return }

    setRescheduling(true)
    try {
      const updated = await businessService.rescheduleAppointment(rescheduleTarget.id, {
        date: rescheduleForm.date,
        start_time: rescheduleForm.time,
      })
      if (!updated) { toast.error('That slot is not available. Choose another time.'); return }
      setAppointments((prev) => prev.map((x) => (x.id === updated.id ? updated : x)))
      setRescheduleTarget(null)
      toast.success('Appointment rescheduled')
    } finally {
      setRescheduling(false)
    }
  }

  const reloadAppointments = async () => {
    if (!business) return
    const [list, svc] = await Promise.all([businessService.getAppointments(business.id), businessService.getServices(business.id)])
    setAppointments(list)
    setServices(svc)
  }

  const validate = () => {
    const next: Record<string, string> = {}
    if (!form.customer.trim()) next.customer = 'Customer name is required.'
    else if (form.customer.trim().length < 2) next.customer = 'Customer name must be at least 2 characters.'
    if (!form.email.trim()) next.email = 'Customer email is required to send the booking confirmation.'
    else if (!emailRe.test(form.email.trim())) next.email = 'Enter a valid email address.'
    if (!form.date) next.date = 'Choose the appointment date.'
    else if (form.date < todayIso()) next.date = 'The appointment date cannot be in the past.'
    if (!form.time) next.time = 'Choose the appointment time.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const resetForm = () => {
    setForm({ customer: '', email: '', phone: '', serviceId: '', date: todayIso(), time: '10:00', paid: false })
    setErrors({}); setShowBooking(false)
  }

  const handleCreate = async () => {
    if (!business) { toast.error('Create your business profile first.'); return }
    if (!validate()) return
    setSaving(true)
    try {
      const created = await businessService.createAppointment(business.id, {
        customer_name: form.customer.trim(), customer_email: form.email.trim(),
        customer_phone: form.phone.trim() || undefined, date: form.date, start_time: form.time,
        service_id: form.serviceId || undefined, is_paid: form.paid,
      })
      if (!created) { toast.error('Could not create the booking. Check your availability and booking rules.'); return }
      setAppointments((prev) => [created, ...prev])
      toast.success(`Booking added for ${created.customer_name}`)
      resetForm()
    } finally { setSaving(false) }
  }

  const renderAppointmentCard = (a: AppointmentItem, index: number) => (
    <div key={a.id} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm p-4">
      <div className="flex items-center gap-3">
        <div className={`w-11 h-11 rounded-full ${AVATARS[index % AVATARS.length]} text-white flex items-center justify-center text-sm font-bold shrink-0`}>{a.customer_name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}</div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-gray-900 dark:text-white truncate">{a.customer_name}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{a.service?.name || 'General booking'} · {new Date(`${a.date}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · {toDisplayTime(a.start_time)}</p>
          <p className="text-xs text-gray-400 truncate">{a.customer_email}</p>
        </div>
        {statusBadge(a.status)}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {appointmentActions(a)}
      </div>
    </div>
  )

  const inputCls = 'w-full px-3.5 py-3 min-h-[46px] rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-orange-500'

  const statCards: { key: Exclude<Filter, 'all'>; description: string; dot: string }[] = [
    { key: 'pending', description: 'Awaiting confirmation', dot: 'bg-amber-500' },
    { key: 'confirmed', description: 'Ready to attend', dot: 'bg-blue-500' },
    { key: 'completed', description: 'Finished appointments', dot: 'bg-emerald-500' },
    { key: 'cancelled', description: 'Cancelled bookings', dot: 'bg-gray-400' },
  ]

  return (
    <div className="space-y-5 sm:space-y-6 animate-fadeIn">
      <Helmet><title>Appointments - MCOMVCard</title></Helmet>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Appointments</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Manage bookings, availability and customer appointments.</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button onClick={() => setShowSettings(true)} className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800 text-gray-700 dark:text-gray-200 text-sm font-bold hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
            Settings
          </button>
          <button onClick={() => setShowBooking(true)} className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 text-white text-sm font-bold shadow-md shadow-orange-200/70 dark:shadow-none">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v14m7-7H5" /></svg>
            New Booking
          </button>
        </div>
      </div>

      {/* Desktop summary cards */}
      <div className="hidden gap-3 lg:grid lg:grid-cols-4">
        {statCards.map((card) => (
          <button
            key={card.key}
            type="button"
            onClick={() => setFilter(card.key)}
            className={`rounded-2xl border bg-white dark:bg-gray-800 p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md ${filter === card.key ? 'border-orange-300 ring-1 ring-orange-100 dark:border-orange-500/40 dark:ring-orange-500/10' : 'border-gray-100 dark:border-gray-700'}`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold capitalize text-gray-500 dark:text-gray-400">{card.key}</p>
              <span className={`h-2 w-2 rounded-full ${card.dot}`} />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-gray-900 dark:text-white">{counts[card.key]}</p>
            <p className="mt-0.5 text-xs text-gray-400">{card.description}</p>
          </button>
        ))}
      </div>

      {/* Filters + desktop toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex gap-2 overflow-x-auto -mx-4 px-4 lg:mx-0 lg:px-0">
          {filters.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              aria-pressed={filter === f.key}
              className={`inline-flex shrink-0 items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-full text-xs font-semibold transition-colors ${filter === f.key ? 'bg-orange-500 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'}`}
            >
              {f.label}
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${filter === f.key ? 'bg-white/20 text-white' : 'bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400'}`}>{counts[f.key]}</span>
            </button>
          ))}
        </div>

        <div className="hidden items-center gap-2 lg:flex">
          <div className="relative">
            <svg className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M21 21l-4.35-4.35m1.35-5.65a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name, email or service"
              className="w-64 min-h-[40px] rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 pl-9 pr-3 py-2 text-xs text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>
          <label className="flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2">
            <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">Paid only</span>
            <button type="button" onClick={() => setPaidOnly((v) => !v)} aria-pressed={paidOnly} className={`w-9 h-5 rounded-full transition-colors ${paidOnly ? 'bg-orange-500' : 'bg-gray-200 dark:bg-gray-700'}`}>
              <span className={`block w-4 h-4 bg-white rounded-full shadow transition-transform ${paidOnly ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
            </button>
          </label>
          <div className="inline-flex rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-pressed={viewMode === 'table'}
              title="Table view"
              className={`inline-flex h-8 w-9 items-center justify-center rounded-lg transition-colors ${viewMode === 'table' ? 'bg-orange-500 text-white shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'}`}
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M4 6h16M4 12h16M4 18h16M8 6v12" /></svg>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-pressed={viewMode === 'grid'}
              title="Grid view"
              className={`inline-flex h-8 w-9 items-center justify-center rounded-lg transition-colors ${viewMode === 'grid' ? 'bg-orange-500 text-white shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'}`}
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M4 5h6v6H4V5zm10 0h6v6h-6V5zM4 13h6v6H4v-6zm10 0h6v6h-6v-6z" /></svg>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile paid filter — unchanged mobile flow */}
      <label className="flex items-center justify-between bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm p-4 lg:hidden">
        <span className="text-sm font-semibold text-gray-900 dark:text-white">Paid appointments only</span>
        <button type="button" onClick={() => setPaidOnly((v) => !v)} aria-pressed={paidOnly} className={`w-11 h-6 rounded-full transition-colors ${paidOnly ? 'bg-orange-500' : 'bg-gray-200 dark:bg-gray-700'}`}><span className={`block w-5 h-5 bg-white rounded-full shadow transition-transform ${paidOnly ? 'translate-x-5' : 'translate-x-0.5'}`} /></button>
      </label>

      {loading && <div className="rounded-2xl border border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 p-12 text-center text-sm text-gray-400">Loading appointments…</div>}

      {!loading && list.length === 0 && (
        <div className="rounded-2xl border border-dashed border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-orange-50 text-orange-500 dark:bg-orange-500/10">
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
          </div>
          <p className="mt-3 text-sm font-semibold text-gray-800 dark:text-gray-100">No appointments found</p>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Try a different filter or create a new booking.</p>
        </div>
      )}

      {/* Mobile cards — existing mobile experience */}
      {!loading && list.length > 0 && (
        <div className="space-y-3 lg:hidden">
          {list.map(renderAppointmentCard)}
        </div>
      )}

      {/* Desktop table / grid */}
      {!loading && list.length > 0 && (
        <div className="hidden lg:block">
          {viewMode === 'table' ? (
            <div className="overflow-hidden rounded-2xl border border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] text-left">
                  <thead className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/80 dark:bg-gray-900/30">
                    <tr className="text-[11px] uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      <th className="px-5 py-3 font-semibold">Customer</th>
                      <th className="px-4 py-3 font-semibold">Service</th>
                      <th className="px-4 py-3 font-semibold">Date &amp; time</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Payment</th>
                      <th className="px-5 py-3 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60">
                    {list.map((a, index) => (
                      <tr key={a.id} className="transition-colors hover:bg-gray-50/80 dark:hover:bg-gray-700/20">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <div className={`w-9 h-9 rounded-full ${AVATARS[index % AVATARS.length]} text-white flex items-center justify-center text-xs font-bold shrink-0`}>{a.customer_name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}</div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-gray-900 dark:text-white truncate max-w-[220px]">{a.customer_name}</p>
                              <p className="text-xs text-gray-500 dark:text-gray-400 truncate max-w-[220px]">{a.customer_email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="text-sm font-medium text-gray-800 dark:text-gray-100">{a.service?.name || 'General booking'}</p>
                          <p className="text-xs text-gray-400">{a.service ? 'Service booking' : 'No service selected'}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="text-sm font-medium text-gray-800 dark:text-gray-100">{new Date(`${a.date}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</p>
                          <p className="text-xs text-gray-400">{toDisplayTime(a.start_time)} – {toDisplayTime(a.end_time)}</p>
                        </td>
                        <td className="px-4 py-3.5">{statusBadge(a.status)}</td>
                        <td className="px-4 py-3.5">
                          <button
                            type="button"
                            onClick={() => togglePaid(a)}
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${a.is_paid ? 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100 dark:bg-emerald-900/20 dark:text-emerald-400' : 'bg-gray-100 text-gray-500 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600'}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${a.is_paid ? 'bg-emerald-500' : 'bg-gray-400'}`} />
                            {a.is_paid ? 'Paid' : 'Unpaid'}
                          </button>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {a.status === 'cancelled' || a.status === 'completed'
                              ? <span className="text-xs text-gray-400">No actions</span>
                              : appointmentActions(a, true, false)}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-3">
              {list.map(renderAppointmentCard)}
            </div>
          )}
        </div>
      )}

      <BottomSheet
        open={showBooking}
        onClose={resetForm}
        title="New Booking"
        showClose
        className="md:inset-x-auto md:bottom-8 md:left-1/2 md:w-[min(640px,calc(100vw-3rem))] md:-translate-x-1/2 md:max-h-[88vh] md:rounded-3xl"
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 flex items-center text-xs font-semibold text-gray-500 dark:text-gray-400">Customer name<InfoTooltip text="The name shown on the booking, appointment list and customer record." /></label>
            <input value={form.customer} onChange={(e) => setForm({ ...form, customer: e.target.value })} placeholder="e.g. Jane Smith" aria-invalid={!!errors.customer} className={inputCls} />
            {errors.customer && <p className="mt-1 text-xs text-red-500">{errors.customer}</p>}
          </div>
          <div>
            <label className="mb-1.5 flex items-center text-xs font-semibold text-gray-500 dark:text-gray-400">Customer email<InfoTooltip text="Used to send the booking confirmation and match this customer across appointments, reviews and shares." /></label>
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="jane@example.com" aria-invalid={!!errors.email} className={inputCls} />
            {errors.email && <p className="mt-1 text-xs text-red-500">{errors.email}</p>}
          </div>
          <div>
            <label className="mb-1.5 flex items-center text-xs font-semibold text-gray-500 dark:text-gray-400">Phone (optional)<InfoTooltip text="Optional contact number for appointment reminders." /></label>
            <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+44 7700 900123" className={inputCls} />
          </div>
          <div>
            <label className="mb-1.5 flex items-center text-xs font-semibold text-gray-500 dark:text-gray-400">Service<InfoTooltip text="Pick one of your configured services. Its duration determines the appointment end time." /></label>
            <select value={form.serviceId} onChange={(e) => setForm({ ...form, serviceId: e.target.value })} className={inputCls}><option value="">General booking (no service)</option>{services.map((s) => <option key={s.id} value={s.id}>{s.name}{s.duration ? ` · ${s.duration} min` : ''}</option>)}</select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 flex items-center text-xs font-semibold text-gray-500 dark:text-gray-400">Date<InfoTooltip text="Appointment date. It must fall inside your booking window and availability." /></label>
              <input type="date" value={form.date} min={todayIso()} onChange={(e) => setForm({ ...form, date: e.target.value })} aria-invalid={!!errors.date} className={inputCls} />
              {errors.date && <p className="mt-1 text-xs text-red-500">{errors.date}</p>}
            </div>
            <div>
              <label className="mb-1.5 flex items-center text-xs font-semibold text-gray-500 dark:text-gray-400">Time<InfoTooltip text="Start time (24-hour). The end time is calculated from the service duration." /></label>
              <input type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} aria-invalid={!!errors.time} className={inputCls} />
              {errors.time && <p className="mt-1 text-xs text-red-500">{errors.time}</p>}
            </div>
          </div>
          <label className="flex items-center justify-between bg-gray-50 dark:bg-gray-700/40 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
            <span className="flex items-center text-sm font-semibold text-gray-900 dark:text-white">Payment received<InfoTooltip text="Marks the booking as paid so it appears under the paid appointments filter." /></span>
            <button type="button" onClick={() => setForm({ ...form, paid: !form.paid })} aria-pressed={form.paid} className={`w-11 h-6 rounded-full transition-colors ${form.paid ? 'bg-emerald-500' : 'bg-gray-200 dark:bg-gray-700'}`}><span className={`block w-5 h-5 bg-white rounded-full shadow transition-transform ${form.paid ? 'translate-x-5' : 'translate-x-0.5'}`} /></button>
          </label>
          <div className="flex gap-2 pt-1">
            <button onClick={resetForm} className="flex-1 py-3 min-h-[46px] rounded-xl bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 text-sm font-bold">Cancel</button>
            <button onClick={handleCreate} disabled={saving} className="flex-1 py-3 min-h-[46px] rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 text-white text-sm font-bold shadow-md disabled:opacity-50">{saving ? 'Adding…' : 'Add Booking'}</button>
          </div>
        </div>
      </BottomSheet>

      <BottomSheet
        open={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        title={`Reschedule ${rescheduleTarget?.customer_name ?? ''}`}
        showClose
        className="md:inset-x-auto md:bottom-8 md:left-1/2 md:w-[min(560px,calc(100vw-3rem))] md:-translate-x-1/2 md:max-h-[88vh] md:rounded-3xl"
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-500 dark:text-gray-400">Move this appointment to a time that fits your availability.</p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-gray-500 dark:text-gray-400">New date</label>
              <input type="date" value={rescheduleForm.date} min={todayIso()} onChange={(e) => setRescheduleForm({ ...rescheduleForm, date: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-gray-500 dark:text-gray-400">New time</label>
              <input type="time" value={rescheduleForm.time} onChange={(e) => setRescheduleForm({ ...rescheduleForm, time: e.target.value })} className={inputCls} />
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <button onClick={() => setRescheduleTarget(null)} className="flex-1 py-3 min-h-[46px] rounded-xl bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 text-sm font-bold">Cancel</button>
            <button onClick={handleReschedule} disabled={rescheduling} className="flex-1 py-3 min-h-[46px] rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 text-white text-sm font-bold shadow-md disabled:opacity-50">{rescheduling ? 'Moving…' : 'Reschedule'}</button>
          </div>
        </div>
      </BottomSheet>

      {business && (
        <AppointmentBookingSettings
          open={showSettings}
          onClose={() => setShowSettings(false)}
          businessId={business.id}
          onSaved={reloadAppointments}
        />
      )}
    </div>
  )
}
