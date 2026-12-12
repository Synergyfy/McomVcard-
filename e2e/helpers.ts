import type { APIRequestContext, Page } from '@playwright/test'

export const API = (process.env.API_URL || 'http://localhost:9024/api').replace(/\/+$/, '')
export const WEB = (process.env.WEB_URL || 'http://localhost:9023').replace(/\/+$/, '')

export const credentials = {
  adminEmail: process.env.ADMIN_EMAIL || 'admin@centralhubsolution.com',
  adminPassword: process.env.ADMIN_PASSWORD || 'AdminPass2026!',
  ownerEmail: process.env.OWNER_EMAIL || 'owner@example.com',
  ownerPassword: process.env.OWNER_PASSWORD || 'owner123',
  consumerEmail: process.env.CONSUMER_EMAIL || 'user@example.com',
  consumerPassword: process.env.CONSUMER_PASSWORD || 'user123',
}

async function dataOf<T>(response: Awaited<ReturnType<APIRequestContext['post']>>): Promise<T> {
  if (!response.ok()) {
    throw new Error(`request failed: ${response.status()} ${await response.text()}`)
  }
  const body = await response.json()
  return (body?.data ?? body) as T
}

export async function login(api: APIRequestContext, email: string, password: string) {
  const response = await api.post(`${API}/login`, { data: { email, password } })
  const data = await dataOf<{ token: string; user: Record<string, unknown> }>(response)
  return data
}

export async function adminLogin(api: APIRequestContext) {
  const response = await api.post(`${API}/admin/auth/login`, {
    data: { email: credentials.adminEmail, password: credentials.adminPassword },
  })
  return dataOf<{ token: string; user: Record<string, unknown> }>(response)
}

export async function ownerBusiness(api: APIRequestContext, token: string) {
  const response = await api.get(`${API}/users/me/businesses`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  const businesses = await dataOf<Array<{ id: string; name: string }>>(response)
  if (!businesses.length) throw new Error('The owner account has no business')
  return businesses[0]
}

export async function createCard(
  api: APIRequestContext,
  token: string,
  businessId: string,
  format: 'vcard' | 'card',
) {
  const slug = `pw-${format}-${Date.now()}-${Math.floor(Math.random() * 1000)}`
  const response = await api.post(`${API}/cards`, {
    headers: { Authorization: `Bearer ${token}` },
    data:
      format === 'vcard'
        ? {
            slug,
            type: 'BUSINESS_VCARD',
            card_product: 'VCARD',
            audience: 'BUSINESS',
            business_id: businessId,
          }
        : {
            slug,
            type: 'BUSINESS_CARD',
            card_product: 'CARD',
            audience: 'BUSINESS',
            business_id: businessId,
          },
  })
  const card = await dataOf<{ id: string; slug: string }>(response)
  return card
}

export async function deleteCards(api: APIRequestContext, token: string, ids: string[]) {
  for (const id of ids) {
    await api.delete(`${API}/cards/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => undefined)
  }
}

/* The web keeps the user in localStorage and refreshes the short-lived token
   from the HttpOnly cookie, so seeding both is enough for a real signed-in
   page load. */
export async function signInPage(page: Page, email: string, password: string) {
  const response = await page.request.post(`${API}/login`, { data: { email, password } })
  const data = await dataOf<{ user: Record<string, unknown> }>(response)
  await page.addInitScript((user) => {
    localStorage.setItem('auth_user', JSON.stringify(user))
  }, data.user)
}
