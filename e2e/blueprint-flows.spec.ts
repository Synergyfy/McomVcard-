import { test, expect, type Page } from '@playwright/test'
import {
  API,
  adminLogin,
  createCard,
  credentials,
  deleteCards,
  login,
  ownerBusiness,
  signInPage,
} from './helpers'

interface AuditCollector {
  pageErrors: string[]
  consoleErrors: string[]
  badResponses: string[]
  serverErrors: string[]
}

function attachAuditListeners(page: Page): AuditCollector {
  const collector: AuditCollector = {
    pageErrors: [],
    consoleErrors: [],
    badResponses: [],
    serverErrors: [],
  }

  page.on('pageerror', (err) => {
    collector.pageErrors.push(`${page.url()}: ${err.message}`)
  })

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text()
      if (text.includes('status of 401 (Unauthorized)')) return
      collector.consoleErrors.push(`${page.url()}: ${text}`)
    }
  })

  page.on('response', (res) => {
    const status = res.status()
    const url = res.url()
    if (status >= 500 && url.includes('/api/')) {
      collector.serverErrors.push(`${status} ${url}`)
    } else if (
      status >= 400 &&
      url.includes('/api/') &&
      !url.endsWith('/api/refresh') &&
      !url.endsWith('/api/admin/auth/refresh')
    ) {
      collector.badResponses.push(`${status} ${url}`)
    }
  })

  return collector
}

async function assertMobileAndFontHealth(page: Page, label: string) {
  const originalViewport = page.viewportSize() || { width: 1280, height: 800 }

  await page.setViewportSize({ width: 375, height: 812 })
  await page.waitForTimeout(200)

  const mobileAudit = await page.evaluate(() => {
    const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth
    const smallFonts: Array<{ tag: string; fontSize: string; text: string; className: string }> = []

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT)
    let node: Node | null = walker.currentNode
    while (node) {
      const el = node as HTMLElement
      node = walker.nextNode()
      if (!el || typeof el.getBoundingClientRect !== 'function') continue
      if (el.closest('#print-root, .card-print-sheet, .vcard-print-sheet, svg, canvas, .sr-only, script, style, noscript')) {
        continue
      }
      const hasDirectText = Array.from(el.childNodes).some(
        (child) => child.nodeType === Node.TEXT_NODE && Boolean(child.textContent?.trim()),
      )
      if (!hasDirectText) continue

      const rect = el.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) continue

      const style = getComputedStyle(el)
      if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
        continue
      }
      const fs = parseFloat(style.fontSize)
      if (Number.isFinite(fs) && fs < 12) {
        smallFonts.push({
          tag: el.tagName.toLowerCase(),
          fontSize: style.fontSize,
          text: (el.textContent || '').trim().slice(0, 60),
          className: typeof el.className === 'string' ? el.className : '',
        })
      }
    }

    return { overflow, smallFonts }
  })

  await page.setViewportSize(originalViewport)

  expect(mobileAudit.overflow, `${label} horizontal overflow at 375x812`).toBeLessThanOrEqual(0)
  expect(
    mobileAudit.smallFonts,
    `${label} visible text < 12px:\n${JSON.stringify(mobileAudit.smallFonts.slice(0, 10), null, 2)}`,
  ).toEqual([])
}

function assertCleanAudit(collector: AuditCollector, label: string) {
  expect(collector.pageErrors, `${label} pageerror(s)`).toEqual([])
  expect(collector.consoleErrors, `${label} console.error(s)`).toEqual([])
  expect(collector.badResponses, `${label} unexpected >=400 API responses`).toEqual([])
  expect(collector.serverErrors, `${label} >=500 API responses`).toEqual([])
}

test.describe('Blueprint End-to-End Browser Flows', () => {
  let ownerToken = ''
  let consumerToken = ''
  let adminToken = ''
  let businessId = ''
  const createdCardIds: string[] = []
  let createdBizCard: { id: string; slug: string } | null = null
  let createdConsumerCard: { id: string; slug: string } | null = null
  const createdECardIds: string[] = []

  test.beforeAll(async ({ request }) => {
    const [adminAuth, ownerAuth, consumerAuth] = await Promise.all([
      adminLogin(request),
      login(request, credentials.ownerEmail, credentials.ownerPassword),
      login(request, credentials.consumerEmail, credentials.consumerPassword),
    ])

    adminToken = adminAuth.token
    ownerToken = ownerAuth.token
    consumerToken = consumerAuth.token
    const consumerId = String(consumerAuth.user.id)

    const biz = await ownerBusiness(request, ownerToken)
    businessId = biz.id

    // Create a public Business VCard for comparison
    createdBizCard = await createCard(request, ownerToken, businessId, 'vcard')
    createdCardIds.push(createdBizCard.id)

    // Issue a real eCard entitlement: consumer card creation via business
    // issuance is only accepted when backed by an assigned entitlement.
    const issueRes = await request.post(`${API}/ecards`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      data: {
        business_id: businessId,
        assigned_to_user_id: consumerId,
        title: 'E2E Consumer VCard issuance entitlement',
        value: 10,
        expires_at: new Date(Date.now() + 30 * 86400_000).toISOString(),
      },
    })
    if (!issueRes.ok()) {
      throw new Error(`eCard issuance failed: ${issueRes.status()} ${await issueRes.text()}`)
    }
    const issued = await issueRes.json()
    const issuedECardId = (issued?.data ?? issued).id as string
    createdECardIds.push(issuedECardId)

    // Create a passcode-protected Consumer VCard via verified business_issuance
    const consumerSlug = `pw-consumer-protected-${Date.now()}`
    const cRes = await request.post(`${API}/cards`, {
      headers: { Authorization: `Bearer ${consumerToken}` },
      data: {
        slug: consumerSlug,
        type: 'CONSUMER_VCARD',
        card_product: 'VCARD',
        audience: 'CONSUMER',
        acquisition_source: 'business_issuance',
        acquisition_reference_id: issuedECardId,
        business_id: businessId,
      },
    })
    if (!cRes.ok()) {
      throw new Error(`consumer VCard creation failed: ${cRes.status()} ${await cRes.text()}`)
    }
    const cBody = await cRes.json()
    const cCard = cBody?.data ?? cBody
    createdConsumerCard = { id: cCard.id, slug: cCard.slug }
    createdCardIds.push(cCard.id)

    await request.patch(`${API}/cards/${cCard.id}/sections`, {
      headers: { Authorization: `Bearer ${consumerToken}` },
      data: [
        {
          schema_id: 'services',
          name: 'Member Perks',
          enabled: true,
          sort_order: 0,
          content: { values: { perk: 'SECRET-E2E-PASSCODE' } },
        },
      ],
    })

    await request.post(`${API}/cards/${cCard.id}/access`, {
      headers: { Authorization: `Bearer ${consumerToken}` },
      data: {
        is_enabled: true,
        password: '123456',
        hint: 'Test PIN 123456',
        protected_section_ids: ['services'],
        access_expiry: 'never',
      },
    })
  })

  test.afterAll(async ({ request }) => {
    for (const id of createdECardIds) {
      await request.post(`${API}/ecards/${id}/cancel`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      }).catch(() => undefined)
      await request.delete(`${API}/admin/vouchers/${id}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      }).catch(() => undefined)
    }
    for (const id of createdCardIds) {
      await deleteCards(request, ownerToken, [id])
      await deleteCards(request, consumerToken, [id])
      await request.delete(`${API}/admin/cards/${id}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      }).catch(() => undefined)
    }
  })

  test('Admin: login, configurable consumer tiers, Coming Soon toggle, Subcard Queue & fixed sidebar routes', async ({ page }) => {
    const collector = attachAuditListeners(page)

    await page.goto('/admin/login')
    await page.locator('#admin-email').fill(credentials.adminEmail)
    await page.locator('#admin-password').fill(credentials.adminPassword)
    await page.getByRole('button', { name: 'Sign in to dashboard' }).click()
    await page.waitForURL((url) => url.pathname === '/admin')
    await page.waitForLoadState('networkidle')

    // 1. Configurable consumer tiers & progression rules
    await page.goto('/admin/membership/consumer-memberships')
    await page.getByRole('heading', { name: /Consumer VCard Levels/i }).waitFor()

    const tempTierName = `E2E Tier ${Date.now()}`
    await page.getByRole('button', { name: '+ New Level' }).click()
    await page.getByPlaceholder('Level Name (e.g. Gold)').fill(tempTierName)
    await page.getByRole('button', { name: 'Save Level' }).click()
    await page.getByText(tempTierName).first().waitFor()

    // Clean up temporary tier immediately via UI
    const tierRow = page.locator('tr', { hasText: tempTierName }).first()
    await tierRow.getByRole('button', { name: 'Delete' }).click()
    await expect(page.locator('tr', { hasText: tempTierName })).toHaveCount(0)

    // Switch through Progression Rules & Consumers tabs
    await page.getByRole('button', { name: /Progression Rules/i }).click()
    await page.getByRole('button', { name: /Consumers & Manual Promote/i }).click()
    await assertMobileAndFontHealth(page, 'Admin Consumer Memberships')

    // 2. Coming Soon toggle & save (and restore)
    await page.goto('/admin/integrations/coming-soon')
    await page.getByRole('heading', { name: /Coming Soon Toggle/i }).waitFor()
    const rewardsCard = page
      .locator('div.grid > div')
      .filter({ has: page.locator('span', { hasText: /^mcom_rewards$/ }) })
      .first()
    const visibilityCheckbox = rewardsCard.locator('input[type="checkbox"]').first()
    const initialChecked = await visibilityCheckbox.isChecked()
    await visibilityCheckbox.click()
    await rewardsCard.getByRole('button', { name: 'Save Module' }).click()
    await page.waitForTimeout(400)
    // Restore original visibility
    await visibilityCheckbox.click()
    await rewardsCard.getByRole('button', { name: 'Save Module' }).click()
    await page.waitForTimeout(400)
    expect(await visibilityCheckbox.isChecked()).toBe(initialChecked)
    await assertMobileAndFontHealth(page, 'Admin Coming Soon')

    // 3. Subcard Unlock Queue
    await page.goto('/admin/subcards')
    await page.getByRole('heading', { name: /Family & Friend Subcard Queue/i }).waitFor()
    await page.getByRole('button', { name: /All Subcards/i }).click()
    await assertMobileAndFontHealth(page, 'Admin Subcards')

    // 4. Previously fixed Admin sidebar routes load cleanly
    const fixedAdminRoutes = [
      '/admin/ecards',
      '/admin/qr/codes',
      '/admin/activity-logs',
      '/admin/integrations/connected',
      '/admin/integration-activity',
      '/admin/settings/vcards',
      '/admin/notices',
    ]
    for (const route of fixedAdminRoutes) {
      await page.goto(route)
      await page.waitForLoadState('networkidle')
      await expect(page.locator('body')).not.toContainText(/Page not found|404/i)
    }

    assertCleanAudit(collector, 'Admin journey')
  })

  test('Business: dashboard, VCards, eCards, Dynamic QR, Catalog, Reports & Coming Soon Integrations', async ({ page }) => {
    const collector = attachAuditListeners(page)
    await signInPage(page, credentials.ownerEmail, credentials.ownerPassword)

    const businessRoutes = [
      '/b/dashboard',
      '/b/vcards',
      '/b/ecards',
      '/b/qr',
      '/b/catalog',
      '/b/reports',
      '/b/integrations',
    ]

    for (const route of businessRoutes) {
      await page.goto(route)
      await page.waitForLoadState('networkidle')
      await expect(page.locator('body')).not.toContainText(/Page not found|404/i)
      if (route === '/b/integrations') {
        await page.getByRole('heading', { name: /MCOM Ecosystem & Upcoming Modules/i }).waitFor()
      }
      await assertMobileAndFontHealth(page, `Business ${route}`)
    }

    assertCleanAudit(collector, 'Business journey')
  })

  test('Consumer: dashboard, VCard social sharing & modal, Central Wallet, Family, eCards, Progress & Actions', async ({ page }) => {
    const collector = attachAuditListeners(page)
    await signInPage(page, credentials.consumerEmail, credentials.consumerPassword)

    await page.goto('/c/dashboard')
    await page.waitForLoadState('networkidle')
    await assertMobileAndFontHealth(page, 'Consumer /c/dashboard')

    await page.goto('/c/vcard')
    await page.waitForLoadState('networkidle')
    await page.getByRole('heading', { name: 'My VCard' }).waitFor()
    await page.getByRole('heading', { name: /Social Sharing & Public Link/i }).waitFor()
    await page.getByRole('heading', { name: /Share \/ Exchange \/ Redeem/i }).waitFor()
    await assertMobileAndFontHealth(page, 'Consumer /c/vcard')

    // Open Share/Exchange/Redeem modal and close cleanly
    await page.getByRole('button', { name: /^Share$/i }).first().click()
    await page.waitForTimeout(200)
    await page.keyboard.press('Escape')

    for (const route of ['/c/wallet', '/c/family', '/c/ecards', '/c/progress', '/c/actions']) {
      await page.goto(route)
      await page.waitForLoadState('networkidle')
      await expect(page.locator('body')).not.toContainText(/Page not found|404/i)
      await assertMobileAndFontHealth(page, `Consumer ${route}`)
    }

    assertCleanAudit(collector, 'Consumer journey')
  })

  test('Public VCard: distinct Business vs Consumer layouts & server passcode unlock', async ({ page }) => {
    const collector = attachAuditListeners(page)

    expect(createdBizCard).toBeTruthy()
    await page.goto(`/c/${createdBizCard!.slug}`)
    await page.locator('main').first().waitFor()
    await page.waitForLoadState('networkidle')
    await expect(page.getByText(/Business VCard/i).first()).toBeVisible()
    await assertMobileAndFontHealth(page, 'Public Business VCard')

    if (createdConsumerCard) {
      await page.goto(`/c/${createdConsumerCard.slug}`)
      await page.locator('main').first().waitFor()
      await page.waitForLoadState('networkidle')
      await page.getByText(/This card requires a passcode/i).waitFor()

      await page.getByPlaceholder('6-digit passcode').fill('123456')
      await page.getByRole('button', { name: 'Open Card' }).click()
      await page.getByText('SECRET-E2E-PASSCODE').waitFor()
      await assertMobileAndFontHealth(page, 'Public Consumer VCard (unlocked)')
    }

    assertCleanAudit(collector, 'Public VCard journey')
  })
})
