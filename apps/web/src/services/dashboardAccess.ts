import api from './api'
import { adminApi } from './adminAuth'
import type {
  AccessChange,
  DashboardAccessStateMap,
  DashboardAudience,
  DashboardStatesBySurface,
  EffectiveImpact,
  NormalizedAccessChange,
} from '@mcom/dashboard-access-catalog'

export interface MemberDashboardAccessSnapshot {
  surface: DashboardAudience
  version: number
  catalogVersion: string
  updatedAt: string
  states: DashboardAccessStateMap
}

export interface AdminDashboardAccessSnapshot {
  version: number
  updatedAt: string
  updatedBy: { id: string | null; name: string | null; email: string | null } | null
  catalogVersion: string
  states: DashboardStatesBySurface
}

export interface DashboardAccessPreviewResult {
  valid: true
  version: number
  catalogVersion: string
  rawChanges: NormalizedAccessChange[]
  impact: Record<DashboardAudience, EffectiveImpact>
  changes: AccessChange[]
}

export interface DashboardAccessSaveResult {
  changed: boolean
  version: number
  catalogVersion: string
  updatedAt: string
  updatedBy: AdminDashboardAccessSnapshot['updatedBy']
  states: DashboardStatesBySurface
  rawChanges: NormalizedAccessChange[]
  impact: Record<DashboardAudience, EffectiveImpact>
  auditId: string | null
}

export interface DashboardAccessAuditItem {
  id: string
  version: number
  actorId: string | null
  actorName: string | null
  actorEmail: string | null
  catalogVersion: string
  rawChanges: NormalizedAccessChange[]
  effectiveSummary: Record<string, any>
  createdAt: string
}

export interface DashboardAccessAuditPage {
  items: DashboardAccessAuditItem[]
  total: number
  page: number
  limit: number
  totalPages: number
}

export interface PreviewTokenResult {
  token: string
  expiresIn: number
  expiresAt: string
  previewPath: string
  surface: string | null
}

export async function fetchMyDashboardAccess(): Promise<MemberDashboardAccessSnapshot> {
  const res = await api.get<MemberDashboardAccessSnapshot>('/dashboard-access/me')
  return res.data
}

export async function fetchAdminDashboardAccess(): Promise<AdminDashboardAccessSnapshot> {
  const res = await adminApi.get<AdminDashboardAccessSnapshot>('/admin/dashboard-access')
  return res.data
}

export async function previewAdminDashboardAccess(changes: AccessChange[]): Promise<DashboardAccessPreviewResult> {
  const res = await adminApi.post<DashboardAccessPreviewResult>('/admin/dashboard-access/preview', { changes })
  return res.data
}

export async function saveAdminDashboardAccess(payload: {
  expectedVersion: number
  catalogVersion: string
  changes: AccessChange[]
}): Promise<DashboardAccessSaveResult> {
  const res = await adminApi.put<DashboardAccessSaveResult>('/admin/dashboard-access', payload)
  return res.data
}

export async function fetchDashboardAccessAudit(page = 1, limit = 20): Promise<DashboardAccessAuditPage> {
  const res = await adminApi.get<DashboardAccessAuditPage>('/admin/dashboard-access/audit', {
    params: { page, limit },
  })
  return res.data
}

export async function mintAdminDashboardAccessPreviewToken(surface?: DashboardAudience): Promise<PreviewTokenResult> {
  const res = await adminApi.post<PreviewTokenResult>(
    '/admin/dashboard-access/preview-token',
    surface ? { surface } : {},
  )
  return res.data
}

export async function verifyDashboardAccessPreviewToken(token: string): Promise<{ valid: true; expiresAt: string }> {
  const base = (import.meta.env.VITE_API_URL as string | undefined) || '/api'
  const res = await fetch(`${base.replace(/\/+$/, '')}/dashboard-access/preview/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    credentials: 'omit',
    body: JSON.stringify({ token }),
  })
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    const error: any = new Error(body?.message || 'Preview token is invalid or has expired')
    error.code = body?.error || body?.code || 'INVALID_PREVIEW_TOKEN'
    throw error
  }
  return body?.data ?? body
}

export function extractApiError(error: any): { status?: number; code?: string; message?: string; details?: any } {
  const status = error?.response?.status
  const data = error?.response?.data
  return {
    status,
    code: data?.error ?? data?.code,
    message: data?.message ?? error?.message,
    details: data?.details,
  }
}
