import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import {
  createCard,
  credentials,
  deleteCards,
  login,
  ownerBusiness,
  signInPage,
} from './helpers'

let token = ''
let cards: { vcard: { id: string; slug: string }; card: { id: string; slug: string } }

test.beforeAll(async ({ request }) => {
  const owner = await login(request, credentials.ownerEmail, credentials.ownerPassword)
  token = owner.token
  const business = await ownerBusiness(request, token)
  cards = {
    vcard: await createCard(request, token, business.id, 'vcard'),
    card: await createCard(request, token, business.id, 'card'),
  }
})

test.afterAll(async ({ request }) => {
  await deleteCards(request, token, [cards.vcard.id, cards.card.id])
})

async function expectNoBlockingViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).analyze()

  mkdirSync('test-results/a11y', { recursive: true })
  writeFileSync(
    `test-results/a11y/${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.json`,
    JSON.stringify(results.violations, null, 2),
  )

  const blocking = results.violations.filter(
    violation => violation.impact === 'serious' || violation.impact === 'critical',
  )

  const summary = blocking.map(violation => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    nodes: violation.nodes.slice(0, 3).map(node => node.target.join(' ')),
    count: violation.nodes.length,
  }))

  expect(blocking, `${label} accessibility violations:\n${JSON.stringify(summary, null, 2)}`).toEqual([])
}

test('public long VCard has no serious accessibility violations', async ({ page }) => {
  await page.goto(`/c/${cards.vcard.slug}`)
  await page.locator('main').waitFor()
  await expectNoBlockingViolations(page, 'public VCard')
})

test('public short card has no serious accessibility violations', async ({ page }) => {
  await page.goto(`/c/${cards.card.slug}`)
  await page.locator('main').waitFor()
  await expectNoBlockingViolations(page, 'public short card')
})

test('business My VCard has no serious accessibility violations', async ({ page }) => {
  await signInPage(page, credentials.ownerEmail, credentials.ownerPassword)
  await page.goto('/b/vcards')
  await page.waitForLoadState('networkidle')
  await page.getByText('My Business VCards').first().waitFor()
  await expectNoBlockingViolations(page, 'business My VCard')
})

test('business My Card has no serious accessibility violations', async ({ page }) => {
  await signInPage(page, credentials.ownerEmail, credentials.ownerPassword)
  await page.goto('/b/cards')
  await page.waitForLoadState('networkidle')
  await page.getByText('My Business Cards').first().waitFor()
  await expectNoBlockingViolations(page, 'business My Card')
})

test('consumer My Wallet has no serious accessibility violations', async ({ page }) => {
  await signInPage(page, credentials.consumerEmail, credentials.consumerPassword)
  await page.goto('/c/wallet')
  await page.waitForLoadState('networkidle')
  await page.getByText('My Wallet').first().waitFor()
  await expectNoBlockingViolations(page, 'consumer My Wallet')
})

test('consumer My VCard has no serious accessibility violations', async ({ page }) => {
  await signInPage(page, credentials.consumerEmail, credentials.consumerPassword)
  await page.goto('/c/vcard')
  await page.waitForLoadState('networkidle')
  await page.getByText('My VCard').first().waitFor()
  await expectNoBlockingViolations(page, 'consumer My VCard')
})
