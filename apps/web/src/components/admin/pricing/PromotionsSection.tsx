import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { adminService } from '../../../services/admin'
import type { CouponCode } from '../../../types'

export function PromotionsSection() {
  const [coupons, setCoupons] = useState<CouponCode[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [form, setForm] = useState({ code: '', discount_type: 'percentage' as 'percentage' | 'fixed', discount_value: '15', max_uses: '100', expires_at: '' })

  const load = async () => {
    setLoading(true)
    try {
      const res = await adminService.getCouponCodes()
      setCoupons(Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [])
    } catch {
      setCoupons([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const createCoupon = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.code.trim()) return
    try {
      await adminService.createCouponCode({
        code: form.code.trim().toUpperCase(),
        discount_type: form.discount_type,
        discount_value: Number(form.discount_value) || 0,
        max_uses: Number(form.max_uses) || 100,
        expires_at: form.expires_at || undefined,
        status: 1,
      })
      toast.success('Promotion code created')
      setShowCreate(false)
      setForm({ code: '', discount_type: 'percentage', discount_value: '15', max_uses: '100', expires_at: '' })
      await load()
    } catch {
      toast.error('Failed to create promotion code')
    }
  }

  const removeCoupon = async (id: string) => {
    try {
      await adminService.deleteCouponCode(id)
      toast.success('Promotion deleted')
      await load()
    } catch {
      toast.error('Failed to delete promotion')
    }
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-white">Membership Promotions &amp; Coupon Codes</h2>
          <p className="text-xs text-gray-500">Live discount codes persisted in PostgreSQL (`/admin/coupon-codes`).</p>
        </div>
        <button onClick={() => setShowCreate(true)} className="px-3.5 py-1.5 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600">
          + New Promotion
        </button>
      </div>

      {loading ? (
        <div className="py-10 text-center text-xs text-gray-400">Loading promotions...</div>
      ) : coupons.length === 0 ? (
        <div className="py-10 text-center text-xs text-gray-500">No promotion codes configured yet.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                <th className="py-2 px-2">Code</th>
                <th className="py-2 px-2">Discount</th>
                <th className="py-2 px-2">Usage</th>
                <th className="py-2 px-2">Expires</th>
                <th className="py-2 px-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {coupons.map((c) => (
                <tr key={c.id} className="border-b border-gray-50 dark:border-gray-700/50">
                  <td className="py-2 px-2 font-mono font-semibold text-orange-600">{c.code}</td>
                  <td className="py-2 px-2">{c.discount_type === 'percentage' ? `${c.discount_value}%` : `£${c.discount_value}`}</td>
                  <td className="py-2 px-2">{c.used_count ?? 0} / {c.max_uses ?? '∞'}</td>
                  <td className="py-2 px-2 text-gray-500">{c.expires_at ? new Date(c.expires_at).toLocaleDateString() : 'Never'}</td>
                  <td className="py-2 px-2">
                    <button onClick={() => void removeCoupon(c.id)} className="px-2 py-0.5 rounded bg-red-50 text-red-600 text-xs">Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setShowCreate(false)}>
          <form onSubmit={createCoupon} onClick={(e) => e.stopPropagation()} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 w-full max-w-sm p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">Create Coupon Code</h3>
            <input required placeholder="Code (e.g. LAUNCH20)" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
            <div className="grid grid-cols-2 gap-2">
              <select value={form.discount_type} onChange={(e) => setForm({ ...form, discount_type: e.target.value as 'percentage' | 'fixed' })} className="border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white">
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed Amount</option>
              </select>
              <input type="number" step="0.01" placeholder="Discount" value={form.discount_value} onChange={(e) => setForm({ ...form, discount_value: e.target.value })} className="border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
            </div>
            <input type="date" value={form.expires_at} onChange={(e) => setForm({ ...form, expires_at: e.target.value })} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-orange-500 text-white font-semibold">Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
