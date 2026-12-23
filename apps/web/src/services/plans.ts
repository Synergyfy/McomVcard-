import { adminApi as adminClient } from './adminAuth'
import api from './api'

export type PlanVariantKey = 'standard' | 'pro' | 'pro_plus'
export type PlanAudience = 'business' | 'consumer'
export type PlanOrderMode = 'price_asc' | 'created_at' | 'updated_at' | 'custom'
export type RuleScope = 'All' | 'Admin setup' | 'Business usage' | 'Consumer usage' | 'Public page'

export interface PlanFeature {
  text: string
  description: string
  scope: RuleScope
}

export interface PlanRule {
  label: string
  values: Record<string, string>
  description: string
  scope: RuleScope
}

export interface PlanConfiguration {
  quotas?: Record<string, number | boolean>
  featureFlags?: Record<string, boolean>
}

export interface PlanVariant {
  key: PlanVariantKey
  name: string
  durationDays: number
  price: number
  description: string
  features: PlanFeature[] | null
  rules: PlanRule[] | null
  configuration: PlanConfiguration | null
  stripePriceId: string | null
  paypalPlanId: string | null
  isActive: boolean
}

export interface Plan {
  id: string
  name: string
  description: string
  audience: PlanAudience
  level: string | null
  popular: boolean
  sortOrder: number
  displayOrder?: number
  isPurchasableByConsumer?: boolean
  audienceRules?: Record<string, unknown>
  features: PlanFeature[]
  rules: PlanRule[]
  configuration: PlanConfiguration | null
  currency: string
  status: string
  type: string
  seasonId: string | null
  isDefault: boolean
  variants: PlanVariant[]
  createdAt: string
  updatedAt: string
}

export interface PlanVariantPayload {
  key: PlanVariantKey
  price: number
  description?: string
  features?: PlanFeature[]
  rules?: PlanRule[]
  configuration?: PlanConfiguration
  stripePriceId?: string
  paypalPlanId?: string
  isActive?: boolean
}

export interface PlanPayload {
  name: string
  description?: string
  audience: PlanAudience
  level?: string
  popular?: boolean
  sortOrder?: number
  displayOrder?: number
  isPurchasableByConsumer?: boolean
  audienceRules?: Record<string, unknown>
  features?: PlanFeature[]
  rules?: PlanRule[]
  configuration?: PlanConfiguration
  variants: PlanVariantPayload[]
  currency?: string
  status?: string
  type?: string
  seasonId?: string
  isDefault?: boolean
}

/** Extract the plan list from either a bare array or a nested API envelope. */
function toPlanArray(payload: unknown): Plan[] {
  if (Array.isArray(payload)) return payload as Plan[]
  if (payload && typeof payload === 'object') {
    const nested = (payload as { data?: unknown }).data
    if (Array.isArray(nested)) return nested as Plan[]
  }
  return []
}

export const plansService = {
  async list(audience?: PlanAudience): Promise<Plan[]> {
    const res = await adminClient.get('/admin/plans', { params: audience ? { audience } : undefined })
    return toPlanArray(res.data)
  },

  async listPublic(audience?: PlanAudience): Promise<Plan[]> {
    try {
      const res = await api.get('/plans/public', { params: audience ? { audience } : undefined })
      return toPlanArray(res.data)
    } catch {
      try {
        const res = await api.get('/plans', { params: audience ? { audience } : undefined })
        return toPlanArray(res.data)
      } catch {
        return []
      }
    }
  },

  async getOrderMode(): Promise<PlanOrderMode> {
    const res = await adminClient.get('/admin/plans/order')
    const mode = (res.data as { mode?: PlanOrderMode } | null)?.mode
    return mode ?? 'custom'
  },

  async setOrderMode(mode: PlanOrderMode): Promise<PlanOrderMode> {
    const res = await adminClient.patch('/admin/plans/order', { mode })
    return (res.data as { mode?: PlanOrderMode } | null)?.mode ?? mode
  },

  async reorder(planIds: string[]): Promise<void> {
    await adminClient.patch('/admin/plans/reorder', { planIds })
  },

  async get(id: string): Promise<Plan> {
    const res = await adminClient.get(`/admin/plans/${id}`)
    return res.data as Plan
  },

  async create(payload: PlanPayload): Promise<Plan> {
    const res = await adminClient.post('/admin/plans', payload)
    return res.data as Plan
  },

  async update(id: string, payload: Partial<PlanPayload> & { status?: string }): Promise<Plan> {
    const res = await adminClient.patch(`/admin/plans/${id}`, payload)
    return res.data as Plan
  },

  async remove(id: string): Promise<void> {
    await adminClient.delete(`/admin/plans/${id}`)
  },
}
