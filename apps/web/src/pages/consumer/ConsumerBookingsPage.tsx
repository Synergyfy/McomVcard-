import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import { consumerService, type ConsumerBooking } from '../../services/consumer'
import ErrorState from '../../components/common/ErrorState'

function formatDate(value: string) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })
}

function formatTime(value: string) {
  if (!value) return ''
  const [hours, minutes] = value.split(':')
  if (hours === undefined) return value
  const date = new Date()
  date.setHours(Number(hours), Number(minutes || 0), 0, 0)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

export default function ConsumerBookingsPage() {
  const [bookings, setBookings] = useState<ConsumerBooking[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [rescheduleTarget, setRescheduleTarget] = useState<ConsumerBooking | null>(null)
  const [rescheduleForm, setRescheduleForm] = useState({ date: '', time: '10:00' })
  const [rescheduling, setRescheduling] = useState(false)

  const loadBookings = () => {
    setLoading(true)
    setError(false)
    consumerService.getBookings(1, 100)
      .then((page) => setBookings(page.items || []))
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadBookings()
  }, [])

  const cancelBooking = async (booking: ConsumerBooking) => {
    if (!window.confirm(`Cancel your appointment at ${booking.business}?`)) return
    setBusyId(booking.id)
    try {
      await consumerService.cancelBooking(booking.id)
      toast.success('Appointment cancelled')
      loadBookings()
    } catch {
      toast.error('Could not cancel this appointment')
    } finally {
      setBusyId('')
    }
  }

  const openReschedule = (booking: ConsumerBooking) => {
    setRescheduleTarget(booking)
    setRescheduleForm({ date: booking.date, time: booking.time.slice(0, 5) })
  }

  const submitReschedule = async () => {
    if (!rescheduleTarget) return
    setRescheduling(true)
    try {
      await consumerService.rescheduleBooking(rescheduleTarget.id, {
        date: rescheduleForm.date,
        start_time: rescheduleForm.time,
      })
      toast.success('Reschedule requested')
      setRescheduleTarget(null)
      loadBookings()
    } catch {
      toast.error('That slot is not available. Choose another time.')
    } finally {
      setRescheduling(false)
    }
  }

  if (loading) {
    return <div className="flex justify-center py-20"><div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" /></div>
  }

  if (error) {
    return (
      <div>
        <Helmet><title>Bookings - Consumer - MCOM VCard</title></Helmet>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-6">My Appointments</h1>
        <div className="lg:max-w-2xl">
          <ErrorState title="We couldn't load your bookings" message="Please try again in a moment." onRetry={loadBookings} />
        </div>
      </div>
    )
  }

  const now = new Date()
  const upcoming = bookings.filter((b) => {
    const date = new Date(`${b.date}T${b.time || '00:00:00'}`)
    return Number.isNaN(date.getTime()) || date >= now
  })
  const past = bookings.filter((b) => !upcoming.includes(b))

  const renderBooking = (b: ConsumerBooking) => {
    const canManage = upcoming.includes(b) && b.status !== 'cancelled' && b.status !== 'completed'

    return (
      <div key={b.id} className="p-4 rounded-xl bg-gray-50 dark:bg-gray-700/30 border border-gray-100 dark:border-gray-700">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-400 to-orange-600 flex items-center justify-center text-white font-bold shrink-0">
              {b.business.charAt(0)}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{b.business}</p>
              <p className="text-xs text-gray-500 truncate">{b.service}</p>
              {b.notes && <p className="text-[11px] text-gray-400 truncate">{b.notes}</p>}
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="text-sm font-medium text-gray-900 dark:text-white">{formatDate(b.date)}</p>
            <p className="text-xs text-gray-500">{formatTime(b.time)}</p>
            <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
              b.status === 'confirmed'
                ? 'bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400'
                : b.status === 'cancelled'
                  ? 'bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-400'
                  : 'bg-orange-50 text-orange-700 dark:bg-orange-900/20 dark:text-orange-400'
            }`}>
              {b.status}
            </span>
          </div>
        </div>
        {canManage && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button onClick={() => openReschedule(b)} className="min-h-[40px] rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-xs font-bold text-gray-700 dark:text-gray-200">Reschedule</button>
            <button onClick={() => cancelBooking(b)} disabled={busyId === b.id} className="min-h-[40px] rounded-lg bg-red-50 dark:bg-red-900/20 text-xs font-bold text-red-600 disabled:opacity-50">{busyId === b.id ? 'Cancelling…' : 'Cancel'}</button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div>
      <Helmet><title>Bookings - Consumer - MCOM VCard</title></Helmet>
      <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-6">My Appointments</h1>

      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm p-6 mb-6">
        <h2 className="text-base font-semibold text-gray-900 dark:text-white mb-4">Upcoming Appointments</h2>
        {upcoming.length === 0 ? (
          <div className="py-2">
            <p className="text-sm text-gray-400">You have no upcoming appointments.</p>
            <Link to="/find-a-business" className="mt-3 inline-flex min-h-[40px] items-center rounded-xl bg-orange-500 px-4 py-2 text-xs font-bold text-white hover:bg-orange-600">
              Find a business to book
            </Link>
          </div>
        ) : (
          <div className="space-y-3">{upcoming.map(renderBooking)}</div>
        )}
      </div>

      {past.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm p-6">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white mb-4">Past Appointments</h2>
          <div className="space-y-3">{past.map(renderBooking)}</div>
        </div>
      )}

      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Reschedule appointment">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-gray-900 sm:rounded-3xl">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-orange-500">Reschedule</p>
                <h2 className="text-lg font-extrabold text-gray-900 dark:text-white">{rescheduleTarget.business}</h2>
              </div>
              <button onClick={() => setRescheduleTarget(null)} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-300">
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-gray-500 dark:text-gray-400">New date</label>
                <input type="date" value={rescheduleForm.date} onChange={(e) => setRescheduleForm({ ...rescheduleForm, date: e.target.value })} className="w-full min-h-[46px] rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-white" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-gray-500 dark:text-gray-400">New time</label>
                <input type="time" value={rescheduleForm.time} onChange={(e) => setRescheduleForm({ ...rescheduleForm, time: e.target.value })} className="w-full min-h-[46px] rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-white" />
              </div>
            </div>
            <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">The business will review the new time and confirm.</p>
            <div className="mt-4 flex gap-2">
              <button onClick={() => setRescheduleTarget(null)} className="min-h-[46px] flex-1 rounded-xl bg-gray-100 px-4 py-3 text-sm font-bold text-gray-700 dark:bg-gray-800 dark:text-gray-200">Cancel</button>
              <button onClick={submitReschedule} disabled={rescheduling} className="min-h-[46px] flex-1 rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 px-4 py-3 text-sm font-bold text-white shadow-md disabled:opacity-50">{rescheduling ? 'Requesting…' : 'Request change'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
