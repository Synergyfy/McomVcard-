import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { plansService, type Plan } from '../../../services/plans'
import { getCapabilitySchemaForAudience } from '../../../services/planCapabilitySchema'

export function PlansPricingSection() {
  const [plans, setPlans] = useState<Plan[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<Plan | null>(null)
  const [saving, setSaving] = useState(false)
  const [creating, setCreating] = useState(false)
  const [newForm, setNewForm] = useState({
    name: '',
    description: '',
    price: '0',
    currency: 'GBP',
    durationDays: '30',
  })

  const loadPlans = async () => {
    setLoading(true)
    try {
      const list = await plansService.list('business')
      setPlans(Array.isArray(list) ? list : [])
    } catch {
      toast.error('Failed to load business plans')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadPlans()
  }, [])

  const schema = getCapabilitySchemaForAudience('business')

  const saveEdit = async () => {
    if (!editing) return
    setSaving(true)
    try {
      await plansService.update(editing.id, {
        name: editing.name,
        description: editing.description,
        currency: editing.currency || 'GBP',
        status: editing.status,
        configuration: editing.configuration ?? undefined,
        variants: editing.variants.map((v) => ({
          key: v.key,
          price: Number(v.price) || 0,
          description: v.description,
          isActive: v.isActive,
        })),
      })
      toast.success(`${editing.name} saved`)
      setEditing(null)
      await loadPlans()
    } catch {
      toast.error('Failed to update plan')
    } finally {
      setSaving(false)
    }
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newForm.name.trim()) return
    setSaving(true)
    try {
      await plansService.create({
        name: newForm.name.trim(),
        description: newForm.description.trim(),
        audience: 'business',
        currency: newForm.currency || 'GBP',
        status: 'active',
        variants: [
          {
            key: 'standard',
            price: Number(newForm.price) || 0,
            isActive: true,
          },
        ],
      })
      toast.success('Business plan created')
      setCreating(false)
      setNewForm({ name: '', description: '', price: '0', currency: 'GBP', durationDays: '30' })
      await loadPlans()
    } catch {
      toast.error('Failed to create plan')
    } finally {
      setSaving(false)
    }
  }

  const deletePlan = async (plan: Plan) => {
    try {
      await plansService.remove(plan.id)
      toast.success(`${plan.name} deleted`)
      await loadPlans()
    } catch {
      toast.error('Cannot delete plan (check active subscriptions)')
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-white">Business Plans &amp; Pricing</h2>
          <p className="text-xs text-gray-500">Single source of truth stored in PostgreSQL (`/admin/plans?audience=business`). Zero hardcoded tiers.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/admin/plans" className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-medium text-gray-700 dark:text-gray-200">
            Full Plan Manager
          </Link>
          <button onClick={() => setCreating(true)} className="px-3.5 py-1.5 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600">
            + Create Plan
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-10 text-center text-xs text-gray-400">
          Loading business plans...
        </div>
      ) : plans.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-10 text-center text-xs text-gray-500">
          No business plans found in PostgreSQL. Click &ldquo;Create Plan&rdquo; to configure one.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {plans.map((p) => {
            const basePrice = Number(p.variants?.[0]?.price ?? 0)
            const quotas = p.configuration?.quotas || {}
            const isActive = p.status === 'active'
            return (
              <div key={p.id} className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-gray-900 dark:text-white">{p.name}</h3>
                    <p className="text-xs text-gray-500">{p.description || 'Business membership plan'}</p>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${isActive ? 'bg-green-50 text-green-600' : 'bg-gray-100 text-gray-500'}`}>
                    {p.status}
                  </span>
                </div>
                <div className="text-xl font-bold text-orange-600">
                  {p.currency} {basePrice.toFixed(2)}
                  <span className="text-xs font-normal text-gray-400"> / {p.variants?.[0]?.durationDays ?? 30}d</span>
                </div>
                <div className="text-xs text-gray-600 dark:text-gray-300 space-y-1 border-t border-gray-100 dark:border-gray-700 pt-2">
                  {schema.quotas.slice(0, 4).map((q) => (
                    <div key={q.key} className="flex justify-between">
                      <span className="text-gray-400">{q.label}</span>
                      <span className="font-medium">{quotas[q.key] === undefined ? '—' : String(quotas[q.key])}</span>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2 pt-2">
                  <button onClick={() => setEditing({ ...p, variants: p.variants.map((v) => ({ ...v })), configuration: { quotas: { ...(p.configuration?.quotas || {}) }, featureFlags: { ...(p.configuration?.featureFlags || {}) } } })} className="flex-1 px-3 py-1.5 rounded-lg bg-orange-50 text-orange-600 text-xs font-semibold hover:bg-orange-100">
                    Edit Pricing &amp; Entitlements
                  </button>
                  <button onClick={() => void deletePlan(p)} className="px-2.5 py-1.5 rounded-lg bg-red-50 text-red-600 text-xs hover:bg-red-100">
                    Delete
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto" onClick={() => setEditing(null)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 w-full max-w-xl p-5 space-y-4 my-8">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">Edit Plan — {editing.name}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-xs text-gray-500 mb-1">Plan Name</label>
                <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Base Variant Price ({editing.currency})</label>
                <input
                  type="number"
                  step="0.01"
                  value={editing.variants[0]?.price ?? 0}
                  onChange={(e) => {
                    const nextVars = editing.variants.length > 0 ? [...editing.variants] : [{ key: 'standard' as const, name: 'Standard', durationDays: 30, price: 0, description: '', features: null, rules: null, configuration: null, stripePriceId: null, paypalPlanId: null, isActive: true }]
                    nextVars[0] = { ...nextVars[0], price: Number(e.target.value) }
                    setEditing({ ...editing, variants: nextVars })
                  }}
                  className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Status</label>
                <select value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white">
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Description</label>
                <input value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              </div>
            </div>

            <div className="border-t border-gray-100 dark:border-gray-700 pt-3 max-h-60 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {schema.quotas.map((q) => {
                const quotas = editing.configuration?.quotas || {}
                const val = quotas[q.key]
                return (
                  <div key={q.key}>
                    <label className="block text-xs text-gray-500 mb-1">{q.label}</label>
                    <input
                      type="number"
                      value={val === undefined ? '' : String(val)}
                      onChange={(e) => setEditing({
                        ...editing,
                        configuration: {
                          ...editing.configuration,
                          quotas: { ...quotas, [q.key]: Number(e.target.value) },
                        },
                      })}
                      className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    />
                  </div>
                )
              })}
              {schema.featureFlags.map((f) => {
                const flags = editing.configuration?.featureFlags || {}
                return (
                  <label key={f.key} className="flex items-center gap-2 text-gray-700 dark:text-gray-300 pt-2">
                    <input
                      type="checkbox"
                      checked={Boolean(flags[f.key])}
                      onChange={(e) => setEditing({
                        ...editing,
                        configuration: {
                          ...editing.configuration,
                          featureFlags: { ...flags, [f.key]: e.target.checked },
                        },
                      })}
                    />
                    {f.label}
                  </label>
                )
              })}
            </div>

            <div className="flex justify-end gap-2">
              <button onClick={() => setEditing(null)} className="px-3.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-xs">Cancel</button>
              <button disabled={saving} onClick={() => void saveEdit()} className="px-4 py-1.5 rounded-lg bg-orange-500 text-white text-xs font-semibold disabled:opacity-50">
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {creating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setCreating(false)}>
          <form onSubmit={handleCreate} onClick={(e) => e.stopPropagation()} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 w-full max-w-md p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">Create Business Plan</h3>
            <input required placeholder="Plan name (e.g. Gold Pro)" value={newForm.name} onChange={(e) => setNewForm({ ...newForm, name: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
            <input placeholder="Short description" value={newForm.description} onChange={(e) => setNewForm({ ...newForm, description: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
            <div className="grid grid-cols-2 gap-2">
              <input type="number" step="0.01" placeholder="Price" value={newForm.price} onChange={(e) => setNewForm({ ...newForm, price: e.target.value })} className="border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
              <input type="number" min="1" placeholder="Duration (days)" value={newForm.durationDays} onChange={(e) => setNewForm({ ...newForm, durationDays: e.target.value })} className="border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCreating(false)} className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-1.5 rounded-lg bg-orange-500 text-white font-semibold">Create</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
