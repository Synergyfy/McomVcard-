import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import { adminService, type AdminNotice } from '../../../services/admin'

const AUDIENCE_OPTIONS: { value: AdminNotice['audience']; label: string; hint: string }[] = [
  { value: 'all', label: 'Everyone', hint: 'Every active business and consumer account' },
  { value: 'business', label: 'Businesses', hint: 'Owners of an active business' },
  { value: 'consumer', label: 'Consumers', hint: 'Accounts with the CUSTOMER role' },
]

export default function AdminNoticesPage() {
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [audience, setAudience] = useState<AdminNotice['audience']>('all')
  const [sending, setSending] = useState(false)
  const [history, setHistory] = useState<AdminNotice[]>([])
  const [loading, setLoading] = useState(true)

  const loadHistory = () => {
    setLoading(true)
    adminService.getNotices()
      .then(setHistory)
      .catch(() => toast.error('Could not load notice history'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadHistory()
  }, [])

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !message.trim()) {
      toast.error('Add a title and a message')
      return
    }

    setSending(true)
    try {
      const result = await adminService.sendNotice({
        title: title.trim(),
        message: message.trim(),
        audience,
      })
      toast.success(`Notice sent to ${result.recipients} ${result.recipients === 1 ? 'account' : 'accounts'}`)
      setTitle('')
      setMessage('')
      loadHistory()
    } catch {
      toast.error('Could not send the notice')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <Helmet><title>Notices &amp; Updates - Admin - MCOMVCard</title></Helmet>

      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Notices &amp; Updates</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
          Send a notice to the business and consumer dashboards. It appears under Notices &amp; Updates for every recipient.
        </p>
      </div>

      <form onSubmit={send} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm p-5 space-y-4">
        <div>
          <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1.5" htmlFor="notice-title">Title</label>
          <input
            id="notice-title"
            value={title}
            maxLength={150}
            onChange={e => setTitle(e.target.value)}
            placeholder="Scheduled maintenance"
            className="w-full h-11 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 px-3 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1.5" htmlFor="notice-message">Message</label>
          <textarea
            id="notice-message"
            value={message}
            maxLength={2000}
            rows={4}
            onChange={e => setMessage(e.target.value)}
            placeholder="The dashboard will be read-only on Sunday 02:00–03:00."
            className="w-full rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 px-3 py-2.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
          <p className="text-[11px] text-gray-400 mt-1">{message.length}/2000</p>
        </div>

        <fieldset>
          <legend className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1.5">Audience</legend>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {AUDIENCE_OPTIONS.map(option => (
              <label
                key={option.value}
                className={`cursor-pointer rounded-xl border p-3 transition-colors ${audience === option.value
                  ? 'border-orange-400 bg-orange-50 dark:bg-orange-500/10'
                  : 'border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700/50'}`}
              >
                <input
                  type="radio"
                  name="audience"
                  value={option.value}
                  checked={audience === option.value}
                  onChange={() => setAudience(option.value)}
                  className="sr-only"
                />
                <span className="block text-sm font-semibold text-gray-900 dark:text-white">{option.label}</span>
                <span className="block text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">{option.hint}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={sending}
            className="min-h-[42px] rounded-xl bg-orange-500 px-5 text-sm font-bold text-white hover:bg-orange-600 disabled:opacity-60"
          >
            {sending ? 'Sending…' : 'Send notice'}
          </button>
        </div>
      </form>

      <section>
        <h2 className="text-base font-semibold text-gray-900 dark:text-white mb-3">Recent notices</h2>
        {loading ? (
          <div className="flex justify-center py-10"><div className="w-7 h-7 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" /></div>
        ) : history.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-200 dark:border-gray-700 p-8 text-center text-sm text-gray-400">
            No notices sent yet.
          </div>
        ) : (
          <div className="space-y-2">
            {history.map(notice => (
              <article key={notice.id} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white">{notice.title}</h3>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-orange-600 dark:text-orange-400">
                    {notice.audience} · {notice.recipients} recipients
                  </span>
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-300 mt-1 whitespace-pre-line">{notice.message}</p>
                <p className="text-[11px] text-gray-400 mt-2">{new Date(notice.created_at).toLocaleString()}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
