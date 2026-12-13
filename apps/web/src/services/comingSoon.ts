import api from './api'

export interface ComingSoonModule {
  id: string
  key: string
  title: string
  badge_text: string
  custom_message: string
  cta_label: string | null
  is_visible: boolean
  target_audiences: string[]
  sort_order: number
  updated_at?: string
}

export async function getComingSoonModules(audience?: 'business' | 'consumer'): Promise<ComingSoonModule[]> {
  try {
    const res = await api.get<ComingSoonModule[]>('/coming-soon', {
      params: audience ? { audience } : undefined,
    })
    return Array.isArray(res.data) ? res.data : []
  } catch {
    return []
  }
}

export const comingSoonService = {
  getModules: getComingSoonModules,
}
