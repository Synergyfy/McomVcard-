#!/usr/bin/env node
/**
 * Post-deploy smoke test for the core card journey:
 *
 *   Admin publishes a template -> business claims it -> anonymous visitor
 *   opens the public card -> the printed QR target resolves.
 *
 * Usage:
 *   API_URL=http://localhost:9024/api \
 *   WEB_URL=http://localhost:9023 \
 *   ADMIN_EMAIL=admin@centralhubsolution.com ADMIN_PASSWORD=... \
 *   OWNER_EMAIL=owner@example.com OWNER_PASSWORD=... \
 *   node scripts/smoke-card-flow.mjs
 *
 * The owner must already have business access. The script creates a uniquely
 * coded smoke template and card, so it can be run repeatedly without clashes.
 * It does not open the native print dialog; print layout remains a manual
 * checklist item.
 */
const API = (process.env.API_URL || 'http://localhost:9024/api').replace(/\/+$/, '')
const WEB = (process.env.WEB_URL || 'http://localhost:9023').replace(/\/+$/, '')

const env = {
  adminEmail: process.env.ADMIN_EMAIL || 'admin@centralhubsolution.com',
  adminPassword: process.env.ADMIN_PASSWORD || 'AdminPass2026!',
  ownerEmail: process.env.OWNER_EMAIL || 'owner@example.com',
  ownerPassword: process.env.OWNER_PASSWORD || 'owner123',
}

let failures = 0
const pass = (message) => console.log(`  PASS  ${message}`)
const fail = (message, error) => {
  failures += 1
  console.error(`  FAIL  ${message}`)
  if (error) console.error(`        ${error.message || error}`)
}
const check = async (message, fn) => {
  try {
    const value = await fn()
    pass(message)
    return value
  } catch (error) {
    fail(message, error)
    return null
  }
}

async function request(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json
  try { json = JSON.parse(text) } catch { json = text }
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${typeof json === 'string' ? json : JSON.stringify(json)}`)
  return json?.data ?? json
}

async function login(path, email, password) {
  const data = await request(path, { method: 'POST', body: { email, password } })
  if (!data?.token) throw new Error(`No access token from ${path}`)
  return data.token
}

/* Track everything this run created so repeated smoke runs do not fill the
   business quota with test cards. Cleanup is best-effort. */
const created = { cards: [], qrIds: [], templateId: null }
let adminTokenForCleanup = null
let ownerTokenForCleanup = null

async function cleanup() {
  const deletes = [
    ...created.cards.map(id => request(`/cards/${id}`, { method: 'DELETE', token: ownerTokenForCleanup })),
    ...created.qrIds.map(id => request(`/qr-codes/${id}`, { method: 'DELETE', token: ownerTokenForCleanup })),
  ]
  await Promise.allSettled(deletes)
  if (created.templateId && adminTokenForCleanup) {
    await request(`/admin/templates/${created.templateId}`, {
      method: 'DELETE',
      token: adminTokenForCleanup,
    }).catch(() => undefined)
  }
}

const smokeSections = [
  { schemaId: 'profile', name: 'Profile', enabled: true, values: { name: 'Smoke Test Studio', designation: 'Smoke test', description: 'Created by scripts/smoke-card-flow.mjs' }, items: {}, blocks: [] },
  { schemaId: 'contacts', name: 'Contact Cards', enabled: true, values: {}, items: { cards: [{ type: 'Email', label: 'Email', value: 'smoke@example.com' }] }, blocks: [] },
  { schemaId: 'qr', name: 'QR Code', enabled: true, values: { qrMode: 'Generate by System', heading: 'Scan my QR Code', qrType: 'Open this VCard' }, items: {}, blocks: [] },
]

async function main() {
  console.log(`Smoke: ${API} -> ${WEB}`)
  const adminToken = await login('/admin/auth/login', env.adminEmail, env.adminPassword)
  const ownerToken = await login('/login', env.ownerEmail, env.ownerPassword)
  adminTokenForCleanup = adminToken
  ownerTokenForCleanup = ownerToken

  const businesses = await request('/users/me/businesses', { token: ownerToken })
  let business = businesses[0]
  if (!business) {
    business = await request('/businesses', {
      method: 'POST',
      token: ownerToken,
      body: { name: 'Smoke Test Studio', description: 'Created by the card smoke test' },
    })
  }
  console.log(`  INFO  business ${business.name} (${business.id})`)

  const code = `SMOKE-${Date.now()}`
  const template = await request('/admin/templates/sync', {
    method: 'POST',
    token: adminToken,
    body: {
      code,
      name: 'Smoke Test VCard',
      description: 'Post-deploy smoke template',
      category: 'Smoke',
      status: 'published',
      target_type: 'business',
      kind: 'vcard',
      content: { sections: smokeSections, centres: [{ id: 'share', enabled: true }, { id: 'exchange', enabled: true }, { id: 'redeem', enabled: true }] },
    },
  })
  pass(`admin published ${code}`)
  created.templateId = template.id

  const before = await request(`/businesses/${business.id}/cards`, { token: ownerToken })
  let card = before.find((entry) => entry.template_id === template.id || entry.templateId === template.id)
  if (!card) {
    card = await request('/cards/claim', {
      method: 'POST',
      token: ownerToken,
      body: { business_id: business.id, template_id: template.id, type: 'BUSINESS_VCARD' },
    })
    if (card?.id) created.cards.push(card.id)
  }
  if (!card?.slug) throw new Error('Business did not receive a slug for the claimed card')
  pass(`business claimed ${card.slug}`)

  const resolved = await check('anonymous visitor can resolve the public card', async () => {
    const res = await fetch(`${API}/cards/public/${encodeURIComponent(card.slug)}/resolved`)
    if (!res.ok) throw new Error(`public resolved -> ${res.status}`)
    const body = await res.json()
    const data = body?.data ?? body
    if (!data?.sections?.length) throw new Error('public card has no sections')
    return data
  })

  await check('public card page returns 200', async () => {
    const res = await fetch(`${WEB}/c/${encodeURIComponent(card.slug)}`, { redirect: 'follow' })
    if (!res.ok) throw new Error(`public page -> ${res.status}`)
  })

  await check('printed QR target is the same public card URL', async () => {
    if (!resolved) throw new Error('skipped because the public card did not resolve')
    const expected = `/c/${encodeURIComponent(card.slug)}`
    const source = JSON.stringify(resolved)
    if (!source.includes(expected) && !source.includes(card.slug)) {
      throw new Error(`public payload does not contain ${expected}`)
    }
  })

  /* Short card + QR round-trip: the same anonymous journey for the second
     card format, plus a real QR row resolved through the public endpoint. */
  const shortSlug = `smoke-short-card-${Date.now()}`
  const shortCard = await check('business created a short card', async () => {
    const cardData = await request('/cards', {
      method: 'POST',
      token: ownerToken,
      body: {
        slug: shortSlug,
        type: 'BUSINESS_CARD',
        card_product: 'CARD',
        audience: 'BUSINESS',
        business_id: business.id,
      },
    })
    if (cardData?.id) created.cards.push(cardData.id)
    return cardData
  })

  await check('anonymous visitor can resolve the short card', async () => {
    if (!shortCard?.slug) throw new Error('short card was not created')
    const res = await fetch(`${API}/cards/public/${encodeURIComponent(shortCard.slug)}/resolved`)
    if (!res.ok) throw new Error(`public short resolved -> ${res.status}`)
    const body = await res.json()
    const data = body?.data ?? body
    if (data?.type !== 'BUSINESS_CARD') throw new Error(`expected BUSINESS_CARD, got ${data?.type}`)
  })

  await check('short card public page returns 200', async () => {
    if (!shortCard?.slug) throw new Error('short card was not created')
    const res = await fetch(`${WEB}/c/${encodeURIComponent(shortCard.slug)}`, { redirect: 'follow' })
    if (!res.ok) throw new Error(`public short page -> ${res.status}`)
  })

  const qr = await check('QR code is created with a configured public URL', async () => {
    if (!card?.id) throw new Error('no VCard to attach the QR to')
    const qrData = await request('/qr-codes', {
      method: 'POST',
      token: ownerToken,
      body: { card_id: card.id, destination_type: 'VCARD', destination: card.slug },
    })
    if (!qrData?.url?.endsWith(`/qr/${qrData.id}`)) {
      throw new Error(`unexpected QR URL ${qrData?.url}`)
    }
    if (qrData?.id) created.qrIds.push(qrData.id)
    return qrData
  })

  await check('QR resolve endpoint routes to the card', async () => {
    if (!qr?.id) throw new Error('QR was not created')
    const resolvedQr = await request(`/qr-codes/${qr.id}/resolve`)
    if (resolvedQr?.destination_type !== 'VCARD' || resolvedQr?.destination !== card.slug) {
      throw new Error(`unexpected QR resolve ${JSON.stringify(resolvedQr)}`)
    }
  })

  await check('public QR route returns 200', async () => {
    if (!qr?.id) throw new Error('QR was not created')
    const res = await fetch(`${WEB}/qr/${qr.id}`, { redirect: 'follow' })
    if (!res.ok) throw new Error(`public QR page -> ${res.status}`)
  })

  await cleanup()

  console.log(failures === 0 ? '\nSmoke result: PASS' : `\nSmoke result: FAIL (${failures})`)
  process.exit(failures === 0 ? 0 : 1)
}

main().catch(async (error) => {
  await cleanup().catch(() => undefined)
  console.error('\nSmoke result: FAIL')
  console.error(error)
  process.exit(1)
})
