import api from './api'

export interface PublicBookingService {
  id: string
  name: string
  description: string | null
  price: number | null
  currency: string
  duration: number | null
  status: string
}

export interface PublicBookingAvailability {
  day_of_week: number
  start_time: string
  end_time: string
  is_closed: boolean
}

export interface PublicBookingConfig {
  business: {
    id: string
    name: string
    slug: string
    email: string | null
    phone: string | null
    website: string | null
  }
  enabled: boolean
  default_duration: number
  buffer: number
  lead_time_hours: number
  advance_window_days: number
  require_payment: boolean
  confirmation_message: string | null
  cancellation_policy: string | null
  availability: PublicBookingAvailability[]
  services: PublicBookingService[]
}

export interface PublicSlotResult {
  date: string
  duration: number
  slots: string[]
  enabled: boolean
  lead_time_hours?: number
  advance_window_days?: number
}

export interface PublicBookingPayload {
  service_id?: string
  customer_name: string
  customer_email: string
  customer_phone?: string
  date: string
  start_time: string
  notes?: string
}

/* services/api.ts already strips the { success, data, message } envelope. */
const unwrap = <T,>(res: { data: T }): T => res.data

export const publicBookingService = {
  async getConfig(businessId: string): Promise<PublicBookingConfig | null> {
    try {
      const res = await api.get(`/public/businesses/${businessId}/booking-config`)
      return unwrap<PublicBookingConfig>(res)
    } catch {
      return null
    }
  },

  async getSlots(businessId: string, date: string, serviceId?: string): Promise<PublicSlotResult | null> {
    try {
      const res = await api.get(`/public/businesses/${businessId}/availability`, {
        params: { date, ...(serviceId ? { service_id: serviceId } : {}) },
      })
      return unwrap<PublicSlotResult>(res)
    } catch {
      return null
    }
  },

  async book(businessId: string, payload: PublicBookingPayload): Promise<{ id: string } | null> {
    try {
      const res = await api.post(`/public/businesses/${businessId}/appointments`, payload)
      return unwrap<{ id: string }>(res)
    } catch {
      return null
    }
  },
}
