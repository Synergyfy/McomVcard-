import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import { adminService } from '../../../services/admin'
import type { MembershipTierConfig, ProgressionMetric, ProgressionRuleConfig, User } from '../../../types'

type TabKey = 'tiers' | 'rules' | 'consumers'

const METRICS: { value: ProgressionMetric; label: string }[] = [
  { value: 'points', label: 'Points' },
  { value: 'stamps', label: 'Stamps' },
  { value: 'scans', label: 'QR Scans' },
  { value: 'shares', label: 'Shares' },
  { value: 'exchanges', label: 'Exchanges' },
  { value: 'redeems', label: 'Redemptions' },
  { value: 'referrals', label: 'Referrals' },
  { value: 'connected_businesses', label: 'Connected Businesses' },
]

export default function ConsumerMembershipsPage() {
  const [tab, setTab] = useState<TabKey>('tiers')
  const [tiers, setTiers] = useState<MembershipTierConfig[]>([])
  const [rules, setRules] = useState<ProgressionRuleConfig[]>([])
  const [consumers, setConsumers] = useState<User[]>([])
  const [memberships, setMemberships] = useState<Record<string, unknown>[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [tierModal, setTierModal] = useState<Partial<MembershipTierConfig> | null>(null)
  const [ruleModal, setRuleModal] = useState<Partial<ProgressionRuleConfig> | null>(null)
  const [promoteUser, setPromoteUser] = useState<{ id: string; name: string } | null>(null)
  const [promoteTierId, setPromoteTierId] = useState<string>('')
  const [promoteReason, setPromoteReason] = useState('')

  const loadAll = async () => {
    setLoading(true)
    setError(null)
    try {
      const [tRes, rRes, mRes, cRes] = await Promise.all([
        adminService.getMembershipTiers().catch(() => []),
        adminService.getProgressionRules().catch(() => []),
        adminService.getMemberships({ page: 1, limit: 100 }).catch(() => ({ data: [] })),
        adminService.getUsers({ role: 'CONSUMER', page: 1, limit: 100 }).catch(() => ({ data: [] })),
      ])
      setTiers(Array.isArray(tRes) ? [...tRes].sort((a, b) => a.display_order - b.display_order) : [])
      setRules(Array.isArray(rRes) ? rRes : [])
      setMemberships(Array.isArray(mRes?.data) ? mRes.data : [])
      setConsumers(Array.isArray(cRes?.data) ? cRes.data : [])
    } catch {
      setError('Failed to load consumer membership configuration')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadAll()
  }, [])

  const variantText = (variant?: string | null) =>
    variant === 'pro_plus' ? 'Pro+' : variant === 'pro' ? 'Pro' : 'Standard'

  const updateTierIdentity = (patch: Partial<MembershipTierConfig>) => {
    if (!tierModal) return
    const next = { ...tierModal, ...patch }
    if (next.group_key) {
      const groupTitle = next.group_key.charAt(0).toUpperCase() + next.group_key.slice(1)
      next.name = next.variant === 'standard' || !next.variant ? groupTitle : `${groupTitle} ${variantText(next.variant)}`
    }
    setTierModal(next)
  }

  const saveTier = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!tierModal?.name?.trim()) {
      toast.error('Tier name is required')
      return
    }
    const payload: Partial<MembershipTierConfig> & { name: string } = {
      name: tierModal.name.trim(),
      slug: (tierModal.slug || tierModal.name).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      group_key: tierModal.group_key?.trim().toLowerCase() || undefined,
      variant: tierModal.variant || 'standard',
      description: tierModal.description || '',
      family_card_limit: Number(tierModal.family_card_limit ?? 0),
      friend_card_limit: Number(tierModal.friend_card_limit ?? 0),
      e_card_allowed: Boolean(tierModal.e_card_allowed),
      max_e_cards: Number(tierModal.max_e_cards ?? 0),
      e_card_max_value: Number(tierModal.e_card_max_value ?? 0),
      display_order: Number(tierModal.display_order ?? tiers.length + 1),
      is_active: tierModal.is_active !== false,
    }
    try {
      if (tierModal.id) {
        await adminService.updateMembershipTier(tierModal.id, payload)
        toast.success('Consumer level updated')
      } else {
        await adminService.createMembershipTier(payload)
        toast.success('Consumer level created')
      }
      setTierModal(null)
      await loadAll()
    } catch {
      toast.error('Failed to save consumer level')
    }
  }

  const removeTier = async (tier: MembershipTierConfig) => {
    try {
      await adminService.deleteMembershipTier(tier.id)
      toast.success(`${tier.name} deleted`)
      await loadAll()
    } catch {
      toast.error('Cannot delete tier while referenced by active records')
    }
  }

  const saveRule = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!ruleModal?.target_tier_id) {
      toast.error('Target level is required')
      return
    }
    const payload = {
      source_tier_id: ruleModal.source_tier_id || null,
      target_tier_id: ruleModal.target_tier_id,
      metric: (ruleModal.metric || 'referrals') as ProgressionMetric,
      threshold: Number(ruleModal.threshold ?? 1),
      auto_upgrade: ruleModal.auto_upgrade !== false,
      is_active: ruleModal.is_active !== false,
    }
    try {
      if (ruleModal.id) {
        await adminService.updateProgressionRule(ruleModal.id, payload)
        toast.success('Progression rule updated')
      } else {
        await adminService.createProgressionRule(payload)
        toast.success('Progression rule created')
      }
      setRuleModal(null)
      await loadAll()
    } catch {
      toast.error('Failed to save progression rule')
    }
  }

  const removeRule = async (rule: ProgressionRuleConfig) => {
    try {
      await adminService.deleteProgressionRule(rule.id)
      toast.success('Rule deleted')
      await loadAll()
    } catch {
      toast.error('Failed to delete rule')
    }
  }

  const submitPromote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!promoteUser || !promoteTierId) return
    try {
      await adminService.promoteConsumer(promoteUser.id, {
        target_tier_id: promoteTierId,
        reason: promoteReason.trim() || undefined,
      })
      toast.success(`${promoteUser.name} promoted`)
      setPromoteUser(null)
      setPromoteTierId('')
      setPromoteReason('')
      await loadAll()
    } catch {
      toast.error('Failed to promote consumer')
    }
  }

  const tierName = (id?: string | null) => tiers.find((t) => t.id === id)?.name || (id ? `Level #${id}` : 'Any')

  return (
    <div className="space-y-6">
      <Helmet><title>Consumer VCard Levels &amp; Progression Rules - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Consumer VCard Levels &amp; Progression Rules</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Configure consumer tiers, Family/Friend subcard limits, eCard eligibility, automated progression rules, and manual promotions.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setTierModal({ name: '', group_key: '', variant: 'standard', family_card_limit: 1, friend_card_limit: 2, e_card_allowed: false, max_e_cards: 0, e_card_max_value: 0, display_order: tiers.length + 1, is_active: true })}
            className="px-3.5 py-2 rounded-lg bg-purple-600 text-white text-xs font-semibold hover:bg-purple-700"
          >
            + New Level
          </button>
          <button
            onClick={() => setRuleModal({ metric: 'referrals', threshold: 5, auto_upgrade: true, is_active: true, target_tier_id: tiers[0]?.id })}
            className="px-3.5 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600"
          >
            + New Rule
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={() => setTab('tiers')} className={`px-3.5 py-2 rounded-lg text-xs font-semibold ${tab === 'tiers' ? 'bg-purple-600 text-white' : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'}`}>
          Consumer Levels ({tiers.length})
        </button>
        <button onClick={() => setTab('rules')} className={`px-3.5 py-2 rounded-lg text-xs font-semibold ${tab === 'rules' ? 'bg-purple-600 text-white' : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'}`}>
          Progression Rules ({rules.length})
        </button>
        <button onClick={() => setTab('consumers')} className={`px-3.5 py-2 rounded-lg text-xs font-semibold ${tab === 'consumers' ? 'bg-purple-600 text-white' : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'}`}>
          Consumers &amp; Manual Promote ({consumers.length})
        </button>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-12 text-center text-xs text-gray-400">
          Loading consumer levels &amp; rules...
        </div>
      ) : error ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-10 text-center space-y-2">
          <p className="text-xs text-red-500">{error}</p>
          <button onClick={() => void loadAll()} className="px-3 py-1.5 rounded-lg bg-purple-600 text-white text-xs">Retry</button>
        </div>
      ) : tab === 'tiers' ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          {tiers.length === 0 ? (
            <p className="text-xs text-gray-500 py-10 text-center">No consumer membership tiers configured yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                    <th className="py-2 px-2">Order</th>
                    <th className="py-2 px-2">Level Name</th>
                    <th className="py-2 px-2">Group</th>
                    <th className="py-2 px-2">Variant</th>
                    <th className="py-2 px-2">Family Limit</th>
                    <th className="py-2 px-2">Friend Limit</th>
                    <th className="py-2 px-2">eCard Eligibility</th>
                    <th className="py-2 px-2">Status</th>
                    <th className="py-2 px-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {tiers.map((t) => (
                    <tr key={t.id} className="border-b border-gray-50 dark:border-gray-700/50">
                      <td className="py-2.5 px-2 font-mono text-gray-500">#{t.display_order}</td>
                      <td className="py-2.5 px-2">
                        <p className="font-semibold text-gray-900 dark:text-white">{t.name}</p>
                        <p className="text-xs text-gray-400">{t.slug}</p>
                      </td>
                      <td className="py-2.5 px-2 capitalize">{t.group_key || '—'}</td>
                      <td className="py-2.5 px-2">{variantText(t.variant)}</td>
                      <td className="py-2.5 px-2">{t.family_card_limit}</td>
                      <td className="py-2.5 px-2">{t.friend_card_limit}</td>
                      <td className="py-2.5 px-2">
                        {t.e_card_allowed ? `Yes (${t.max_e_cards} max, £${t.e_card_max_value ?? 0})` : 'Disabled'}
                      </td>
                      <td className="py-2.5 px-2">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${t.is_active ? 'bg-green-50 text-green-600' : 'bg-gray-100 text-gray-500'}`}>
                          {t.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 flex gap-1.5">
                        <button onClick={() => setTierModal(t)} className="px-2 py-1 rounded bg-purple-50 text-purple-600 text-xs font-semibold">Edit</button>
                        <button onClick={() => void removeTier(t)} className="px-2 py-1 rounded bg-red-50 text-red-600 text-xs font-semibold">Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : tab === 'rules' ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          {rules.length === 0 ? (
            <p className="text-xs text-gray-500 py-10 text-center">No progression rules configured yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                    <th className="py-2 px-2">Upgrade Path</th>
                    <th className="py-2 px-2">Condition</th>
                    <th className="py-2 px-2">Mode</th>
                    <th className="py-2 px-2">Status</th>
                    <th className="py-2 px-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rules.map((r) => (
                    <tr key={r.id} className="border-b border-gray-50 dark:border-gray-700/50">
                      <td className="py-2.5 px-2 font-semibold text-gray-900 dark:text-white">
                        {r.source_tier?.name || tierName(r.source_tier_id)} → {r.target_tier?.name || tierName(r.target_tier_id)}
                      </td>
                      <td className="py-2.5 px-2">{r.metric} ≥ {r.threshold}</td>
                      <td className="py-2.5 px-2">{r.auto_upgrade ? 'Auto' : 'Manual'}</td>
                      <td className="py-2.5 px-2">{r.is_active ? 'Active' : 'Paused'}</td>
                      <td className="py-2.5 px-2 flex gap-1.5">
                        <button onClick={() => setRuleModal(r)} className="px-2 py-1 rounded bg-orange-50 text-orange-600 text-xs font-semibold">Edit</button>
                        <button onClick={() => void removeRule(r)} className="px-2 py-1 rounded bg-red-50 text-red-600 text-xs font-semibold">Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-3">
          <p className="text-xs text-gray-500">Active membership records: {memberships.length}</p>
          {consumers.length === 0 ? (
            <p className="text-xs text-gray-500 py-10 text-center">No consumer accounts registered yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                    <th className="py-2 px-2">Consumer</th>
                    <th className="py-2 px-2">Email</th>
                    <th className="py-2 px-2">Status</th>
                    <th className="py-2 px-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {consumers.map((c) => {
                    const displayName = c.name || [c.first_name, c.last_name].filter(Boolean).join(' ') || c.email
                    return (
                      <tr key={c.id} className="border-b border-gray-50 dark:border-gray-700/50">
                        <td className="py-2 px-2 font-medium text-gray-900 dark:text-white">{displayName}</td>
                        <td className="py-2 px-2 text-gray-500">{c.email}</td>
                        <td className="py-2 px-2">{c.status}</td>
                        <td className="py-2 px-2">
                          <button
                            onClick={() => {
                              setPromoteUser({ id: c.id, name: displayName })
                              setPromoteTierId(tiers[0]?.id || '')
                            }}
                            className="px-2.5 py-1 rounded bg-purple-50 text-purple-600 hover:bg-purple-100 text-xs font-semibold"
                          >
                            Promote Level
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tierModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setTierModal(null)}>
          <form onSubmit={saveTier} onClick={(e) => e.stopPropagation()} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 w-full max-w-md p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">{tierModal.id ? 'Edit Consumer Level' : 'Create Consumer Level'}</h3>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-gray-500 mb-1">Base level</label>
                <input
                  placeholder="e.g. bronze"
                  aria-label="Base level"
                  value={tierModal.group_key || ''}
                  onChange={(e) => updateTierIdentity({ group_key: e.target.value })}
                  className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Variant</label>
                <select
                  value={tierModal.variant || 'standard'}
                  aria-label="Variant"
                  onChange={(e) => updateTierIdentity({ variant: e.target.value as MembershipTierConfig['variant'] })}
                  className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                >
                  <option value="standard">Standard</option>
                  <option value="pro">Pro</option>
                  <option value="pro_plus">Pro+</option>
                </select>
              </div>
            </div>
            <input required placeholder="Level Name (e.g. Gold)" value={tierModal.name || ''} onChange={(e) => setTierModal({ ...tierModal, name: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
            <p className="text-xs text-gray-400">Each base level can have one Standard, one Pro and one Pro+ variant.</p>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs text-gray-500 mb-1">Family Limit</label>
                <input type="number" min="0" value={tierModal.family_card_limit ?? 0} onChange={(e) => setTierModal({ ...tierModal, family_card_limit: Number(e.target.value) })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Friend Limit</label>
                <input type="number" min="0" value={tierModal.friend_card_limit ?? 0} onChange={(e) => setTierModal({ ...tierModal, friend_card_limit: Number(e.target.value) })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Display Order</label>
                <input type="number" min="1" value={tierModal.display_order ?? 1} onChange={(e) => setTierModal({ ...tierModal, display_order: Number(e.target.value) })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
            </div>
            <label className="flex items-center gap-2 text-gray-700 dark:text-gray-200">
              <input type="checkbox" checked={Boolean(tierModal.e_card_allowed)} onChange={(e) => setTierModal({ ...tierModal, e_card_allowed: e.target.checked })} />
              Allow eCards for this level
            </label>
            {tierModal.e_card_allowed && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Max eCards</label>
                  <input type="number" min="0" value={tierModal.max_e_cards ?? 0} onChange={(e) => setTierModal({ ...tierModal, max_e_cards: Number(e.target.value) })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Max eCard Value (£)</label>
                  <input type="number" min="0" step="0.01" value={tierModal.e_card_max_value ?? 0} onChange={(e) => setTierModal({ ...tierModal, e_card_max_value: Number(e.target.value) })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
                </div>
              </div>
            )}
            <label className="flex items-center gap-2 text-gray-700 dark:text-gray-200">
              <input type="checkbox" checked={tierModal.is_active !== false} onChange={(e) => setTierModal({ ...tierModal, is_active: e.target.checked })} />
              Active
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setTierModal(null)} className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-purple-600 text-white font-semibold">Save Level</button>
            </div>
          </form>
        </div>
      )}

      {ruleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setRuleModal(null)}>
          <form onSubmit={saveRule} onClick={(e) => e.stopPropagation()} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 w-full max-w-md p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">{ruleModal.id ? 'Edit Progression Rule' : 'Create Progression Rule'}</h3>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-gray-500 mb-1">From Level</label>
                <select value={ruleModal.source_tier_id ?? ''} onChange={(e) => setRuleModal({ ...ruleModal, source_tier_id: e.target.value || null })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white">
                  <option value="">Any Level</option>
                  {tiers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Target Level *</label>
                <select required value={ruleModal.target_tier_id ?? ''} onChange={(e) => setRuleModal({ ...ruleModal, target_tier_id: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white">
                  <option value="">Select Level...</option>
                  {tiers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-gray-500 mb-1">Metric</label>
                <select value={ruleModal.metric || 'referrals'} onChange={(e) => setRuleModal({ ...ruleModal, metric: e.target.value as ProgressionMetric })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white">
                  {METRICS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Threshold Value</label>
                <input type="number" min="0" value={ruleModal.threshold ?? 1} onChange={(e) => setRuleModal({ ...ruleModal, threshold: Number(e.target.value) })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
            </div>
            <label className="flex items-center gap-2 text-gray-700 dark:text-gray-200">
              <input type="checkbox" checked={ruleModal.auto_upgrade !== false} onChange={(e) => setRuleModal({ ...ruleModal, auto_upgrade: e.target.checked })} />
              Auto-promote when threshold reached
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRuleModal(null)} className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-orange-500 text-white font-semibold">Save Rule</button>
            </div>
          </form>
        </div>
      )}

      {promoteUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setPromoteUser(null)}>
          <form onSubmit={submitPromote} onClick={(e) => e.stopPropagation()} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 w-full max-w-sm p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">Promote {promoteUser.name}</h3>
            <select required value={promoteTierId} onChange={(e) => setPromoteTierId(e.target.value)} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white">
              <option value="">Select target level...</option>
              {tiers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <input placeholder="Audit reason (optional)" value={promoteReason} onChange={(e) => setPromoteReason(e.target.value)} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPromoteUser(null)} className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-purple-600 text-white font-semibold">Confirm Promotion</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
