import { test, expect } from '@playwright/test'
import {
  createCard,
  credentials,
  deleteCards,
  login,
  ownerBusiness,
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

test('short card prints two faces at exactly 85 x 55 mm', async ({ page }) => {
  await page.goto(`/c/${cards.card.slug}`)
  await page.locator('.card-print-sheet').waitFor({ state: 'attached' })
  await page.emulateMedia({ media: 'print' })

  const faces = page.locator('.card-print-page .card-print-face')
  await expect(faces).toHaveCount(2)

  const boxes = await faces.evaluateAll(elements =>
    elements.map(element => {
      const rect = element.getBoundingClientRect()
      return { width: rect.width, height: rect.height }
    }),
  )

  for (const box of boxes) {
    expect(Math.round(box.width)).toBe(321) // 85 mm at 96 dpi
    expect(Math.round(box.height)).toBe(208) // 55 mm at 96 dpi
  }

  await expect(page.locator('#print-root')).toBeVisible()
  await expect(page.locator('#app')).toBeHidden()

  await page.screenshot({ path: 'test-results/print-short-card.png', fullPage: true })
})

test('long VCard prints without horizontal overflow and keeps its QR', async ({ page }) => {
  await page.goto(`/c/${cards.vcard.slug}`)
  await page.locator('.vcard-print-sheet').waitFor({ state: 'attached' })
  await page.emulateMedia({ media: 'print' })

  const sheet = page.locator('.vcard-print-sheet')
  await expect(sheet).toBeVisible()
  await expect(page.locator('.vcard-print-header')).toBeVisible()
  await expect(page.locator('.vcard-print-body')).toBeVisible()
  await expect(page.locator('.vcard-print-footer')).toBeVisible()

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBe(0)

  const qrImages = page.locator('.vcard-print-sheet img')
  expect(await qrImages.count()).toBeGreaterThan(0)

  const breakInside = await page
    .locator('.vcard-print-body > *')
    .first()
    .evaluate(element => getComputedStyle(element).breakInside)
  expect(breakInside).toBe('avoid')

  await page.screenshot({ path: 'test-results/print-long-vcard.png', fullPage: true })
})
