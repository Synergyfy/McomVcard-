import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link, useParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import { adminService } from '../../../services/admin'
import type {
  ActivityLog,
  ComingSoonModuleConfig,
  ECardItem,
  MembershipTierConfig,
  SubcardAdminItem,
  User,
} from '../../../types'

const TABS = ['Overview', 'Cards & VCards', 'Subcards & Allocations', 'eCards', 'Tier & Overrides', 'Activity'] as const
type Tab = (typeof TABS)[number]

export default function ConsumerProfilePage() {
  const { id } = useParams<{ id: string }>()
  const [tab, setTab] = useState<Tab>('Overview')
  const [user, setUser] = useState<User | null>(null)
  const [cards, setCards] = useState<Record<string, unknown>[]>([])
  const [subcards, setSubcards] = useState<SubcardAdminItem[]>([])
  const [ecards, setEcards] = useState<ECardItem[]>([])
  const [tiers, setTiers] = useState<MembershipTierConfig[]>([])
  const [logs, setLogs] = useState<ActivityLog[]>([])
  const [comingSoon, setComingSoon] = useState<ComingSoonModuleConfig[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [targetTierId, setTargetTierId] = useState('')
  const [promoteReason, setPromoteReason] = useState('')
  const [promoting, setPromoting] = useState(false)

  const load = async () => {
    if (!id) return
    setLoading(true)
    setError(null)
    try {
      const [uRes, cRes, sRes, vRes, tRes, lRes, csRes] = await Promise.all([
        adminService.getUser(id),
        adminService.getVcards({ page: 1, limit: 100 }).catch(() => ({ data: [] })),
        adminService.getSubcards().catch(() => []),
        adminService.getVouchers({ page: 1, limit: 100 }).catch(() => ({ data: [] })),
        adminService.getMembershipTiers().catch(() => []),
        adminService.getActivityLogs({ page: 1, limit: 50 }).catch(() => ({ data: [] })),
        adminService.getComingSoonModules().catch(() => []),
      ])
      setUser(uRes)
      const allCards = Array.isArray(cRes?.data) ? cRes.data : Array.isArray(cRes) ? cRes : []
      setCards(allCards.filter((c: Record<string, unknown>) => String(c.owner_id || c.owner_user_id || c.user_id || (c.owner as { id?: string })?.id || '') === String(id)))
      setSubcards((Array.isArray(sRes) ? sRes : []).filter((s) => String(s.card?.owner_id || '') === String(id) || String(s.child_id) === String(id)))
      setEcards((Array.isArray(vRes?.data) ? vRes.data : []).filter((v) => String(v.assigned_to_user_id || '') === String(id)))
      const sortedTiers = Array.isArray(tRes) ? tRes : []
      setTiers(sortedTiers)
      if (sortedTiers[0] && !targetTierId) setTargetTierId(sortedTiers[0].id)
      setLogs(Array.isArray(lRes?.data) ? lRes.data : [])
      setComingSoon(Array.isArray(csRes) ? csRes : [])
    } catch {
      setError('Failed to load consumer profile')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [id])

  const handleToggleUserStatus = async () => {
    if (!user) return
    const nextStatus = user.status === 'active' ? 'suspended' : 'active'
    try {
      await adminService.updateUser(user.id, { status: nextStatus })
      toast.success(`Consumer status set to ${nextStatus}`)
      await load()
    } catch {
      toast.error('Failed to update consumer status')
    }
  }

  const handleRevokeCard = async (cardId: string) => {
    try {
      await adminService.updateCardStatus(cardId, 'suspended')
      toast.success('Card revoked / suspended')
      await load()
    } catch {
      toast.error('Failed to suspend card')
    }
  }

  const handlePromote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user || !targetTierId) return
    setPromoting(true)
    try {
      await adminService.promoteConsumer(user.id, {
        target_tier_id: targetTierId,
        reason: promoteReason.trim() || undefined,
      })
      toast.success('Consumer membership level updated')
      setPromoteReason('')
      await load()
    } catch {
      toast.error('Failed to promote consumer')
    } finally {
      setPromoting(false)
    }
  }

  if (loading) {
    return <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-12 text-center text-xs text-gray-400">Loading consumer profile...</div>
  }

  if (error || !user) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-10 text-center space-y-3">
        <p className="text-sm font-semibold text-gray-900 dark:text-white">{error || 'Consumer not found'}</p>
        <div className="flex justify-center gap-2">
          <button onClick={() => void load()} className="px-4 py-2 rounded-lg bg-purple-600 text-white text-xs font-semibold">Retry</button>
          <Link to="/admin/consumers" className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-xs">Back to Consumers</Link>
        </div>
      </div>
    )
  }

  const displayName = user.name || [user.first_name, user.last_name].filter(Boolean).join(' ') || user.email

  return (
    <div className="space-y-6">
      <Helmet><title>{displayName} - Consumer Profile - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link to="/admin/consumers" className="text-xs text-purple-600 hover:underline">← All Consumers</Link>
          <div className="flex items-center gap-2 mt-1">
            <h1 className="text-lg font-bold text-gray-900 dark:text-white">{displayName}</h1>
            <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${user.status === 'active' ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'}`}>
              {user.status}
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">{user.email} · {user.phone || 'No phone'}</p>
        </div>
        <button
          onClick={() => void handleToggleUserStatus()}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold ${user.status === 'active' ? 'bg-red-50 text-red-600' : 'bg-green-600 text-white'}`}
        >
          {user.status === 'active' ? 'Suspend Account' : 'Activate Account'}
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`px-3.5 py-2 rounded-lg text-xs font-semibold ${tab === t ? 'bg-purple-600 text-white' : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'}`}>
            {t}
          </button>
        ))}
      </div>

      {tab === 'Overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500">Consumer Cards</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{cards.length}</p>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500">Family / Friend Subcards</p>
              <p className="text-2xl font-bold text-purple-600 mt-1">{subcards.length}</p>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500">Assigned eCards</p>
              <p className="text-2xl font-bold text-orange-600 mt-1">{ecards.length}</p>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500">Coming Soon Integrations</p>
              <p className="text-2xl font-bold text-amber-600 mt-1">{comingSoon.filter((m) => m.is_visible).length}</p>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div><span className="text-gray-400">User ID:</span> <span className="font-mono">#{user.id}</span></div>
            <div><span className="text-gray-400">Role:</span> {user.role || 'CONSUMER'}</div>
            <div><span className="text-gray-400">Verified:</span> {user.is_verified ? 'Yes' : 'No'}</div>
            <div><span className="text-gray-400">Joined:</span> {user.created_at ? new Date(user.created_at).toLocaleString() : '—'}</div>
          </div>
        </div>
      )}

      {tab === 'Cards & VCards' && (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          {cards.length === 0 ? (
            <p className="text-xs text-gray-500 py-8 text-center">No cards assigned to this consumer yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                    <th className="py-2 px-2">Card #</th>
                    <th className="py-2 px-2">Title</th>
                    <th className="py-2 px-2">Status</th>
                    <th className="py-2 px-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {cards.map((c) => (
                    <tr key={String(c.id)} className="border-b border-gray-50 dark:border-gray-700/50">
                      <td className="py-2 px-2 font-mono">{String(c.card_number || c.id)}</td>
                      <td className="py-2 px-2 font-medium">{String(c.title || c.name || 'Consumer Card')}</td>
                      <td className="py-2 px-2">{String(c.status || 'active')}</td>
                      <td className="py-2 px-2">
                        <button onClick={() => void handleRevokeCard(String(c.id))} className="px-2 py-0.5 rounded bg-red-50 text-red-600 text-xs font-semibold">
                          Revoke / Suspend
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'Subcards & Allocations' && (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Family &amp; Friend Subcards ({subcards.length})</h2>
            <Link to="/admin/membership/subcards" className="text-xs text-purple-600 hover:underline">Open Unlock Queue →</Link>
          </div>
          {subcards.length === 0 ? (
            <p className="text-xs text-gray-500 py-6 text-center">No subcards allocated by this consumer.</p>
          ) : (
            <div className="space-y-2">
              {subcards.map((s) => (
                <div key={s.id} className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/40 text-xs flex justify-between">
                  <div>
                    <p className="font-semibold">{s.child?.email || `Subcard #${s.id}`}</p>
                    <p className="text-xs text-gray-500">{s.relationship_type} · Unlock: {s.unlock_status}</p>
                  </div>
                  <span className="text-xs text-gray-500">{s.is_locked ? 'Locked' : 'Unlocked'}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'eCards' && (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Assigned eCards ({ecards.length})</h2>
            <Link to="/admin/ecards" className="text-xs text-orange-600 hover:underline">Issue eCard →</Link>
          </div>
          {ecards.length === 0 ? (
            <p className="text-xs text-gray-500 py-6 text-center">No eCards assigned to this consumer.</p>
          ) : (
            <div className="space-y-2">
              {ecards.map((v) => (
                <div key={v.id} className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/40 text-xs flex justify-between">
                  <div>
                    <p className="font-semibold">{v.title}</p>
                    <p className="text-xs font-mono text-gray-400">{v.code}</p>
                  </div>
                  <span className="font-bold text-orange-600">{v.currency} {Number(v.remaining_balance ?? v.value).toFixed(2)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'Tier & Overrides' && (
        <form onSubmit={handlePromote} className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 space-y-3 max-w-md text-xs">
          <h2 className="text-sm font-bold text-gray-900 dark:text-white">Promote / Override Consumer VCard Level</h2>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Target Level</label>
            <select value={targetTierId} onChange={(e) => setTargetTierId(e.target.value)} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white">
              {tiers.map((t) => <option key={t.id} value={t.id}>{t.name} (Family: {t.family_card_limit}, Friend: {t.friend_card_limit})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Audit Reason</label>
            <input value={promoteReason} onChange={(e) => setPromoteReason(e.target.value)} placeholder="Reason for manual level change..." className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
          </div>
          <button disabled={promoting || !targetTierId} type="submit" className="px-4 py-2 rounded-lg bg-purple-600 text-white font-semibold disabled:opacity-50">
            {promoting ? 'Updating...' : 'Confirm Override'}
          </button>
        </form>
      )}

      {tab === 'Activity' && (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          {logs.length === 0 ? (
            <p className="text-xs text-gray-500 py-8 text-center">No activity events recorded.</p>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-gray-700">
              {logs.map((l) => (
                <div key={l.id} className="py-2.5 flex justify-between text-xs">
                  <div>
                    <p className="font-medium text-gray-900 dark:text-white">{l.action}</p>
                    <p className="text-xs text-gray-500">{l.description || '—'}</p>
                  </div>
                  <span className="text-xs text-gray-400">{new Date(l.created_at).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
