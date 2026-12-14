# Post-Audit Fixes — Applied 2026-12-13

This note records the fixes applied after the gap review against the MCOMVCard
Core Product Blueprint. It complements `BLUEPRINT_AUDIT_REPORT.md` and
`REMEDIATION_STATUS.md`.

## What changed

### 1. Public Consumer VCard (P1)

- **Human labels instead of builder keys.** `SharedCardView` now converts
  section `values`/`items` into visitor-facing rows and maps internal keys
  (for example `shareLabel`, `qrMode`, `designation`) to human labels. Share
  and QR sections are no longer rendered as configuration lists; contacts,
  services and membership benefits render their real values.
- **Real membership level.** `GET /api/cards/public/:slug/resolved` now returns
  a safe `membership_level` resolved from the owner's active `MembershipTier`
  (falling back to the Central Hub level). The public page shows **Bronze**
  instead of the template name.
- **Owner name.** The public consumer page now prefers `owner.first_name /
  last_name` over the card name, so the social hub and card header show the
  person (e.g. “Amara Okafor”).
- **No blank “Issued by”.** The label only renders when an issuing business is
  present.
- **Protected sections survive empty-content filtering.** Passcode-protected
  sections still produce the unlock gate.

### 2. Business dashboard timestamps (P1)

- `ActivityItem`/`Notification` types accept both `created_at` and the API's
  `createdAt`; the dashboard uses either and guards invalid dates. “NaNd ago”
  is gone.

### 3. Consumer eCard allowance (P2)

- `VouchersService.assertConsumerECardAllowance` enforces the Admin tier's
  `e_card_allowed`, `max_e_cards` and `e_card_max_value` on assignment and
  claim. The same check runs for gift-card eCard issuance.
- Cancelled/expired/redeemed eCards no longer show “Attach to Subcard” or
  “Redeem”; status badges are colour-coded. Admin “Remaining Value” now counts
  only live eCards.

### 4. Business consumer distribution + quota (P2)

- New Admin plan capability `maxConsumerCardsIssued` (API + Web schema, seed
  defaults 25/100/500; 50 fallback for older plans).
- `ConsumerService.claimCard` enforces the business quota before creating a new
  consumer card.
- New endpoint `GET /api/businesses/:businessId/consumer-cards`.
- New Business page `/b/distribution`: claim link + QR, plan allowance,
  remaining, and the list of issued consumer cards. Linked from the business
  dashboard quick actions.
- Fixed a 500 when claiming a card by public slug (UUID vs slug branch).

### 5. Admin Share / Exchange / Redeem + reporting (P2)

- New Admin controller `/api/admin/engagement/{overview,shares,exchanges,redemptions}`
  with live counts and records.
- New Admin page `/admin/engagement` (sidebar: “Share / Exchange / Redeem”).
- `/admin/analytics` now shows shares, exchanges, pending exchanges,
  redemptions and active shareable content.

### 6. Subcard auto-lock (P3)

- Accepting a Friends & Family invitation now creates the subcard **locked**
  (`isLocked`, `lockedAt`, `lockedByUserId`) so FAMILY/FRIEND allocation cannot
  drift without the Admin unlock workflow.

### 7. Consumer social links (P3)

- Consumers can add/remove social profiles on `/c/vcard`; links persist through
  the existing card social-link API and render in the public social hub.
- Added accessible labels to the new controls.

### 8. Test harness reliability

- `apps/api/test/jest-e2e.config.js` now runs e2e with `maxWorkers: 1` and a
  30s timeout, removing the 5s parallel flake (29 false failures).

### 9. Consumer tier variants (Standard / Pro / Pro+)

- `membership_tiers` now has explicit `group_key` and `variant`
  (`standard | pro | pro_plus`) columns with a unique `(group_key, variant)`
  index (migration `066`). Existing tiers were backfilled as Standard.
- Admin Consumer Levels can create/edit a Base level + Variant; the name is
  auto-composed (e.g. Gold + Pro → “Gold Pro”). Duplicate variants return 409.
- Central Hub `level` + `tier` values are combined when resolving a consumer’s
  family/eCard entitlements (Gold + Pro → Gold Pro), with a fallback to the
  group’s Standard tier when a variant has not been created yet.
- The card-template Friends & Family builder now loads the Admin tiers instead
  of the hard-coded 12-name ladder (fallback retained for empty/mock data).

### 10. Business-initiated Consumer VCard issuance

- New `consumer_card_issuances` table/entity (migration `067`) with
  `business`, `email`, `template`, `token`, `expires_at`, `status`
  (`pending/claimed/revoked/expired`).
- Business endpoints:
  - `POST /api/businesses/:id/consumer-cards/issue`
  - `GET /api/businesses/:id/consumer-card-issuances`
  - `POST .../consumer-card-issuances/:issuanceId/resend`
  - `POST .../consumer-card-issuances/:issuanceId/revoke`
- The plan quota (`maxConsumerCardsIssued`) reserves a slot at issue time;
  pending invitations count, and revoke/expiry releases the slot.
- Consumer endpoints:
  - `GET /api/consumer/card-issuances/:token`
  - `POST /api/consumer/cards/claim-issuance`
- The invitation email links to `/claim-card/:token`; the claim page requires
  the signed-in MCOM email to match the issued email.
- `/b/distribution` now has an “Issue a customer” form, pending/claimed
  invitation list with Resend/Revoke, plus the claim link/QR and issued cards.

### 11. Central Hub wallet linking in checkout

- `UserResponseDto` now returns `mcom_user_id`. Previously the API omitted it,
  so the checkout treated a linked Central Hub user as unlinked and showed
  “Sign in with Central Hub Solution to use MCOM Wallet” with an empty balance.
- `/plans` now always asks the server for the wallet summary and uses its
  authoritative `linked` flag, so the balance appears immediately after SSO
  without relying on a stale cached user object.
- Wallet top-up links now point at the Central Hub frontend
  (`:3000/dashboard/wallet`) instead of the Central API host (`:3010`).
  `MCOM_WALLET_TOPUP_URL` can override it.

### 12. Checkout purchase intent

- Plan/access-pass cards now show **Buy now** (or **Activate free access** when the price is zero) instead of a passive “Select”.
- Selecting a plan scrolls and focuses the **Payment method** section, so the user is not left at the plan grid wondering where to pay.
- The already-selected card shows **Continue to payment** and scrolls there without clearing the selected provider.
- A short hint above the plan grid explains the jump.

## Verification

| Check | Result |
|---|---|
| `pnpm build` | ✅ |
| `pnpm check:demo` | ✅ |
| `pnpm --filter api test` | ✅ 37 suites / 399 tests |
| `pnpm --filter api test:e2e` | ✅ 5 suites / 67 tests (default command) |
| `pnpm smoke` | ✅ 11/11 |
| `pnpm test:routes` | ✅ 3/3 (new `/b/distribution`, `/admin/engagement`) |
| `pnpm test:print` | ✅ 2/2 |
| `pnpm test:a11y` | ✅ 6/6 |
| `npx playwright test e2e/blueprint-flows.spec.ts` | ✅ 4/4 |
| Live checks | public card labels + **Bronze** + owner name; business “3h ago”; distribution page; admin engagement page; eCard value/count rejection; slug claim; tier variant create/duplicate; business issue → email token → consumer claim; revoke; Central Hub wallet shows 99.13 MCOM with correct :3000 top-up links |

## Intentionally not changed

- **Running API process** was restarted against `:55432` after the fixes; the
  dev database is `mcomvcard` with the existing seed/E2E data. Test records
  created during this review were removed.

---

## Final blueprint verification pass — 2026-12-14

A final end-to-end audit was run against the running API (`:9024`) and web app
(`:9023`). The following gaps were found and fixed in this pass:

### 1. Local role identity was missing from auth responses (P1)

- `UserResponseDto` only exposed `mcom_role`. Seed/partner/local email accounts
  therefore had `role: null` and the Business/Consumer route guards redirected
  them to `/login` even after a valid login.
- `UserResponseDto` now accepts local roles, exposes them as `roles`, and
  resolves the dashboard identity with ADMIN → BUSINESS_OWNER → STAFF →
  CUSTOMER → USER precedence. Central's `mcom_role` remains authoritative.
- Login, registration, refresh, admin login, impersonation, profile and JWT
  request hydration all pass the role list through.

### 2. Consumer card editing was blocked by business-plan capabilities (P1)

- Content, social-link and passcode endpoints were protected by
  `@RequireCapability('content'|'passwordAccess')`. Consumers never buy a
  business plan, so they received `403 An active plan is required` when editing
  or protecting their own issued card.
- The capability guard now exempts CUSTOMER accounts for card `content` and
  `passwordAccess` only; card ownership checks still run server-side.

### 3. Consumer level/entitlement fallback was inconsistent and insecure (P1)

- A business-issued consumer with no Central membership showed “No
  membership”, 0 family slots and 0 eCards while the progress page already
  treated the first tier as Bronze.
- Expired/non-active membership rows could still grant their tier's subcard and
  eCard allowances.
- Added `findDefaultTier()` and `isMembershipActive()` to the tier resolver.
  Consumers without an explicit level now receive the Admin-defined entry tier
  (Bronze by default). Profile, dashboard, progression, public badge, family
  limits and eCard allowance all use active, unexpired memberships only.
- Subcard limits now resolve Central Hub `level + variant` (Gold + Pro) using
  the same resolver as the rest of the consumer domain.

### 4. eCard allowance was unbounded without a tier (P2)

- `VouchersService.assertConsumerECardAllowance` now falls back to the entry
  tier, so `e_card_allowed`, `max_e_cards` and `e_card_max_value` are enforced
  even before a membership row exists.

### 5. Admin had no Shareable Content control plane (P2)

- Added `/admin/shareable-content` with list/filter, create, edit, publish/hide,
  delete, business scoping, active windows and content-type filters.
- Wired `adminService` list/create/update/delete methods and added the page to
  the Admin sidebar, route table and route-health audit.

### 6. Demo centre content leaked into public/preview cards (P2)

- `apiCentreControlsToConfigs()` started from builder sample items (“Welcome
  Offer”, “Premium Package”, “Cashback 5%”, sample URLs). Public business cards
  and the consumer live preview could render those as if they were real.
- Centre mapping now starts empty and only renders settings saved on the card.
  Consumer previews merge live share/exchange/redeem records into template
  centres.
- Consumer preview no longer shows “Business Name” / “Designation”
  placeholders when the template left those fields blank; live profile fields
  fill them.

### 7. Consumer level payload camelCase mismatch (P3)

- `GET /api/consumer/membership` returned the raw entity (`discountValue`,
  `familyCardLimit`, …) while the UI expected snake_case. It now returns a
  stable, documented shape; the consumer membership page shows the configured
  discount and allowances correctly.

### 8. Business/consumer template type validation (P2)

- Business issuance now rejects a template that is not a published consumer
  template.
- Generic consumer claims now reject a business template when a business id is
  supplied.

### 9. Accessibility contrast (P2)

- Emerald-600 buttons with white 12px text failed WCAG AA (3.65:1). Affected
  Redeem/Resume/checkout buttons now use emerald-700 (or darker).

### Verification (all after the fixes)

| Check | Result |
|---|---|
| `pnpm build` | Pass |
| `pnpm check:demo` | Pass |
| `pnpm --filter api test` | Pass — 38 suites / 408 tests |
| `pnpm --filter api test:e2e` | Pass — 5 suites / 67 tests |
| `pnpm smoke` | Pass — 11/11 |
| `npx playwright test e2e/blueprint-flows.spec.ts` | Pass — 4/4 |
| `npx playwright test e2e/route-health.spec.ts` | Pass — 3/3 (desktop + 375×812, includes new Admin page) |
| `npx playwright test e2e/a11y.spec.ts` | Pass — 6/6 |
| `npx playwright test e2e/print.spec.ts` | Pass — 2/2 |

Browser journeys also exercised manually: Admin login/dashboard/levels/Coming
Soon/engagement/shareable content; business dashboard/distribution issue →
consumer claim; consumer dashboard/vCard social links/family invitation and
lock/wallet/eCards/progress; public business and consumer VCards; two-consumer
contact exchange; eCard verify/confirm/redeem; and subcard unlock rejection.

Local database fixtures created for these checks (a demo business, an active
business plan, a published consumer template and test users) are development
data only and are not part of this commit.
