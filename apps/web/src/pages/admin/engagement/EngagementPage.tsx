import { useCallback, useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { adminService, type EngagementExchange, type EngagementOverview, type EngagementRedemption, type EngagementShare } from '../../../services/admin'

type Tab = 'shares' | 'exchanges' | 'redemptions'

function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString()
}

function StatusChip({ status }: { status: string }) {
  const key = status.toLowerCase()
  const cls =
    key === 'completed'
      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
      : key === 'pending'
        ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200'
        : key === 'expired' || key === 'cancelled'
          ? 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'
          : 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
  return <span className={`px-2 py-0.5 rounded-full text-xs font-bold uppercase ${cls}`}>{status}</span>
}

export default function AdminEngagementPage() {
  const [tab, setTab] = useState<Tab>('shares')
  const [overview, setOverview] = useState<EngagementOverview | null>(null)
  const [shares, setShares] = useState<EngagementShare[]>([])
  const [exchanges, setExchanges] = useState<EngagementExchange[]>([])
  const [redemptions, setRedemptions] = useState<EngagementRedemption[]>([])
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [kpis, result] = await Promise.all([
        adminService.getEngagementOverview(),
        tab === 'shares'
          ? adminService.getEngagementShares({ page, limit: 25 })
          : tab === 'exchanges'
            ? adminService.getEngagementExchanges({ page, limit: 25 })
            : adminService.getEngagementRedemptions({ page, limit: 25 }),
      ])
      setOverview(kpis)
      setTotal(result.meta.total)
      setTotalPages(result.meta.totalPages)
      if (tab === 'shares') setShares(result.items as EngagementShare[])
      else if (tab === 'exchanges') setExchanges(result.items as EngagementExchange[])
      else setRedemptions(result.items as EngagementRedemption[])
    } catch {
      setError('Could not load engagement records')
    } finally {
      setLoading(false)
    }
  }, [tab, page])

  useEffect(() => { void load() }, [load])

  const changeTab = (next: Tab) => {
    setTab(next)
    setPage(1)
  }

  return (
    <div className="space-y-6">
      <Helmet><title>Share / Exchange / Redeem - Admin - MCOMVCard</title></Helmet>

      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Share, Exchange &amp; Redeem</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
          Monitor the three core consumer actions. Records are written by the live workflows; nothing here is simulated.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Kpi label="Card shares" value={overview?.shares ?? 0} />
        <Kpi label="Exchanges" value={overview?.exchanges ?? 0} />
        <Kpi label="Pending" value={overview?.pending_exchanges ?? 0} accent="text-amber-600" />
        <Kpi label="Redemptions" value={overview?.redemptions ?? 0} accent="text-emerald-600" />
        <Kpi label="Active shareable content" value={overview?.active_shareable_content ?? 0} />
      </div>

      <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 overflow-hidden">
        <div className="flex flex-wrap items-center gap-1 border-b border-gray-100 dark:border-gray-800 px-3 pt-3">
          {(['shares', 'exchanges', 'redemptions'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => changeTab(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize ${tab === key ? 'bg-orange-500/10 text-orange-600 dark:text-orange-400' : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'}`}
            >
              {key}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void load()}
            className="ml-auto mb-2 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200"
          >
            Refresh
          </button>
        </div>

        {error && <p className="p-6 text-sm text-red-600">{error}</p>}
        {loading ? (
          <p className="p-8 text-center text-sm text-gray-500">Loading…</p>
        ) : tab === 'shares' ? (
          <SharesTable items={shares} />
        ) : tab === 'exchanges' ? (
          <ExchangesTable items={exchanges} />
        ) : (
          <RedemptionsTable items={redemptions} />
        )}

        <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100 dark:border-gray-800 text-xs text-gray-500">
          <span>{total} record{total === 1 ? '' : 's'}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 disabled:opacity-40"
            >
              Prev
            </button>
            <span>Page {page} of {totalPages}</span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function Kpi({ label, value, accent = 'text-gray-900 dark:text-white' }: { label: string; value: number; accent?: string }) {
  return (
    <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4">
      <p className="text-xs text-gray-500 dark:text-gray-400">{label}</p>
      <p className={`text-2xl font-bold mt-1 ${accent}`}>{value}</p>
    </div>
  )
}

function TableShell({ headers, children }: { headers: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400 border-b border-gray-100 dark:border-gray-800">
            {headers.map((header) => <th key={header} className="px-4 py-3 font-semibold whitespace-nowrap">{header}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 dark:divide-gray-800">{children}</tbody>
      </table>
    </div>
  )
}

function Empty({ colSpan, text }: { colSpan: number; text: string }) {
  return <tr><td colSpan={colSpan} className="px-4 py-10 text-center text-sm text-gray-500 dark:text-gray-400">{text}</td></tr>
}

function SharesTable({ items }: { items: EngagementShare[] }) {
  return (
    <TableShell headers={['When', 'Platform', 'User', 'Card', 'Referral']}>
      {items.length === 0 ? <Empty colSpan={5} text="No shares recorded yet." /> : items.map((item) => (
        <tr key={item.id}>
          <td className="px-4 py-3 text-gray-600 dark:text-gray-300 whitespace-nowrap">{formatDate(item.created_at)}</td>
          <td className="px-4 py-3"><span className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 text-xs font-bold capitalize">{item.platform}</span></td>
          <td className="px-4 py-3 text-gray-700 dark:text-gray-200">{item.user?.name || item.user?.email || '—'}</td>
          <td className="px-4 py-3 text-gray-700 dark:text-gray-200">{item.card?.name || item.card?.slug || '—'}</td>
          <td className="px-4 py-3 text-gray-500 dark:text-gray-400 font-mono text-xs">{item.referral_code || '—'}</td>
        </tr>
      ))}
    </TableShell>
  )
}

function ExchangesTable({ items }: { items: EngagementExchange[] }) {
  return (
    <TableShell headers={['When', 'Code', 'Channel', 'Status', 'Initiator', 'Recipient']}>
      {items.length === 0 ? <Empty colSpan={6} text="No contact exchanges recorded yet." /> : items.map((item) => (
        <tr key={item.id}>
          <td className="px-4 py-3 text-gray-600 dark:text-gray-300 whitespace-nowrap">{formatDate(item.created_at)}</td>
          <td className="px-4 py-3 font-mono text-xs text-gray-700 dark:text-gray-200">{item.exchange_code}</td>
          <td className="px-4 py-3 text-gray-600 dark:text-gray-300 capitalize">{item.channel}</td>
          <td className="px-4 py-3"><StatusChip status={item.status} /></td>
          <td className="px-4 py-3 text-xs text-gray-500 dark:text-gray-400 font-mono">{item.initiator_user_id.slice(0, 8)}…</td>
          <td className="px-4 py-3 text-xs text-gray-500 dark:text-gray-400 font-mono">{item.recipient_user_id ? `${item.recipient_user_id.slice(0, 8)}…` : '—'}</td>
        </tr>
      ))}
    </TableShell>
  )
}

function RedemptionsTable({ items }: { items: EngagementRedemption[] }) {
  return (
    <TableShell headers={['When', 'eCard', 'User', 'Business', 'Order amount', 'Note']}>
      {items.length === 0 ? <Empty colSpan={6} text="No eCard redemptions recorded yet." /> : items.map((item) => (
        <tr key={item.id}>
          <td className="px-4 py-3 text-gray-600 dark:text-gray-300 whitespace-nowrap">{formatDate(item.created_at)}</td>
          <td className="px-4 py-3 text-gray-700 dark:text-gray-200">
            <p className="font-semibold">{item.voucher?.title || 'eCard'}</p>
            <p className="text-xs font-mono text-gray-500">{item.voucher?.code || '—'}</p>
          </td>
          <td className="px-4 py-3 text-xs text-gray-500 dark:text-gray-400 font-mono">{item.user_id ? `${item.user_id.slice(0, 8)}…` : '—'}</td>
          <td className="px-4 py-3 text-xs text-gray-500 dark:text-gray-400 font-mono">{item.business_id ? `${item.business_id.slice(0, 8)}…` : '—'}</td>
          <td className="px-4 py-3 text-gray-700 dark:text-gray-200">{item.order_amount != null ? `${item.voucher?.currency || 'GBP'} ${Number(item.order_amount).toFixed(2)}` : '—'}</td>
          <td className="px-4 py-3 text-gray-500 dark:text-gray-400">{item.note || '—'}</td>
        </tr>
      ))}
    </TableShell>
  )
}
