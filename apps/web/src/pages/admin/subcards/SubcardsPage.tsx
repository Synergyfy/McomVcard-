import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import { adminService } from '../../../services/admin'
import type { SubcardAdminItem } from '../../../types'

type SubcardTab = 'queue' | 'all'

export default function SubcardsPage() {
  const [tab, setTab] = useState<SubcardTab>('queue')
  const [unlockQueue, setUnlockQueue] = useState<SubcardAdminItem[]>([])
  const [allSubcards, setAllSubcards] = useState<SubcardAdminItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [relFilter, setRelFilter] = useState<'ALL' | 'FAMILY' | 'FRIEND'>('ALL')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'none' | 'requested' | 'approved' | 'rejected'>('ALL')

  const [decisionItem, setDecisionItem] = useState<SubcardAdminItem | null>(null)
  const [decisionType, setDecisionType] = useState<'approve' | 'reject'>('approve')
  const [reassignType, setReassignType] = useState<'FAMILY' | 'FRIEND'>('FAMILY')
  const [decisionNote, setDecisionNote] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const loadData = async () => {
    setLoading(true)
    setError(null)
    try {
      const [queueRes, allRes] = await Promise.all([
        adminService.getSubcardUnlockRequests('requested'),
        adminService.getSubcards({
          relationship_type: relFilter === 'ALL' ? undefined : relFilter,
          unlock_status: statusFilter === 'ALL' ? undefined : statusFilter,
        }),
      ])
      setUnlockQueue(Array.isArray(queueRes) ? queueRes : [])
      setAllSubcards(Array.isArray(allRes) ? allRes : [])
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to load subcards'
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [relFilter, statusFilter])

  const openDecisionModal = (item: SubcardAdminItem, decision: 'approve' | 'reject') => {
    setDecisionItem(item)
    setDecisionType(decision)
    setReassignType(item.relationship_type || 'FAMILY')
    setDecisionNote('')
  }

  const handleDecisionSubmit = async () => {
    if (!decisionItem) return
    if (decisionType === 'reject' && !decisionNote.trim()) {
      toast.error('Please enter an audit reason for rejection')
      return
    }
    setSubmitting(true)
    try {
      await adminService.decideSubcardUnlock(decisionItem.id, {
        decision: decisionType,
        relationship_type: decisionType === 'approve' ? reassignType : undefined,
        note: decisionNote.trim() || undefined,
      })
      toast.success(
        decisionType === 'approve'
          ? `Subcard unlocked and assigned as ${reassignType}`
          : 'Subcard unlock request rejected'
      )
      setDecisionItem(null)
      await loadData()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Action failed'
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const badgeForUnlock = (status: string) => {
    switch (status) {
      case 'requested':
        return 'bg-amber-50 dark:bg-amber-500/10 text-amber-600'
      case 'approved':
        return 'bg-green-50 dark:bg-green-500/10 text-green-600'
      case 'rejected':
        return 'bg-red-50 dark:bg-red-500/10 text-red-600'
      default:
        return 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
    }
  }

  const childDisplay = (item: SubcardAdminItem) => {
    const fn = [item.child?.first_name, item.child?.last_name].filter(Boolean).join(' ').trim()
    return fn || item.child?.email || `Member #${item.child_id}`
  }

  const filterRows = (list: SubcardAdminItem[]) => {
    const q = search.trim().toLowerCase()
    if (!q) return list
    return list.filter((item) => (
      childDisplay(item).toLowerCase().includes(q) ||
      (item.child?.email || '').toLowerCase().includes(q) ||
      (item.card?.name || '').toLowerCase().includes(q) ||
      (item.card?.slug || '').toLowerCase().includes(q)
    ))
  }

  const rows = tab === 'queue' ? filterRows(unlockQueue) : filterRows(allSubcards)

  return (
    <div className="space-y-6">
      <Helmet><title>Subcard Unlock &amp; Reassignment Queue - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Family &amp; Friend Subcard Queue</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Review locked subcard unlock requests, reassign relationship slots (FAMILY ↔ FRIEND), and maintain audit logs.
          </p>
        </div>
        <button
          onClick={() => void loadData()}
          className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700"
        >
          Refresh Queue
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500 dark:text-gray-400">Pending Unlock Requests</p>
          <p className="text-2xl font-bold text-amber-600 mt-1">{unlockQueue.length}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500 dark:text-gray-400">Total Subcards</p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{allSubcards.length}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500 dark:text-gray-400">Family Slots</p>
          <p className="text-2xl font-bold text-blue-600 mt-1">
            {allSubcards.filter((s) => s.relationship_type === 'FAMILY').length}
          </p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <p className="text-xs text-gray-500 dark:text-gray-400">Friend Slots</p>
          <p className="text-2xl font-bold text-purple-600 mt-1">
            {allSubcards.filter((s) => s.relationship_type === 'FRIEND').length}
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              onClick={() => setTab('queue')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                tab === 'queue'
                  ? 'bg-orange-500 text-white'
                  : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
              }`}
            >
              Unlock Requests ({unlockQueue.length})
            </button>
            <button
              onClick={() => setTab('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                tab === 'all'
                  ? 'bg-orange-500 text-white'
                  : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
              }`}
            >
              All Subcards ({allSubcards.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search member, email, card..."
              className="border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            />
            {tab === 'all' && (
              <>
                <select
                  value={relFilter}
                  onChange={(e) => setRelFilter(e.target.value as 'ALL' | 'FAMILY' | 'FRIEND')}
                  className="border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                >
                  <option value="ALL">All Types</option>
                  <option value="FAMILY">Family Only</option>
                  <option value="FRIEND">Friend Only</option>
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'none' | 'requested' | 'approved' | 'rejected')}
                  className="border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                >
                  <option value="ALL">All Unlock States</option>
                  <option value="none">None / Locked</option>
                  <option value="requested">Requested</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
              </>
            )}
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-gray-400">Loading subcards...</div>
        ) : error ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-xs text-red-500">{error}</p>
            <button onClick={() => void loadData()} className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs">
              Retry
            </button>
          </div>
        ) : rows.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500 dark:text-gray-400">
            {tab === 'queue' ? 'No pending subcard unlock requests.' : 'No subcards match the current filters.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                  <th className="py-2 px-2 font-medium">Holder / Child</th>
                  <th className="py-2 px-2 font-medium">Type</th>
                  <th className="py-2 px-2 font-medium">Linked Card</th>
                  <th className="py-2 px-2 font-medium">Lock State</th>
                  <th className="py-2 px-2 font-medium">Request Reason</th>
                  <th className="py-2 px-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((item) => (
                  <tr key={item.id} className="border-b border-gray-50 dark:border-gray-700/50 hover:bg-gray-50 dark:hover:bg-gray-700/20">
                    <td className="py-2.5 px-2">
                      <p className="font-medium text-gray-900 dark:text-white">{childDisplay(item)}</p>
                      <p className="text-xs text-gray-400">{item.child?.email || '—'}</p>
                    </td>
                    <td className="py-2.5 px-2">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        item.relationship_type === 'FAMILY'
                          ? 'bg-blue-50 dark:bg-blue-500/10 text-blue-600'
                          : 'bg-purple-50 dark:bg-purple-500/10 text-purple-600'
                      }`}>
                        {item.relationship_type}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 font-mono text-xs text-gray-600 dark:text-gray-300">
                      {item.card?.name || item.card?.slug || `#${item.card_id}`}
                    </td>
                    <td className="py-2.5 px-2">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${badgeForUnlock(item.unlock_status)}`}>
                        {item.unlock_status}
                      </span>
                      {item.is_locked && <span className="ml-1 text-xs text-gray-400">(Locked)</span>}
                    </td>
                    <td className="py-2.5 px-2 max-w-[220px]">
                      <p className="text-xs text-gray-600 dark:text-gray-300 truncate">{item.unlock_reason || '—'}</p>
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => openDecisionModal(item, 'approve')}
                          className="px-2 py-1 rounded bg-green-50 dark:bg-green-500/10 text-green-600 hover:bg-green-100 text-xs font-semibold"
                        >
                          Approve / Reassign
                        </button>
                        {item.unlock_status === 'requested' && (
                          <button
                            onClick={() => openDecisionModal(item, 'reject')}
                            className="px-2 py-1 rounded bg-red-50 dark:bg-red-500/10 text-red-600 hover:bg-red-100 text-xs font-semibold"
                          >
                            Reject
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {decisionItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setDecisionItem(null)}>
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 w-full max-w-md p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">
              {decisionType === 'approve' ? 'Approve Subcard Unlock & Reassign' : 'Reject Subcard Unlock Request'}
            </h3>
            <div className="text-xs text-gray-600 dark:text-gray-300 space-y-1 bg-gray-50 dark:bg-gray-700/40 rounded-lg p-3">
              <p><span className="font-semibold">Holder:</span> {childDisplay(decisionItem)}</p>
              <p><span className="font-semibold">Card:</span> {decisionItem.card?.name || decisionItem.card?.slug || decisionItem.card_id}</p>
              <p><span className="font-semibold">Current Type:</span> {decisionItem.relationship_type}</p>
              {decisionItem.unlock_reason && <p><span className="font-semibold">Reason:</span> {decisionItem.unlock_reason}</p>}
            </div>

            {decisionType === 'approve' && (
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                  Relationship Type (optional reassignment)
                </label>
                <select
                  value={reassignType}
                  onChange={(e) => setReassignType(e.target.value as 'FAMILY' | 'FRIEND')}
                  className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                >
                  <option value="FAMILY">FAMILY</option>
                  <option value="FRIEND">FRIEND</option>
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                Audit Note {decisionType === 'reject' ? '(required)' : '(optional)'}
              </label>
              <textarea
                rows={3}
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                placeholder="Enter reason for audit log..."
                className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDecisionItem(null)}
                className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-xs text-gray-600 dark:text-gray-300"
              >
                Cancel
              </button>
              <button
                disabled={submitting}
                onClick={() => void handleDecisionSubmit()}
                className={`px-4 py-2 rounded-lg text-xs font-semibold text-white ${
                  decisionType === 'approve' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
                } disabled:opacity-50`}
              >
                {submitting ? 'Saving...' : decisionType === 'approve' ? 'Approve & Unlock' : 'Reject Request'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
