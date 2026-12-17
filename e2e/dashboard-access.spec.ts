import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import * as fs from 'fs'
import * as path from 'path'
import AxeBuilder from '@axe-core/playwright'
import { API, credentials, signInPage } from './helpers'

const ACCOUNT_MANAGER_URL = (
  process.env.E2E_ACCOUNT_MANAGER_URL || 'http://localhost:3000'
).replace(/\/+$/, '') + '/dashboard/account-manager'

let cachedAdminToken: string | null = null
let cachedCatalogVersion: string | null = null

async function adminToken(request: APIRequestContext): Promise<string> {
  if (cachedAdminToken) return cachedAdminToken
  const res = await request.post(`${API}/admin/auth/login`, {
    data: { email: credentials.adminEmail, password: credentials.adminPassword },
  })
  expect(res.ok(), await res.text()).toBeTruthy()
  const body = await res.json()
  cachedAdminToken = body.data.token
  return cachedAdminToken!
}

async function adminSnapshot(request: APIRequestContext) {
  const token = await adminToken(request)
  const res = await request.get(`${API}/admin/dashboard-access`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  expect(res.ok(), await res.text()).toBeTruthy()
  const body = await res.json()
  cachedCatalogVersion = body.data.catalogVersion
  return body.data as {
    version: number
    catalogVersion: string
    states: { business: any; customer: any }
  }
}

async function setAccess(
  request: APIRequestContext,
  changes: Array<{ surface: 'business' | 'customer'; entityType: 'section' | 'page'; entityKey: string; enabled: boolean }>,
) {
  const token = await adminToken(request)
  const snapshot = await adminSnapshot(request)
  const res = await request.put(`${API}/admin/dashboard-access`, {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      expectedVersion: snapshot.version,
      catalogVersion: snapshot.catalogVersion,
      changes,
    },
  })
  expect(res.ok(), await res.text()).toBeTruthy()
  return res.json()
}

async function resetTestKeys(request: APIRequestContext) {
  try {
    await setAccess(request, [
      { surface: 'business', entityType: 'page', entityKey: 'business.appointments', enabled: true },
      { surface: 'business', entityType: 'page', entityKey: 'business.notifications', enabled: true },
      { surface: 'business', entityType: 'page', entityKey: 'business.wallet', enabled: true },
      { surface: 'customer', entityType: 'page', entityKey: 'customer.referrals', enabled: true },
      { surface: 'customer', entityType: 'section', entityKey: 'customer.family', enabled: true },
    ])
  } catch {
    // best-effort cleanup
  }
}

async function loginAdminUi(page: Page) {
  await page.goto('/admin/login')
  await page.locator('#admin-email').fill(credentials.adminEmail)
  await page.locator('#admin-password').fill(credentials.adminPassword)
  await page.getByRole('button', { name: 'Sign in to dashboard' }).click()
  await page.waitForURL((url) => url.pathname === '/admin')
}

test.describe('Admin dashboard navigation access control', () => {
  test.afterEach(async ({ request }) => {
    await resetTestKeys(request)
  })

  test('editor live preview, review cancel/confirm, audit and audience independence', async ({ page, request }) => {
    await setAccess(request, [
      { surface: 'business', entityType: 'page', entityKey: 'business.notifications', enabled: true },
      { surface: 'customer', entityType: 'section', entityKey: 'customer.family', enabled: true },
    ])
    const before = await adminSnapshot(request)

    await loginAdminUi(page)
    const settingsLink = page.getByRole('link', { name: 'Dashboard Access' })
    await expect(settingsLink).toBeVisible()
    await settingsLink.click()
    await page.waitForURL((url) => url.pathname === '/admin/dashboard-access')
    await expect(page.getByTestId('dashboard-access-admin-page')).toBeVisible()

    // Core pages and sections containing core pages cannot be toggled in the UI.
    await expect(page.getByTestId('section-toggle-business.overview')).toBeDisabled()
    await expect(page.getByTestId('page-toggle-business.dashboard')).toBeDisabled()
    await expect(page.getByTestId('page-toggle-business.profile')).toBeDisabled()
    await expect(page.getByTestId('page-toggle-business.wallet')).toBeEnabled()

    // Toggle a business page off and verify live preview updates before saving.
    await page.getByTestId('page-toggle-business.notifications').click()
    await expect(page.getByTestId('page-toggle-business.notifications')).toHaveAttribute('aria-checked', 'false')
    await expect(page.getByTestId('pending-badge-business')).toHaveText('1')
    await expect(page.getByTestId('dirty-marker').first()).toBeVisible()

    const frame = page.frameLocator('[data-testid="dashboard-access-preview-iframe"]')
    await expect(frame.getByTestId('dashboard-access-preview')).toHaveAttribute('data-preview-surface', 'business')
    const previewNotifications = frame.locator('[data-testid="dashboard-nav-sidebar"] [data-page-key="business.notifications"]')
    await expect(previewNotifications).toBeVisible()
    await expect(previewNotifications).toHaveAttribute('data-allowed', 'false')
    // Disabled entry stays clickable and leads to the exact restricted screen.
    await previewNotifications.click()
    await expect(frame.getByRole('heading', { name: "You can't access this page for now" })).toBeVisible()
    await expect(frame.getByTestId('dashboard-access-denied')).toContainText(
      'Notices & Updates is currently unavailable for your account. Please contact your account manager for assistance.',
    )
    await expect(frame.getByTestId('contact-account-manager')).toHaveAttribute('href', ACCOUNT_MANAGER_URL)
    await expect(frame.getByTestId('dashboard-access-denied').getByText('Retry', { exact: true })).toHaveCount(0)
    await expect(frame.getByTestId('dashboard-access-denied').getByText(/Contact Support/i)).toHaveCount(0)

    // Back to Dashboard then simulate a direct URL.
    await frame.getByRole('button', { name: 'Back to Dashboard' }).click()
    await expect(frame.getByTestId('preview-page-placeholder')).toHaveAttribute('data-page-key', 'business.dashboard')
    await frame.getByTestId('preview-direct-url-input').fill('/b/notifications')
    await frame.getByTestId('preview-direct-url-go').click()
    await expect(frame.getByRole('heading', { name: "You can't access this page for now" })).toBeVisible()

    // Preview token fragment is cleared from history, and preview headers restrict framing/indexing.
    const previewFrame = page.frames().find((candidate) => candidate.url().includes('/preview/dashboard-access'))
    expect(previewFrame?.url() || '').not.toContain('token=')
    const previewResponse = await page.request.get('/preview/dashboard-access')
    expect(previewResponse.headers()['x-robots-tag'] || '').toContain('noindex')
    expect(previewResponse.headers()['content-security-policy'] || '').toContain('frame-ancestors')

    // Explicit mobile preview mode uses the shared bottom nav + More sheet + mobile drawer.
    await page.getByTestId('preview-viewport-mobile').click()
    await expect(frame.getByTestId('preview-mobile-shell')).toBeVisible()
    await frame.getByTestId('dashboard-bottom-more').click()
    const previewMore = frame.getByTestId('preview-more-sheet')
    await expect(previewMore).toBeVisible()
    await expect(previewMore.locator('[data-page-key="business.notifications"]')).toHaveAttribute('data-allowed', 'false')
    await previewMore.locator('[data-page-key="business.notifications"]').click()
    await expect(frame.getByRole('heading', { name: "You can't access this page for now" })).toBeVisible()
    await frame.getByTestId('preview-mobile-menu-button').click()
    const previewDrawer = frame.getByTestId('preview-mobile-drawer')
    await expect(previewDrawer).toBeVisible()
    await expect(previewDrawer.locator('[data-page-key="business.notifications"]')).toHaveAttribute('data-allowed', 'false')
    await previewDrawer.getByRole('button', { name: 'Close', exact: true }).click()
    await page.getByTestId('preview-viewport-desktop').click()
    await expect(frame.getByTestId('preview-desktop-shell')).toBeVisible()

    // Other audience remains unaffected in the preview.
    await page.getByTestId('surface-tab-customer').click()
    await expect(frame.getByTestId('dashboard-access-preview')).toHaveAttribute('data-preview-surface', 'customer')
    const customerFamily = frame.locator('[data-testid="dashboard-nav-sidebar"] [data-page-key="customer.family"]')
    await expect(customerFamily).toBeVisible()
    await expect(customerFamily).toHaveAttribute('data-allowed', 'true')
    await expect(page.getByTestId('pending-badge-customer')).toHaveCount(0)
    await page.getByTestId('surface-tab-business').click()

    // Review modal, impact copy, Cancel leaves users unaffected and draft intact.
    await page.getByTestId('review-save-button').click()
    const modal = page.getByTestId('review-modal')
    await expect(modal).toBeVisible()
    await expect(modal).toContainText('Pages stay visible in navigation')
    await expect(modal).toContainText("You can't access this page for now")
    await expect(modal).toContainText('Contact Account Manager')
    await expect(modal).toContainText('Notices & Updates')
    await expect(modal).toContainText('Blocked when opened')
    const hiddenCount = Number(await page.getByTestId('review-newly-hidden-count').textContent())
    expect(hiddenCount).toBeGreaterThanOrEqual(1)
    await page.getByTestId('cancel-save-button').click()
    await expect(modal).toHaveCount(0)
    await expect(page.getByTestId('page-toggle-business.notifications')).toHaveAttribute('aria-checked', 'false')
    await expect(page.getByTestId('pending-badge-business')).toHaveText('1')
    const afterCancel = await adminSnapshot(request)
    expect(afterCancel.version).toBe(before.version)
    expect(afterCancel.states.business.pages['business.notifications']).not.toBe(false)

    // Confirm save persists, clears draft, updates version and audit.
    await page.getByTestId('review-save-button').click()
    await expect(modal).toBeVisible()
    await page.getByTestId('confirm-save-button').click()
    await expect(modal).toHaveCount(0)
    await expect(page.getByTestId('dashboard-access-success')).toContainText('Saved version')
    await expect(page.getByTestId('pending-badge-business')).toHaveCount(0)
    const afterSave = await adminSnapshot(request)
    expect(afterSave.version).toBe(before.version + 1)
    expect(afterSave.states.business.pages['business.notifications']).toBe(false)
    await expect(page.getByTestId('audit-item-' + afterSave.version)).toContainText('Notices & Updates')
    await expect(page.getByTestId('audit-item-' + afterSave.version)).toContainText('Blocked when opened')
    await expect(page.getByTestId('audit-item-' + afterSave.version)).toContainText('Newly inaccessible')
    await expect(page.getByTestId('audit-item-' + afterSave.version)).toContainText('admin@centralhubsolution.com')
  })

  test('concurrent admin save conflict keeps dirty draft and reload latest re-baselines', async ({ page, request }) => {
    await setAccess(request, [
      { surface: 'business', entityType: 'page', entityKey: 'business.wallet', enabled: true },
      { surface: 'customer', entityType: 'page', entityKey: 'customer.referrals', enabled: true },
    ])
    await loginAdminUi(page)
    await page.goto('/admin/dashboard-access')
    await expect(page.getByTestId('dashboard-access-admin-page')).toBeVisible()

    await page.getByTestId('page-toggle-business.wallet').click()
    await expect(page.getByTestId('pending-badge-business')).toHaveText('1')

    // Another admin saves first, advancing the version while this draft is dirty.
    await setAccess(request, [
      { surface: 'customer', entityType: 'page', entityKey: 'customer.referrals', enabled: false },
    ])

    await page.getByTestId('review-save-button').click()
    await expect(page.getByTestId('review-modal')).toBeVisible()
    await page.getByTestId('confirm-save-button').click()
    await expect(page.getByTestId('version-conflict-banner')).toBeVisible()
    await expect(page.getByTestId('version-conflict-banner')).toContainText(/preserved|another administrator/i)
    // Draft is still intact (never silently overwritten).
    await expect(page.getByTestId('page-toggle-business.wallet')).toHaveAttribute('aria-checked', 'false')
    await expect(page.getByTestId('pending-badge-business')).toHaveText('1')

    await page.getByTestId('reload-latest-button').click()
    await expect(page.getByTestId('version-conflict-banner')).toHaveCount(0)
    const latest = await adminSnapshot(request)
    expect(latest.states.customer.pages['customer.referrals']).toBe(false)
    // Draft reset to baseline after explicit reload.
    await expect(page.getByTestId('page-toggle-business.wallet')).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByTestId('pending-badge-business')).toHaveCount(0)
  })

  test('core items rejected through crafted API and concurrent save returns 409', async ({ request }) => {
    const token = await adminToken(request)
    const snapshot = await adminSnapshot(request)
    const core = await request.put(`${API}/admin/dashboard-access`, {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        expectedVersion: snapshot.version,
        catalogVersion: snapshot.catalogVersion,
        changes: [{ surface: 'business', entityType: 'page', entityKey: 'business.dashboard', enabled: false }],
      },
    })
    expect(core.status()).toBe(400)
    expect((await core.json()).error).toBe('CORE_LOCKED')
    const coreSection = await request.put(`${API}/admin/dashboard-access`, {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        expectedVersion: snapshot.version,
        catalogVersion: snapshot.catalogVersion,
        changes: [{ surface: 'business', entityType: 'section', entityKey: 'business.overview', enabled: false }],
      },
    })
    expect(coreSection.status()).toBe(400)
    expect((await coreSection.json()).error).toBe('SECTION_NOT_GATEABLE')

    const conflict = await request.put(`${API}/admin/dashboard-access`, {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        expectedVersion: snapshot.version - 1,
        catalogVersion: snapshot.catalogVersion,
        changes: [{ surface: 'business', entityType: 'page', entityKey: 'business.wallet', enabled: false }],
      },
    })
    expect(conflict.status()).toBe(409)
    expect((await conflict.json()).error).toBe('VERSION_CONFLICT')
  })
})

test.describe('End-user navigation access runtime', () => {
  test.afterEach(async ({ request }) => {
    await resetTestKeys(request)
  })

  test('disabled entries stay visible across sidebar, bottom nav, More sheet and mobile drawer; denied screen never mounts page API', async ({ page, request }) => {
    await setAccess(request, [
      { surface: 'business', entityType: 'page', entityKey: 'business.appointments', enabled: false },
    ])
    await signInPage(page, credentials.ownerEmail, credentials.ownerPassword)

    await page.goto('/b/dashboard')
    await expect(page.getByTestId('dashboard-nav-sidebar')).toBeVisible()
    const sidebarAppointments = page.locator('[data-testid="dashboard-nav-sidebar"] [data-page-key="business.appointments"]')
    await expect(sidebarAppointments).toBeVisible()
    await expect(sidebarAppointments).toContainText('Appointments')
    await expect(sidebarAppointments).toHaveAttribute('data-allowed', 'false')

    const pageApiRequests: string[] = []
    page.on('request', (req) => {
      const url = req.url()
      if (url.includes('/api/') && (/\/appointments(\?|$|\/)/.test(url) || /\/businesses\/[^/]+\/appointments/.test(url))) {
        pageApiRequests.push(url)
      }
    })

    await sidebarAppointments.click()
    await expect(page).toHaveURL(/\/b\/appointments$/)
    await expect(page.getByTestId('dashboard-access-denied')).toBeVisible()
    await expect(page.getByRole('heading', { name: "You can't access this page for now" })).toBeVisible()
    await expect(page.getByTestId('dashboard-access-denied')).toContainText(
      'Appointments is currently unavailable for your account. Please contact your account manager for assistance.',
    )
    await expect(page.getByTestId('contact-account-manager')).toHaveAttribute('href', ACCOUNT_MANAGER_URL)
    await expect(page.getByTestId('dashboard-access-denied').getByText('Retry', { exact: true })).toHaveCount(0)
    await expect(page.getByTestId('dashboard-access-denied').getByText(/Contact Support/i)).toHaveCount(0)
    expect(pageApiRequests).toEqual([])

    // Direct URL keeps URL and shows the same restricted screen.
    await page.goto('/b/appointments')
    await expect(page.getByTestId('dashboard-access-denied')).toBeVisible()
    await page.getByRole('link', { name: 'Back to Dashboard' }).click()
    await expect(page).toHaveURL(/\/b\/dashboard$/)

    // Mobile: bottom nav, More sheet and mobile drawer keep the disabled entry visible.
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/b/dashboard')
    const bottomAppointments = page.locator('[data-testid="dashboard-bottom-nav"] [data-page-key="business.appointments"]')
    await expect(bottomAppointments).toBeVisible()
    await expect(bottomAppointments).toHaveAttribute('data-allowed', 'false')

    await page.getByTestId('dashboard-bottom-more').click()
    const moreSheet = page.getByTestId('business-more-sheet')
    await expect(moreSheet).toBeVisible()
    await expect(moreSheet.locator('[data-page-key="business.appointments"]')).toBeVisible()
    await expect(moreSheet.locator('[data-page-key="business.appointments"]')).toHaveAttribute('data-allowed', 'false')
    await moreSheet.getByRole('button', { name: 'Close', exact: true }).click()

    await page.getByRole('button', { name: 'Open navigation menu' }).first().click()
    const drawer = page.getByTestId('dashboard-mobile-drawer')
    await expect(drawer).toBeVisible()
    const drawerAppointments = drawer.locator('[data-page-key="business.appointments"]')
    await expect(drawerAppointments).toBeVisible()
    await expect(drawerAppointments).toHaveAttribute('data-allowed', 'false')
    await drawerAppointments.click()
    await expect(page).toHaveURL(/\/b\/appointments$/)
    await expect(page.getByTestId('dashboard-access-denied')).toBeVisible()
  })

  test('other audience unaffected and role-mismatched dashboard route shows generic unavailable', async ({ browser, request }) => {
    await setAccess(request, [
      { surface: 'business', entityType: 'page', entityKey: 'business.notifications', enabled: false },
    ])
    const customerContext = await browser.newContext()
    const customerPage = await customerContext.newPage()
    await signInPage(customerPage, credentials.consumerEmail, credentials.consumerPassword)
    await customerPage.goto('/c/dashboard')
    await expect(customerPage.locator('[data-testid="dashboard-nav-sidebar"]')).toBeVisible()
    await customerPage.waitForTimeout(400)
    await customerPage.goto('/c/family')
    await customerPage.waitForTimeout(400)
    await expect(customerPage).toHaveURL(/\/c\/family$/)
    await expect(customerPage.getByTestId('dashboard-access-denied')).toHaveCount(0)
    await expect(customerPage.getByTestId('dashboard-generic-unavailable')).toHaveCount(0)

    // Customer manually visiting a business-only page sees the generic unavailable state,
    // not the admin-disabled restricted copy.
    await customerPage.goto('/b/vcards')
    await customerPage.waitForTimeout(400)
    const generic = customerPage.getByTestId('dashboard-generic-unavailable')
    await expect(generic).toBeVisible()
    await expect(generic).toContainText("This page isn't available for your account")
    await expect(generic).not.toContainText("You can't access this page for now")
    await expect(generic).not.toContainText('Contact Account Manager')

    // Business user manually visiting the customer dashboard gets the generic state too.
    const businessContext = await browser.newContext()
    const businessPage = await businessContext.newPage()
    await signInPage(businessPage, credentials.ownerEmail, credentials.ownerPassword)
    await businessPage.goto('/c/dashboard')
    await expect(businessPage.getByTestId('dashboard-generic-unavailable')).toBeVisible()
    await expect(businessPage.getByTestId('dashboard-generic-unavailable')).not.toContainText("You can't access this page for now")
    await customerContext.close()
    await businessContext.close()
  })

  test('active user loses access on refresh/403 without logout and restores after re-enable', async ({ page, request }) => {
    await setAccess(request, [
      { surface: 'business', entityType: 'page', entityKey: 'business.notifications', enabled: true },
    ])
    await signInPage(page, credentials.ownerEmail, credentials.ownerPassword)
    await page.goto('/b/notifications')
    await expect(page.getByTestId('dashboard-access-denied')).toHaveCount(0)

    // Admin revokes while the user is active; next snapshot refresh denies the current route.
    await setAccess(request, [
      { surface: 'business', entityType: 'page', entityKey: 'business.notifications', enabled: false },
    ])
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await expect(page.getByTestId('dashboard-access-denied')).toBeVisible()
    await expect(page).toHaveURL(/\/b\/notifications$/)
    await expect(page.getByTestId('dashboard-access-denied').getByText('Retry', { exact: true })).toHaveCount(0)
    const storedUser = await page.evaluate(() => localStorage.getItem('auth_user'))
    expect(storedUser).toBeTruthy()
    expect(page.url()).not.toContain('/login')

    // Background/shared request 403 for another disabled page on the always-on home
    // page must not force-deny home and must not log the user out.
    await page.goto('/b/dashboard')
    await expect(page.getByTestId('dashboard-access-denied')).toHaveCount(0)
    await page.waitForTimeout(800)
    await expect(page.getByTestId('dashboard-access-denied')).toHaveCount(0)
    expect(await page.evaluate(() => localStorage.getItem('auth_user'))).toBeTruthy()
    expect(page.url()).not.toContain('/login')

    // Re-enabling restores access on the next refresh without re-login.
    await setAccess(request, [
      { surface: 'business', entityType: 'page', entityKey: 'business.notifications', enabled: true },
    ])
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await page.goto('/b/notifications')
    await expect(page.getByTestId('dashboard-access-denied')).toHaveCount(0)
    await expect(page).toHaveURL(/\/b\/notifications$/)
    expect(await page.evaluate(() => localStorage.getItem('auth_user'))).toBeTruthy()
  })

  test('reduced motion, heading focus and keyboard/a11y on restricted screen', async ({ page, request }) => {
    await setAccess(request, [
      { surface: 'business', entityType: 'page', entityKey: 'business.wallet', enabled: false },
    ])
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signInPage(page, credentials.ownerEmail, credentials.ownerPassword)
    await page.goto('/b/wallet')
    const denied = page.getByTestId('dashboard-access-denied')
    await expect(denied).toBeVisible()
    await expect(page.getByRole('heading', { name: "You can't access this page for now" })).toBeVisible()
    await expect(page.getByTestId('contact-account-manager')).toHaveAttribute('href', ACCOUNT_MANAGER_URL)

    const animationName = await denied.evaluate((el) => getComputedStyle(el).animationName)
    expect(animationName === 'none' || animationName === '').toBeTruthy()
    await expect
      .poll(async () =>
        page.evaluate(() => document.activeElement?.getAttribute('id') || document.activeElement?.tagName),
      )
      .toBe('dashboard-access-denied-heading')
    await page.keyboard.press('Tab')
    const activeText = await page.evaluate(() => document.activeElement?.textContent?.trim() || '')
    expect(activeText).toContain('Contact Account Manager')

    const axe = await new AxeBuilder({ page }).include('[data-testid="dashboard-access-denied"]').analyze()
    const serious = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    expect(serious).toEqual([])
  })
})

test.describe('Repository build/security hygiene', () => {
  test('no injected init/lifecycle droppers, obfuscated config payloads or weakened .env ignore rules', async () => {
    const repoRoot = path.resolve(__dirname, '..')
    const rootPackage = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'))
    const apiPackage = JSON.parse(fs.readFileSync(path.join(repoRoot, 'apps/api/package.json'), 'utf8'))
    const webPackage = JSON.parse(fs.readFileSync(path.join(repoRoot, 'apps/web/package.json'), 'utf8'))
    for (const pkg of [rootPackage, apiPackage, webPackage]) {
      const scripts = pkg.scripts || {}
      for (const [name, command] of Object.entries(scripts)) {
        expect(String(command)).not.toMatch(/\bnode\s+init\b/)
        expect(name).not.toMatch(/^(pre|post)install$/)
        expect(String(command)).not.toMatch(/curl\s+https?:\/\/|wget\s+https?:\/\//)
      }
    }
    for (const candidate of ['init', 'apps/api/init', 'apps/web/init']) {
      expect(fs.existsSync(path.join(repoRoot, candidate))).toBe(false)
    }
    const gitignore = fs.readFileSync(path.join(repoRoot, '.gitignore'), 'utf8')
    expect(gitignore).toMatch(/^\.env$/m)
    expect(gitignore).toMatch(/^\.env\.\*$/m)
    expect(gitignore).toMatch(/^!\.env\.example$/m)
    const unignoredEnv = gitignore
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('!.env') && line !== '!.env.example')
    expect(unignoredEnv).toEqual([])

    const suspicious = /_0x[0-9a-f]{4,}|node\s+init\b|eval\s*\(\s*atob|\\x[0-9a-f]{2}\\x[0-9a-f]{2}\\x[0-9a-f]{2}/i
    const scanExts = new Set(['.json', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.sh', '.yml', '.yaml'])
    const skipDirs = new Set(['node_modules', '.git', 'dist', 'test-results', 'coverage', '.turbo', 'lib'])
    const hits: string[] = []
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          if (skipDirs.has(entry.name)) continue
          walk(path.join(dir, entry.name))
        } else {
          const ext = path.extname(entry.name)
          if (!scanExts.has(ext)) continue
          if (entry.name === 'package.json' || entry.name.endsWith('.config.ts') || entry.name.endsWith('.config.js') || entry.name.startsWith('postcss.config') || entry.name === 'eslint.config.js') {
            const text = fs.readFileSync(path.join(dir, entry.name), 'utf8')
            if (suspicious.test(text)) hits.push(path.relative(repoRoot, path.join(dir, entry.name)))
          }
        }
      }
    }
    walk(repoRoot)
    expect(hits).toEqual([])
    // No service worker that could hijack the isolated preview route.
    const publicDir = path.join(repoRoot, 'apps/web/public')
    const publicFiles = fs.readdirSync(publicDir)
    expect(publicFiles.some((file) => /service-worker|sw\.js/i.test(file))).toBe(false)
  })
})
