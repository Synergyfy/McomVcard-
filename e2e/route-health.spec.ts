import { test, expect, type Page } from '@playwright/test'
import { credentials, signInPage } from './helpers'

interface RouteIssue {
  route: string
  overflow: number
  smallText: string[]
  consoleErrors: string[]
  badResponses: string[]
  pageErrors: string[]
}

const ADMIN_ROUTES = [
  '/admin',
  '/admin/access-passes',
  '/admin/activity-logs',
  '/admin/businesses',
  '/admin/consumers',
  '/admin/ecards',
  '/admin/engagement',
  '/admin/shareable-content',
  '/admin/membership/consumer-memberships',
  '/admin/membership/memberships',
  '/admin/membership/pricing',
  '/admin/membership/subcards',
  '/admin/notices',
  '/admin/plans',
  '/admin/qr/activity',
  '/admin/qr/analytics',
  '/admin/qr/assets',
  '/admin/qr/campaigns',
  '/admin/qr/codes',
  '/admin/qr/dashboard',
  '/admin/qr/routing',
  '/admin/qr/settings',
  '/admin/qr/templates',
  '/admin/roles',
  '/admin/settings',
  '/admin/settings/allocation',
  '/admin/settings/cards',
  '/admin/settings/integrations',
  '/admin/settings/membership',
  '/admin/settings/notifications',
  '/admin/settings/qr',
  '/admin/settings/seasons',
  '/admin/settings/sectors',
  '/admin/settings/vcards',
  '/admin/system-events',
  '/admin/vcard-management/business-vcard-templates',
  '/admin/vcard-management/consumer-vcard-templates',
  '/admin/vcard-management/template-builder',
  '/admin/card-management/business-card-templates',
  '/admin/card-management/consumer-card-templates',
  '/admin/card-management/card-template-builder',
  '/admin/integrations',
  '/admin/integrations/coming-soon',
  '/admin/integrations/connected',
  '/admin/integration-activity',
  '/admin/landing/embeds',
  '/admin/landing/sliders',
]

const BUSINESS_ROUTES = [
  '/b/dashboard',
  '/b/vcards',
  '/b/cards',
  '/b/ecards',
  '/b/qr',
  '/b/catalog',
  '/b/distribution',
  '/b/reports',
  '/b/integrations',
  '/b/wallet',
  '/b/appointments',
  '/b/notifications',
  '/b/settings',
]

const CONSUMER_ROUTES = [
  '/c/dashboard',
  '/c/vcard',
  '/c/family',
  '/c/wallet',
  '/c/ecards',
  '/c/progress',
  '/c/actions',
  '/c/bookings',
  '/c/notifications',
  '/c/settings',
  '/c/membership',
]

/**
 * Route health audit: every sidebar/deep-link page must render without
 * horizontal overflow, visible sub-12px text (print/preview excluded),
 * console/page errors or unexpected 4xx/5xx API responses.
 */
async function auditRoutes(page: Page, routes: string[], label: string) {
  const issues: RouteIssue[] = []

  for (const route of routes) {
    const consoleErrors: string[] = []
    const badResponses: string[] = []
    const pageErrors: string[] = []

    const onConsole = (msg: { type: () => string; text: () => string }) => {
      if (msg.type() !== 'error') return
      // The audit crawls every route quickly; the API's own global throttler
      // can legitimately answer 429. That is exercised separately by the auth
      // throttle tests, not a page defect.
      if (msg.text().includes('429')) return
      consoleErrors.push(msg.text())
    }
    const onPageError = (err: Error) => {
      if (err.message.includes('429')) return
      pageErrors.push(err.message)
    }
    const onResponse = (res: { status: () => number; url: () => string }) => {
      const status = res.status()
      const url = res.url()
      if (status < 400 || !url.includes('/api/')) return
      if (status === 429) return
      if (url.endsWith('/api/refresh') || url.endsWith('/api/admin/auth/refresh')) return
      badResponses.push(`${status} ${url}`)
    }

    page.on('console', onConsole)
    page.on('pageerror', onPageError)
    page.on('response', onResponse)

    await page.goto(route, { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(600)

    const audit = await page.evaluate(() => {
      const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth
      const smallText: string[] = []
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT)
      let node: Node | null = walker.currentNode
      while (node) {
        const el = node as HTMLElement
        node = walker.nextNode()
        if (!el || typeof el.getBoundingClientRect !== 'function') continue
        if (
          el.closest(
            '#print-root, .card-print-sheet, .vcard-print-sheet, [data-card-preview], svg, canvas, .sr-only, script, style, noscript',
          )
        ) {
          continue
        }
        const hasDirectText = Array.from(el.childNodes).some(
          (child) => child.nodeType === Node.TEXT_NODE && Boolean(child.textContent?.trim()),
        )
        if (!hasDirectText) continue
        const rect = el.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) continue
        const style = getComputedStyle(el)
        if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) continue
        const fontSize = parseFloat(style.fontSize)
        if (Number.isFinite(fontSize) && fontSize < 12) {
          smallText.push(`${fontSize}px ${el.tagName} ${(el.textContent || '').trim().slice(0, 50)}`)
        }
      }
      return { overflow, smallText: smallText.slice(0, 12) }
    })

    page.off('console', onConsole)
    page.off('pageerror', onPageError)
    page.off('response', onResponse)

    if (audit.overflow > 0 || audit.smallText.length || consoleErrors.length || badResponses.length || pageErrors.length) {
      issues.push({ route, ...audit, consoleErrors, badResponses, pageErrors })
    }
  }

  expect(issues, `${label} route health issues:\n${JSON.stringify(issues, null, 2)}`).toEqual([])
}

test('admin route health (desktop + 375×812)', async ({ page }) => {
  test.setTimeout(240_000)
  await page.goto('/admin/login')
  await page.locator('#admin-email').fill(credentials.adminEmail)
  await page.locator('#admin-password').fill(credentials.adminPassword)
  await page.getByRole('button', { name: 'Sign in to dashboard' }).click()
  await page.waitForURL((url) => url.pathname === '/admin')
  await auditRoutes(page, ADMIN_ROUTES, 'Admin desktop')
  await page.setViewportSize({ width: 375, height: 812 })
  await auditRoutes(page, ADMIN_ROUTES, 'Admin 375×812')
})

test('business route health (desktop + 375×812)', async ({ page }) => {
  test.setTimeout(120_000)
  await signInPage(page, credentials.ownerEmail, credentials.ownerPassword)
  await auditRoutes(page, BUSINESS_ROUTES, 'Business desktop')
  await page.setViewportSize({ width: 375, height: 812 })
  await auditRoutes(page, BUSINESS_ROUTES, 'Business 375×812')
})

test('consumer route health (desktop + 375×812)', async ({ page }) => {
  test.setTimeout(120_000)
  await signInPage(page, credentials.consumerEmail, credentials.consumerPassword)
  await auditRoutes(page, CONSUMER_ROUTES, 'Consumer desktop')
  await page.setViewportSize({ width: 375, height: 812 })
  await auditRoutes(page, CONSUMER_ROUTES, 'Consumer 375×812')
})
