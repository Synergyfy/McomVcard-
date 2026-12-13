# Blueprint Remediation — Completion Status

Date: 2026-12-13 (continued from `HANDOVER.md`)

This file records what was verified after the handover, what was fixed in this
continuation, and what is intentionally out of scope. It is not a substitute for
`BLUEPRINT_AUDIT_REPORT.md` (the original findings) or `HANDOVER.md` (the
historical run notes).

---

## 1. Final verification (all green)

Run order matches `HANDOVER.md` §5.3. The API was rebuilt and restarted on
`http://localhost:9024/api` against Postgres `127.0.0.1:55432` (`mcomvcard`)
before the run.

| # | Command | Result |
|---|---|---|
| 1 | `pnpm build` | Pass (API `tsc` + Web `tsc && vite build`) |
| 2 | `pnpm check:demo` | Pass (`No demo data in customer-facing views.`) |
| 3 | `pnpm --filter api test` | Pass — **35 suites / 385 tests** |
| 4 | `pnpm --filter api test:e2e` | Pass — **5 suites / 67 tests** |
| 5 | `pnpm test:print` | Pass — 2/2 |
| 6 | `pnpm test:a11y` | Pass — 6/6 |
| 7 | `npx playwright test e2e/blueprint-flows.spec.ts` | Pass — 4/4 |
| 8 | `pnpm test:routes` | Pass — 3/3 (Admin, Business, Consumer at desktop + 375×812) |
| 9 | `pnpm smoke` | Pass — 11/11 |

Additional checks performed in this continuation:

- A broad real-Chrome route sweep (Admin sidebar routes, Business routes,
  Consumer routes) at desktop and `375×812`, checking horizontal overflow,
  sub-12px text, console errors and `>=400` API responses. Result after fixes:
  **no overflow, no console errors, no unexpected 4xx** on the audited routes.
  The only sub-12px text left is inside `CardPreview` (explicit print-preview
  exclusion in the audit report).
- A real browser pass of the subcard flow: consumer locks a subcard, submits an
  Admin unlock request, Admin approves it from `/admin/subcards`, and both
  screens show the expected state at desktop and mobile widths.

---

## 2. Fixes made specifically in this continuation

1. **Gate 1 blocker — `/c/wallet` 400** (`HANDOVER.md` §5.1)
   - `GET /api/v1/payments/wallet` now returns `200` with
     `{ enabled:false, linked:false, status:'UNLINKED', ... }` for local
     accounts that have no MCOM identity.
   - The consumer wallet page still skips the call when the user is unlinked,
     and now also tolerates the unlinked summary if the call is made.
   - Added `payments.service.spec.ts` (4 tests) and an e2e assertion.
2. **Business wallet/rewards page 400/404 noise**
   - `GET /wallet` returns a zero `unlinked` wallet for local accounts instead
     of `400`.
   - `GET /wallet/transactions` returns `[]` for unlinked accounts.
   - `GET /rewards/balance` provisions a zero balance on first read;
     `GET /rewards/transactions` returns `[]` when no balance exists.
3. **Admin template pages returned 401**
   - The shared template stores now select the Admin API client on `/admin`
     routes (new `services/serviceClient.ts`), so Admin VCard/card template
     pages load instead of issuing `/api/templates` with no token.
4. **Admin refresh called on every non-admin page**
   - `AdminAuthProvider` only restores an Admin session on `/admin` routes (or
     when an Admin session already exists). This removes a guaranteed 401 to
     `/api/admin/auth/refresh` from Business/Consumer/Public pages.
5. **Remaining sub-12px UI text**
   - Removed the last 100 `text-[6px]`…`text-[11px]` occurrences outside
     `CardPreview`/print (`MembershipProgressionModal`, `ConsumerMembershipPage`,
     `TemplateBuilder`).
6. **Invalid nested `<button>` in the Admin card template wizard**
   - Converted the step container to an accessible `role="button"` element,
     removing the React HTML-nesting console error.
7. **Consumers could not read `/api/seasons`**
   - Read-only season endpoints now allow `CUSTOMER` (the consumer membership
     page uses them), removing two 403s on `/c/membership`.
8. **Test integrity fixes**
   - The acquisition e2e/browser fixtures now create a real assigned eCard and
     pass `acquisition_reference_id`, so consumer-card creation exercises the
     verified business-issuance path rather than a business-id-only bypass.
   - Added a unit test proving a business-id-only `business_issuance` is
     rejected.
   - Fixed the Gate 2 subcard-limit race test to model the DB row lock, and
     added media upload validation tests.

### Second audit pass (after the first completion report)

The first status report was too optimistic. A second pass found and fixed:

- **Consumer notification preferences were still `localStorage`.** Added
  migration `1712000000065-AddUserNotificationPreferences`, the
  `users.notification_prefs` column, DTO/service support, and rewired
  `ConsumerSettingsPage` to persist through `PATCH /users/me/settings`.
- **`ProfileService.getUsageStats` counted every consumer card globally** and
  hardcoded `familyAllocations`/`friendAllocations` to `0`. Counts are now
  owner-scoped and derived from `relationship_type`.
- **The user VCard editor sent a UUID template id through `Number()`.**
  `VCard.template_id` is now a string and the editor stores the id unchanged.
- **Admin landing slides/embeds were persisted to the CMS but never read by
  public pages.** Added a public `GET /api/cms/landing` endpoint and a
  `services/landingCms.ts` loader used by `LandingSlider` and
  `ContentEmbeds`, so Admin edits render for real visitors.
- Added an e2e test for public CMS access and settings/usage-stat persistence.

### Third pass — closing residual items

- **Committed the broad route audit** as `e2e/route-health.spec.ts`
  (`pnpm test:routes`). It checks all Admin/Business/Consumer sidebar and
  deep-link routes at desktop and `375×812` for horizontal overflow, visible
  sub-12px text (print/preview excluded), console/page errors and unexpected
  `4xx/5xx` API responses. The API's own `429` throttle responses are ignored
  because the crawler intentionally exceeds the global rate limit.
- **Swept clickable non-button controls**: added `role`/`tabIndex`/keyboard
  handling to flips, toggles/switches, selection overlays, notification rows and
  preview cards; removed redundant outer card handlers where nested action
  buttons already provide keyboard access; added explicit “View enquiry” and
  “Mark read” controls where only a clickable row existed.
- **Added integration-boundary unit tests** for the MCOM token envelope
  (round-trip, random IV, wrong key, fail-fast without a key) and webhook
  idempotency (platform mismatch, duplicate delivery, first delivery).
- Marked the VCard/card preview roots with `data-card-preview` so the route
  health audit can exclude print-fidelity typography precisely.

---

## 3. Blueprint findings (`BG-01`–`BG-08`, Coming Soon, Integration Ready)

| Finding | Status | Evidence |
|---|---|---|
| BG-01 Business vs Consumer VCard, section `face`, catalog | Fixed | `face` column + `cardId + face + schemaId` upsert (unit test); consumer VCard social/wallet/progression/local content; `/b/catalog` browser test |
| BG-02 Consumer acquisition model | Fixed | `acquisition_source` / reference / issuer columns; server-side verification in `CardsService`; `/consumer/cards/claim`; e2e rejects direct/forged creation |
| BG-03 Configurable memberships & progression | Fixed | Migrations `061`–`064`; `ProgressionRule`/`ConsumerProgressionEvent`; admin tiers/rules; no local pricing/membership mocks; progression APIs |
| BG-04 Subcards, locking & central wallet | Fixed | `relationship_type`, lock/unlock fields/endpoints, tier limits, wallet allocation transaction, eCard attachment; API e2e + real browser lock/unlock approval pass |
| BG-05 Configurable eCards | Fixed | Voucher/transaction columns; `/api/ecards`; transactional/idempotent redemption with validity, min-spend and allowlists; e2e + unit tests |
| BG-06 Dynamic QR | Fixed | QR schedule/window/max-scans/content/social-share fields and resolve logic; top-level `destination_type`/`destination` preserved (smoke + e2e) |
| BG-07 Share / Exchange / Redeem | Fixed | `shareable_contents`, `contact_exchanges`, real share/exchange/redeem endpoints; e2e covers all three |
| BG-08 Dashboards, routes, logout, export | Fixed | `routes/adminRoutes.tsx` (all sidebar routes), consumer logout wired, real CSV/JSON Blob export, 7-item sidebars preserved; browser test |
| Coming Soon modules | Fixed | `coming_soon_modules` seeded with 5 modules; public + Admin endpoints; Admin toggle browser test |
| Integration-ready boundaries | Fixed (code) | Route prefixes preserved; crypto fail-fast, HS256 pinning, timing-safe key compare, transactional webhook dedupe; Admin integration pages wired to live data |

---

## 4. Security findings (`SEC-01`–`SEC-22`)

| ID | Status | Verification |
|---|---|---|
| SEC-01 | Fixed | `findOwnedOrAdmin` / `findBySlugOwnedOrAdmin` used by all owner-private card endpoints; e2e asserts 403 IDOR |
| SEC-02 | Fixed | `PublicCardResponseDto` omits `owner.email`; protected sections stripped; server-side `POST /cards/public/:slug/unlock`; e2e |
| SEC-03 | Fixed | eCard RBAC, transactional `SELECT … FOR UPDATE`, idempotency, expiry/min-spend/allowlist rules; e2e + unit |
| SEC-04 | Fixed | `family-cards` / `share-content` require self or Admin; `by-email` returns a minimal DTO; e2e (new) |
| SEC-05 | Fixed | Secret masking (`••••` + `*_configured`), placeholder round-trip, allowlisted keys; unit spec |
| SEC-06 | Fixed | FAMILY/FRIEND defaults, tier limits, lock/immutability, transactional unlock/reassignment; e2e + unit + browser |
| SEC-07 | Fixed | Consumer acquisition verified server-side; `face` included in section upsert; unit + e2e |
| SEC-08 | Fixed | `businessApi.ts` routes through shared `api.ts` |
| SEC-09 | Fixed | Consumer logout, admin route table, real report export; browser test |
| SEC-10 | Fixed | MIME allowlist + magic-byte check + extension match + `nosniff` for `/media`; unit spec (new) |
| SEC-11 | Fixed | Membership `POST/PATCH/DELETE` are `@Roles('ADMIN')`; e2e |
| SEC-12 | Fixed | Wallet CREDIT / reward EARN/ADJUST / cashback rules are Admin-only; wallet/reward writes transactional; e2e + gate2 unit |
| SEC-13 | Fixed | Shadowing `CatalogController` removed (file deleted; module already excluded it) |
| SEC-14 | Fixed | `assertFeature()` fails closed when no plan is resolved; capabilities spec |
| SEC-15 | Fixed | JWT validates fresh DB roles; password-reset JWTs rejected by `JwtStrategy`; reset tokens consumed single-use; auth spec |
| SEC-16 | Fixed | Impersonation restricted to active non-ADMIN users, uses `AuthService.impersonate`, records activity, stop revokes refresh token/cookie; code + spec |
| SEC-17 | Fixed | Sort/order allowlists in activity, coupon-codes, newsletter, countries, admin users; gate2 unit + e2e |
| SEC-18 | Fixed | `name` maps to `u.firstName`; `AdminsService` uses entity properties; unit/e2e |
| SEC-19 | Fixed | Shared `escapeHtml()` used in contact, mail and consumer invite emails |
| SEC-20 | Fixed | `srcDoc` sandbox no longer includes `allow-same-origin`; embeds accept only http(s) URLs |
| SEC-21 | Fixed | `returnTo` rejects `//`, `/\` and absolute URLs; `upgradeUrl` is http(s)-only |
| SEC-22 | Fixed | Ownership/public DTO on businesses, auth/PIN throttles, crypto fail-fast, HS256 verify, timing-safe key compare, wishlist route order, event/campaign locking, transactional webhook idempotency |

---

## 5. Intentional exclusions / limitations

- **`CardPreview` and `components/print/**`** keep their sub-12px typography and
  dimensions by design; the print suite asserts the 85×55 mm geometry and the
  route health audit excludes those roots explicitly.
- **No live MCOM Central Hub** was available in this environment. Integration
  routes, crypto, webhook transactions and Admin visibility were verified by
  code review and unit/e2e coverage, not against a live Central server.
- A few non-control containers still have `onClick` handlers for modal
  dismissal (`fixed/absolute inset-0`) or event containment
  (`stopPropagation`). They are not interactive controls; equivalent keyboard
  paths exist through close buttons, Escape handlers, or explicit action
  buttons.
- `pnpm --filter api test:e2e` runs against the separate local Postgres at
  `:5432` (`apps/api/.env`), while the live API used for browser/smoke checks
  runs against `:55432`. Both databases have migration `065` applied.
- The route health audit is now committed and available as `pnpm test:routes`;
  it is separate from the shorter `blueprint-flows` journey gate.
