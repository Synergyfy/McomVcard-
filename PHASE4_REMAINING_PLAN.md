# Remaining Phase 4 work — implementation plan

**Status:** implemented. A1–A4, B5–B8, B11, C9–C10 are done; C12 decisions are
recorded in `PHASE4_DECISIONS.md`. B6 uses a public-controller test plus the
extended smoke test instead of the existing e2e harness, which cannot create a
business for a freshly registered local user because `/businesses` is behind
`BusinessAccessGuard` + capability quotas.

Scope: the 12 open items from the audit. Deployment/VPS items are excluded.
Ordered by risk: correctness first, then repeatable verification, then polish and
product decisions.

Legend: **S** ≈ half a day, **M** ≈ 1–2 days, **L** ≈ 3+ days.

---

## A. Correctness (do first)

### A1. Enforce template kind and membership eligibility server-side — **M**

**Problem:** `POST /cards/claim` only checks that the template exists and is
published. Template `kind` and `required_membership_level` are enforced by the
web UI, so a direct API call can claim the wrong card type or an ineligible
template.

**Changes**
- `apps/api/src/modules/cards/cards.service.ts`
  - Add `private async assertTemplateClaimable(userId, template, type)`:
    - **Kind:** `BUSINESS_CARD` requires `template.kind === 'card'`;
      `BUSINESS_VCARD` requires `template.kind !== 'card'` (allow legacy
      `vcard`).
    - **Audience:** business cards require `isBusiness !== false`; reject
      `isConsumer`-only templates.
    - **Membership:** when `requiredMembershipLevel` is set, load the user's
      active `Membership` + `tier`. Compare `tier.sortOrder` with the required
      tier's `sortOrder` (look the required tier up by name, case-insensitive).
      If the name is unknown, deny — do not silently pass. Replace the fragile
      `['standard','pro','pro_plus']` array in `checkTemplateAccess` with the
      same helper.
  - Call it from `claimTemplate` and `applyTemplate`.
  - Keep `checkTemplateAccess` as a thin wrapper so the existing endpoint and
    API contract stay valid.
- Add a `ForbiddenException` message that names the required level.

**Tests** (`cards.service.spec.ts` or a new `cards.claim.spec.ts`)
- Claim a `kind='card'` template as `BUSINESS_VCARD` → 400.
- Claim a `kind='vcard'` template as `BUSINESS_CARD` → 400.
- Required level above the user's tier → 403.
- Required level equal/below → 201.
- Unknown required level → 403 (not allowed).
- No active membership + required level → 403.

**Done when:** the API rejects ineligible claims even with a forged request, and
the existing UI still passes.

---

### A2. Enforce locked sections and centre controls server-side — **M**

**Problem:** `upsertSections` lets the owner change `locked` and `content` on
a locked section. `removeSection` can delete it. `upsertCentreControls` ignores
`editAllowed`, and `claimTemplate` hardcodes `editAllowed: true`.

**Changes**
- `cards.service.ts`
  - `upsertSections`: when the stored section is `locked`, ignore incoming
    `name`, `locked`, `enabled`, `sort_order` and `content`; return the stored
    row unchanged. (The editors send locked sections back on every save, so
    rejecting the request would break normal saves — enforce by preserving the
    stored values.)
  - `removeSection`: throw `ForbiddenException` for a locked section.
  - `templateCentreRows`: include the template's `editAllowed` (default `true`).
  - `claimTemplate`: copy `centre.editAllowed` instead of hardcoding `true`.
  - `upsertCentreControls`: when `existing.editAllowed === false`, preserve the
    stored `enabled` and `settings` and ignore incoming changes.
- Optional: return a `locked_skipped` count or log in dev so silent enforcement
  is visible.

**Tests**
- Updating a locked section's content/locked flag leaves the row unchanged.
- Deleting a locked section throws.
- A centre with `editAllowed: false` cannot be changed.
- Claiming a template copies the template's centre `editAllowed`.

**Done when:** a forged section/centre update cannot change Admin-locked
content, and the business editors still save unlocked sections.

---

### A3. Remove demo data from the public family card — **S/M**

**Problem:** `/f/:id` → `SharedFamilyCardView` renders hardcoded GreenLeaf
services/appointments/exchanges/redeems/offers from `sharedCardSections.tsx`.

**Changes**
- `apps/web/src/components/public/SharedFamilyCardView.tsx`
  - Remove the five demo-driven sections.
  - Render only real `FamilyCardMember` fields: identity/profile, wallet
    balances, wishlist and recent activity (all already on the member object).
  - If business sections are wanted later, fetch the member's real card sections
    through the card API instead of hardcoding them.
- `apps/web/src/components/public/sharedCardSections.tsx`
  - Delete `SERVICES`, `APPOINTMENTS`, `EXCHANGES`, `REDEEMS`, `OFFERS` if no
    other component imports them (`SharedCardView` does not).
- `apps/web/src/pages/user/cards/CardEditPage.tsx` and
  `pages/user/templates/TemplateCustomizePage.tsx`: replace the
  `'GreenLeaf Coffee'` initial state with an empty value or the real business
  name.
- Add `scripts/check-demo-data.sh` (or a small Jest test) that fails if
  `GreenLeaf` appears under `components/public` or `pages/business`; keep the
  marketing showcase and Admin mock screens explicitly excluded.

**Done when:** opening a real family share link shows only that member's data,
and the guard prevents demo data from returning.

---

### A4. Admin notices that reach both dashboards — **M**

**Problem:** there is no Admin notice composer, and nothing creates notification
rows. Both Notices & Updates pages are always empty.

**Changes**
- Backend
  - Add `apps/api/src/modules/admin/admin-notices.controller.ts` (ADMIN guard):
    - `POST /admin/notices` — `{ title, message, audience: 'all'|'business'|'consumer', type? }`.
    - `GET /admin/notices` — recent sends (optional history).
  - Add `AdminNoticesService`:
    - Resolve recipients: `consumer` = users with the `CUSTOMER` role;
      `business` = users who own at least one business; `all` = active users.
    - Insert one `notifications` row per recipient in chunks of 500
      (`type = 'admin_notice'`, `data = { audience, sent_by }`).
    - Record a batch in `admin_notices` (migration + entity) for history and
      audit: `id, title, message, audience, sent_by, recipients, created_at`.
  - Register `Notification` + `AdminNotice` in `AdminModule`'s
    `TypeOrmModule.forFeature`.
- Frontend
  - New `apps/web/src/pages/admin/notices/NoticesPage.tsx`: title, message,
    audience select, send button, recipient count, recent sends.
  - Add `/admin/notices` route and a sidebar entry under **SYSTEM**.
  - No changes needed on the dashboards: business reads `/notifications`,
    consumer reads `/consumer/notifications`; the new rows appear there.
- Migration `CreateAdminNotices` + entity.

**Tests**
- Audience resolution excludes users without the role / without a business.
- A send creates one row per recipient and one batch row.
- 401/403 for non-admin.
- Manual: send to `all`, see it in business and consumer Notices & Updates, mark
  read, confirm unread count drops.

**Done when:** an Admin can send a notice and both dashboards show it.

---

## B. Repeatable verification

### B5. QR URL generation tests — **S**

- `apps/api/src/modules/qr-codes/qr-code.entity.spec.ts`:
  - `qrPublicUrl('abc')` uses `WEB_PUBLIC_URL`, strips a trailing slash and a
    trailing `/api`.
  - Falls back to `API_PUBLIC_URL`, then localhost.
  - `QrCodeResponseDto.fromEntity(qr).url` uses `qrPublicUrl`.
- Reset `process.env` between tests.

---

### B6. Anonymous public-card tests for both types — **S/M**

**Implemented as:** `cards-public.controller.spec.ts` (no guards, both types
delegated) plus the extended `pnpm smoke`, which creates a VCard and a short
card and resolves both through the anonymous endpoint.

The original plan was to extend `apps/api/test/cards.e2e-spec.ts`. That suite
cannot create a business for a fresh local user: `/businesses` is behind
`BusinessAccessGuard`, and `/cards` is behind capability quotas. Rather than
weaken those guards for tests, the anonymous behaviour is covered at the
controller boundary and against the real running stack in the smoke test.

- Keep the existing smoke test; it covers the claim → publish chain.

---

### B7. Extend the smoke test with a short card and a QR round-trip — **S**

`scripts/smoke-card-flow.mjs`:
- Create a `BUSINESS_CARD` for the same business (or accept
  `SHORT_CARD_SLUG`), then check its public resolved endpoint and web page.
- Create a QR via `POST /api/qr-codes`, read its `url`, open `/qr/:id` and
  assert it resolves to the card destination.
- Keep “print” manual; the script already asserts the printed QR target equals
  the public card URL.

---

### B8. Print layout snapshot — **M (optional dependency)**

- Add `@playwright/test` at the root (dev only).
- `scripts/print-layout.spec.ts`:
  - Emulate `media: 'print'` on the public long VCard and short card.
  - Assert short-card faces are `321 × 208` CSS px (85 × 55 mm, ±1 px) and two
    `.card-print-page` elements exist.
  - Assert `#app` is hidden and `#print-root` is visible.
  - Save `print-short-card.png` and `print-long-vcard.png` as artifacts.
- Add `pnpm test:print`.
- Fallback if Playwright is not wanted: keep the manual checklist in
  `PHASE4_QA_CHECKLIST.md` and run it before each release.

---

### B11. Real accessibility gate — **M**

- Add `@axe-core/playwright` with the Playwright setup from B8.
- `scripts/a11y.spec.ts`:
  - Public long VCard and public short card (anonymous).
  - Business My VCard/My Card, consumer My VCard/My Wallet using an API login
    written into Playwright storage state.
  - Fail on `serious`/`critical` axe violations; report `moderate` as warnings.
- Fix the violations found (contrast and landmark issues are the likely ones).
- Keep the manual keyboard/focus checklist for anything axe cannot see.

---

## C. Polish and decisions

### C9. Remove hardcoded public domains — **S**

- `apps/web/src/components/features/FeatureSeo.tsx`: derive the canonical and OG
  image base from `VITE_PUBLIC_WEB_URL` (fallback `window.location.origin`)
  instead of `https://mcomvcard.app`.
- `apps/api/src/modules/affiliates/dto/affiliate-response.dto.ts`: build
  `referral_link` from `WEB_PUBLIC_URL` (same helper pattern as
  `qrPublicUrl`), not `https://mcomvcard.link`.
- Update the Swagger examples/comments that still show the old domains.
- Add a test for the affiliate link base.

---

### C10. Remove dead code and classify legacy routes — **S/M**

- Delete `apps/web/src/pages/business/QRCodePage.tsx` (the `/b/qr` route already
  redirects to `/b/vcards`) and any now-unused imports.
- Delete the demo arrays in `sharedCardSections.tsx` after A3.
- Route audit: list every `/b/*` and `/c/*` route not reachable from the seven
  sidebar items. For each, decide:
  - **Keep** as a deep link (documented), or
  - **Redirect** to the canonical page, or
  - **Delete** the route and page.
- Do not delete pages that are still reachable from card actions or Admin links.

---

### C12. Phase 1 product decisions — **L (needs sign-off)**

1. **Template assignment model**
   - Current: membership-wide availability.
   - Option A: keep and document it (no code).
   - Option B: add `business_templates` (business ↔ template) + Admin assign UI
     + claim filtering + tests.
2. **Locked-section overwrite policy**
   - Current: Admin structure updates preserve business values.
   - Decide whether Admin changes must overwrite locked values on republish.
   - If yes: add an explicit `overwrite_locked` flag + tests; if no: document the
     policy next to the template builder.
3. **Public VCard presentation**
   - Review the phone-frame preview vs a full-page public card with design.
   - Implement the chosen layout and re-run the public-card checks.
4. **Long-card pagination**
   - Add `break-inside: avoid` rules for sections/QR and verify with print-to-PDF
     on A4. This depends on B8/native print.

---

## Suggested sequence

| Step | Items | Outcome |
|---|---|---|
| 1 | A1, A2 | Server cannot be tricked into ineligible templates or locked-field edits |
| 2 | A3, A4 | Public family card is real; Admin notices actually reach users |
| 3 | B5, B6, B7 | Regression coverage for public cards, QR URLs and the smoke flow |
| 4 | B8, B11 | Repeatable print snapshots and an axe accessibility gate |
| 5 | C9, C10 | One public URL source; dead code removed |
| 6 | C12 | Product decisions closed, then implemented if needed |

## Verification after each step

```bash
pnpm build
pnpm --filter api test
pnpm --filter api test:e2e     # needs the test database
pnpm smoke                     # needs local API + web + credentials
```

## Definition of done

- A1–A4 have tests and pass on a clean database.
- B5–B8/B11 run in CI or a documented release command.
- C9/C10 leave one configured public URL source and no demo data in public
  views.
- C12 decisions are recorded in the roadmap, with code only where the decision
  requires it.
