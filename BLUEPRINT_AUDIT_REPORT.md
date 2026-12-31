# MCOMVCard Platform — Blueprint Alignment, Hardening & Remediation Audit Report

**Audit Date:** 2026-12-13  
**Repository:** `/home/azeem/Documents/projects/synergify/McomVcard-`  
**Audit Scope:** Full codebase audit against the **MCOMVCard Core Product Blueprint** (`ORIGINAL_REQUEST.md`), `PHASE4_ROUTE_AUDIT.md`, `SPEC.md`, `SPEC_REVIEW.md`, and live pre-edit baseline verification (`BASELINE.md`).  
**Audit Rule:** Audit-first milestone (`M0`). Zero source, test, migration, script, or configuration files were modified during this audit.

---

## 1. Executive Summary & Pre-Edit Baseline

### 1.1 Executive Verdict

The MCOMVCard codebase has a substantial NestJS (`apps/api`) and React/Vite (`apps/web`) foundation, including an operational MCOM Solutions SSO/Service-Mesh integration layer, core TypeORM entities, and an initial 7-item Business/Consumer navigation structure (`PHASE4_ROUTE_AUDIT.md`). However, **the codebase is not production-ready against the MCOMVCard Core Product Blueprint** due to five systemic gap classes:

1. **Critical Authorization, Integrity & Injection Vulnerabilities (`SEC-01`–`SEC-22`):** Unauthenticated PII disclosure and client-only passcode gating on public cards, authenticated IDORs across cards/users/businesses, unguarded membership self-assignment, arbitrary wallet/rewards/cashback self-credit, controller route shadowing bypassing `CapabilityGuard`, fail-open feature checks, stale JWT role claims, `orderBy` SQLi / runtime 500 crashes, email HTML injection, iframe sandbox XSS escape, open redirects, `Number(id)` UUID parsing failures, and non-transactional redemption/capacity race conditions.
2. **Broken Consumer Acquisition & Disconnected Membership Planes:** Consumers can still create `CONSUMER_VCARD` / `CONSUMER_STORE_CARD` directly (`POST /api/cards`) without business/campaign/loyalty/admin issuance; meanwhile business/consumer memberships are split across 3 disconnected planes (`plans` table, `membership_tiers` table, hardcoded `PLAN_LIMIT_MATRIX`, and browser `localStorage` pricing stores).
3. **Incomplete Core Blueprint Flows:** Friends & Family subcards lack `FAMILY` vs `FRIEND` permission enforcement, post-confirmation allocation locking + Admin unlock/reassignment, and eCard attachment; Consumer Wallet hardcodes `giftCards: 0, coupons: 0`; eCards lack minimum spend, validity start, remaining balance, and business/product/location allowlists; Dynamic QR lacks schedule/active-period/social-share-on-scan; Share/Exchange/Redeem modal still uses `Math.random()` fake codes; Consumer VCard lacks the distinct top social sharing section, inline wallet, progression bar, and local/business content.
4. **Extensive Non-Seed Mock & `localStorage` Runtime Data:** Over 20 frontend store files (`mockData.ts`, `consumerPricingStore.ts`, `membershipPricingStore.ts`, `consumerMembership.ts`, `businessStore.ts`, `cardProtection.ts`, etc.) and dozens of Admin/Business/Public pages rely on static arrays, `localStorage`, `setTimeout` fakes, or `Math.random()` instead of real persisted PostgreSQL APIs.
5. **Typography, Contrast, Dead Routes & UX Defects:** `4,148` occurrences of sub-12px Tailwind classes (`4,085` outside print preview components), low-contrast Bronze badges (`text-orange-50` on `bg-orange-200/25` over white surfaces), `13` dead Admin sidebar links missing from `App.tsx`, dead `/register` and `/vcard/:slug` links, and a non-functional Consumer `Log out` button.

### 1.2 Pre-Edit Baseline Summary (`BASELINE.md`, 2026-12-13)

| Verification Command | Exit Code | Result & Metrics | Key Observations / Failures |
| --- | --- | --- | --- |
| `pnpm build` | `0` | API `tsc -p tsconfig.build.json` + Web `tsc && vite build` (`533` modules, `1.10s`) | Vite chunk warning: `dist/assets/index-DKRNl344.js` (`534.26 kB` / gzip `150.39 kB` > `500 kB`). |
| `pnpm --filter api test` | `0` | `25/25` Jest suites passed, `316/316` unit tests passed | Mocked SMTP failure log in `auth.service.spec.ts` is expected. |
| `pnpm --filter api test:e2e` | `1` | `2/4` suites passed (`admin.e2e-spec.ts`, `auth.e2e-spec.ts`); `2/4` failed (`cards.e2e-spec.ts`, `businesses.e2e-spec.ts`); `39` passed, `11` failed / `50` total | 1) `cards.e2e-spec.ts:23` (`5` failures): `POST /api/businesses` for newly registered user returned no `data.id` (`TypeError: Cannot read properties of undefined (reading 'id')`).<br>2) `businesses.e2e-spec.ts` (`6` failures): `403 Forbidden` on `POST /api/businesses`, `GET /api/users/me/businesses`, `GET /api/businesses/:id`, `PATCH /api/businesses/:id`, `POST /api/cards`.<br>3) `test:e2e` reads `apps/api/.env` (`POSTGRES_PORT=5432`) while live API `:9024` runs on `POSTGRES_PORT=55432`. |
| `pnpm check:demo` | `0` | Passed (`No demo data in customer-facing views.`) | Currently does not scan `apps/web/src/services/**` or `apps/web/src/pages/admin/**`; must be expanded after mock removal. |
| `pnpm smoke` | `0` | `11/11` checks passed (`http://localhost:9024/api` -> `http://localhost:9023`) | Verified against seeded `Bloom & Blade Studio`; relies on `/qr-codes/:id/resolve` (`destination_type`, `destination`) and `/cards/public/:slug/resolved` (`/c/:slug`). |
| `pnpm test:print` | `0` | `2/2` Playwright tests passed (`5.5s`) | Preserves `#print-root`, `.card-print-sheet`, `.card-print-face` (`85×55mm` / `321×208px`), `.vcard-print-sheet`. |
| `pnpm test:a11y` | `0` | `6/6` Playwright + Axe-core tests passed (`14.4s`) | 0 serious/critical Axe violations; depends on `main` landmark and canonical route titles (`My Business VCards`, `My Business Cards`, `My Wallet`, `My VCard`). |

---

## 2. Blueprint Requirement Gap Analysis

### 2.1 BUILD NOW — Core Product Blueprint Items

#### Finding BG-01: Distinct Business VCard & Digital Business Card vs Consumer VCard/Card
- **Where to Look:**
  - Backend: `apps/api/src/modules/cards/entities/card.entity.ts` (`CardType`: `BUSINESS_VCARD`, `BUSINESS_CARD`, `CONSUMER_VCARD`, `CONSUMER_STORE_CARD`), `apps/api/src/modules/cards/cards.service.ts` (`upsertSections`), `apps/api/src/modules/cards/entities/card-section.entity.ts`
  - Frontend: `apps/web/src/components/public/PublicBusinessCardView.tsx`, `apps/web/src/components/admin/CardPreview.tsx`, `apps/web/src/components/consumer/ConsumerVCard.tsx` (lines `37–159`), `apps/web/src/components/public/SharedCardView.tsx` (lines `89–204`), `apps/web/src/pages/consumer/ConsumerMyVCardPage.tsx` (lines `27–115`)
- **What Is Wrong / Gap:**
  1. `ConsumerVCard.tsx` and `SharedCardView.tsx` lack the blueprint's **distinct Consumer VCard layout**: there is no **top social sharing section** (social links, one-tap share bar, shareable local/business offers), no **inline wallet summary**, no **tier progression bar**, and no **local/business content** inside the public/shared Consumer VCard experience.
  2. `ConsumerVCard.tsx:43-45` generates QR links using `/c/${profile.cardId}` rather than the canonical card `slug` (`/c/${slug}`), risking broken public resolution when `cardId` is a display code or UUID mismatch.
  3. `CardsService.upsertSections` queries `card_sections` by `{ cardId, schemaId }` without matching `face` (`'front' | 'back'`), causing front and back sections on 85×55mm Digital Business Cards (`BUSINESS_CARD`) to overwrite one another even though migration `1712000000058-AddCardSectionFaceUnique.ts` added a unique constraint involving `face`.
  4. Business Dashboard (`/b/*`) lacks unified Product/Service/Event catalog wiring into shareable VCard content and Dynamic QR destinations.
- **Why It Matters:** Business VCard (long-scrolling configurable representation + Digital Business Card) and Consumer VCard (social sharing hub + wallet + progression + local/business content) are the core differentiating surfaces of the platform. Overwriting front/back card sections breaks physical/digital short-card printing.
- **How to Fix (Actionable Instructions):**
  1. Add a persisted `face` column (`'front' | 'back'`, default `'front'`) to `card_sections` (backfilled from `content->>'face'`, without duplicating `idx_card_sections_card_schema_face` from migration `0058`) and match `{ cardId, face, schemaId }` in `CardsService.upsertSections`.
  2. Upgrade `ConsumerVCard.tsx`, `ConsumerMyVCardPage.tsx`, and `SharedCardView.tsx` to render a distinct **Top Social Sharing Section** (social profiles, one-tap share links, local/business shareables), **Inline Wallet & eCard Snapshot**, **Tier Progression Bar**, and **Local/Business Content** section, using canonical `/c/${slug}` for QR codes.
  3. Expose Business Products/Services/Events inside the Business Dashboard (`services` / `products` / `events` APIs) and link them directly to Shareable Content and Dynamic QR destinations.

#### Finding BG-02: Consumer Acquisition Model (No Direct Consumer Purchase)
- **Where to Look:**
  - Backend: `apps/api/src/modules/cards/cards.service.ts` (`create`, lines `121–151`), `apps/api/src/modules/cards/cards.controller.ts` (`POST /cards`, lines `70–95`), `apps/api/src/modules/plans/plans.controller.ts` & `apps/api/src/modules/payments/`
  - Frontend: `apps/web/src/pages/public/BusinessPublicProfilePage.tsx` (lines `63–93`, `247–264`), `apps/web/src/pages/public/FindBusinessPage.tsx` (line `449`), `apps/web/src/pages/onboarding/ChooseMembershipPage.tsx`, `apps/web/src/pages/public/PublicPricingPage.tsx`
- **What Is Wrong / Gap:**
  1. `POST /api/cards` (`CardsService.create`) allows any authenticated user to self-issue `CONSUMER_VCARD` or `CONSUMER_STORE_CARD` directly without verifying an issuing business, campaign, loyalty/points/stamps/competition reward, family invitation, or Admin grant.
  2. `BusinessPublicProfilePage.tsx:66-93` parses `:id` with `Number(id)` (failing on every UUID), renders a fake `PseudoQR` SVG-free grid, simulates issuance with `setTimeout(900)`, and navigates to a non-existent `/register` route.
  3. Consumer-audience plans (`audience = 'consumer'`) can still be queried/referenced in pricing/checkout flows as if consumers purchase memberships directly.
- **Why It Matters:** The blueprint explicitly forbids direct consumer card/VCard purchase: consumers acquire VCards exclusively via participating businesses, campaigns, loyalty milestones (points/stamps/competitions), family invitations, or approved admin mechanisms.
- **How to Fix (Actionable Instructions):**
  1. Add `acquisition_source` (`'business_issuance' | 'campaign' | 'loyalty_milestone' | 'competition' | 'family_invitation' | 'admin_grant'`), `acquisition_reference_id` (`uuid | null`), and `issued_by_business_id` (`uuid | null`) to `cards` and `memberships`.
  2. Enforce acquisition rules on `POST /api/cards` at controller/context level: `CUSTOMER` callers cannot directly mint `CONSUMER_VCARD` / `CONSUMER_STORE_CARD` without an approved issuance/claim token, campaign/loyalty reward, or `ADMIN` / `BUSINESS_OWNER` issuance (preserving `cards.service.spec.ts` and `admin.e2e-spec.ts` contracts). Reject consumer self-purchase in plan checkout/subscription endpoints.
  3. Replace `BusinessPublicProfilePage.tsx` fake `PseudoQR` + `setTimeout(900)` + `Number(id)` with real UUID/slug API lookup (`GET /api/businesses/public/:slugOrId` or `/businesses/by-slug/:slug`) and a real business-initiated consumer VCard issuance/claim endpoint redirecting to `/login` or `/sso-login` (removing dead `/register` links).

#### Finding BG-03: Admin-Configurable Memberships & Progression (Eliminating 3 Disconnected Planes)
- **Where to Look:**
  - Backend: `apps/api/src/modules/plans/entities/plan.entity.ts`, `apps/api/src/modules/plans/plan-capability-schema.ts`, `apps/api/src/modules/memberships/entities/membership-tier.entity.ts`, `apps/api/src/modules/admin/admin-plans.controller.ts`, `apps/api/src/modules/admin/admin-memberships.controller.ts`, `apps/api/src/modules/businesses/businesses.service.ts` (`computePermissionsForUser` & `PLAN_LIMIT_MATRIX`, lines `98–145`), `apps/api/src/modules/system-plans/system-plans.controller.ts` (`VCARD_PLAN_SCHEMA`)
  - Frontend: `apps/web/src/services/membershipPricingStore.ts`, `apps/web/src/services/consumerPricingStore.ts`, `apps/web/src/services/consumerMembership.ts` (`FAMILY_CARDS_BY_LEVEL`, `FRIEND_CARDS_BY_LEVEL`), `apps/web/src/components/consumer/MembershipProgressionModal.tsx`, `apps/web/src/pages/admin/membership/*`
- **What Is Wrong / Gap:**
  1. Three disconnected membership planes exist simultaneously: (a) `plans` (`Plan` + `PlanVariant` `Normal/Pro/Pro+`), (b) `membership_tiers` (`MembershipTier` with `familyCardLimit` / `friendCardLimit`), and (c) frontend `localStorage` stores + `BusinessesService` hardcoded `PLAN_LIMIT_MATRIX`.
  2. `BusinessesService.computePermissionsForUser` bypasses `CapabilitiesService` completely and calculates limits from the static `PLAN_LIMIT_MATRIX` constant.
  3. There is no database-backed **Consumer Progression Engine** (`ProgressionRule` + `ConsumerProgressionEvent`) — consumer progression in `MembershipProgressionModal.tsx` is hardcoded in the frontend.
  4. `Admin` has no unified way to configure Consumer VCard levels (`slug`, `display_order`, `is_active`, `e_card_allowed`, `max_e_cards`, `e_card_max_value`, `family_card_limit`, `friend_card_limit`) and progression rules (`points`, `stamps`, `scans`, `shares`, `exchanges`, `redeems`, `referrals`, `connected_businesses`).
- **Why It Matters:** Hardcoded limits and duplicate tier tables cause Admin edits to have zero runtime effect on Business quotas or Consumer subcard/eCard entitlements, violating single-source-of-truth requirements.
- **How to Fix (Actionable Instructions):**
  1. Establish a clear single source of truth in PostgreSQL:
     - **`Plan` (`audience = 'business'`) + `PlanVariant`** governs **Business Memberships**, pricing, business quotas (preserving canonical `maxVCards` alongside `maxBusinessCards`, `maxFriendsFamily`, etc.), and business capabilities.
     - **`MembershipTier` + new `ProgressionRule` + `ConsumerProgressionEvent`** governs **Consumer VCard Levels, Subcard/eCard Allowances & Progression**. Disallow direct consumer self-purchase on `Plan` (`is_purchasable_by_consumer = false`).
  2. Extend `plan-capability-schema.ts` (API & Web) with `audience?: 'both' | 'business' | 'consumer'` so `VCARD_PLAN_SCHEMA` (`SystemPlansController`) exposes only `business` fields to MCOM Solutions while consumer quota keys (`maxConsumerVCards`, `maxConsumerCards`, `maxFamilyCards`, `maxFriendCards`, `eCardsAllowed`, `maxECardValue`) govern consumers.
  3. Refactor `BusinessesService.computePermissionsForUser` to delegate 100% to `CapabilitiesService.resolveForUser`, deleting `PLAN_LIMIT_MATRIX`.
  4. Implement `GET /api/consumer/progression`, `POST /api/consumer/progression/evaluate`, and Admin CRUD for `ProgressionRule` + manual tier override/promotion.
  5. Delete `membershipPricingStore.ts`, `consumerPricingStore.ts`, and `consumerMembership.ts`.

#### Finding BG-04: Friends & Family Subcards, Allocation Locking & Central Consumer Wallet
- **Where to Look:**
  - Backend: `apps/api/src/modules/child-cards/entities/child-card.entity.ts`, `apps/api/src/modules/child-cards/child-cards.service.ts` (lines `19–137`), `apps/api/src/modules/child-cards/child-cards.controller.ts`, `apps/api/src/modules/consumer/entities/family-invitation.entity.ts`, `apps/api/src/modules/consumer/consumer.service.ts` (`loadWallet`, lines `442–481`)
  - Frontend: `apps/web/src/pages/consumer/ConsumerFamilyPage.tsx`, `apps/web/src/pages/consumer/ConsumerWalletPage.tsx` (lines `83–125`), `apps/web/src/components/consumer/family/*`
- **What Is Wrong / Gap:**
  1. `ChildCard` has a free-form string `relationship` (`'Family'`), not an enforced `'FAMILY' | 'FRIEND'` relationship type with distinct permission hooks (`FRIEND` must default `canUseWallet = false`, `canManage = false`).
  2. There is **no post-confirmation allocation lock** (`is_locked`, `locked_at`, `locked_by_user_id`) and **no Admin unlock/reassignment request workflow** (`unlock_status`, `unlock_reason`, `unlock_requested_at`, `unlock_resolved_by_admin_id`, `unlock_resolved_at`). Once created, consumers can freely mutate or delete allocations.
  3. `ChildCardsService.create` does not enforce active `MembershipTier` `familyCardLimit` / `friendCardLimit` allowances server-side.
  4. Consumers cannot attach eligible eCards (`vouchers`) to specific subcards (`assigned_child_card_id`).
  5. `ConsumerService.loadWallet` hardcodes `giftCards: 0, coupons: 0, locked: 0`, and `ConsumerWalletPage.tsx` is not the central hub showing Main VCard, allocated/unallocated `FAMILY` vs `FRIEND` subcards with lock badges, attached eCards, and live tier progression.
- **Why It Matters:** Preventing post-confirmation switching between Family and Friend allocations without controlled Admin approval is an explicit blueprint security and business rule.
- **How to Fix (Actionable Instructions):**
  1. Add `relationship_type` (`'FAMILY' | 'FRIEND'`), `is_locked`, `locked_at`, `locked_by_user_id`, `unlock_status`, `unlock_reason`, `unlock_requested_at`, `unlock_resolved_by_admin_id`, `unlock_resolved_at` to `child_cards`.
  2. Enforce `FAMILY` vs `FRIEND` permission defaults and `MembershipTier` `familyCardLimit` / `friendCardLimit` quotas in `ChildCardsService.create`.
  3. Implement `POST /api/child-cards/:id/lock` (inside DB transaction with `SELECT ... FOR UPDATE`), block `PATCH`/`DELETE` with `403 Forbidden` when `isLocked = true`, add `POST /api/child-cards/:id/request-unlock`, and add Admin endpoints `GET /api/admin/subcards/unlock-requests` + `POST /api/admin/subcards/:id/unlock-decision` (handling `walletAllocation` atomically inside a transaction with `SELECT ... FOR UPDATE` + `ActivityLog` audit entry). Keep `ChildCardsController` `@Roles('CUSTOMER')` distinct from business `/b/family`.
  4. Add `assigned_child_card_id` on `vouchers` and `POST/DELETE /api/consumer/ecards/:id/attach-subcard` validating ownership, active/unexpired state, and `allowFamilySubcard` / `allowFriendSubcard`.
  5. Upgrade `GET /api/consumer/wallet` and `ConsumerWalletPage.tsx` into the Central Consumer Wallet showing Main VCard/Card, allocated & unallocated `FAMILY`/`FRIEND` subcards, lock/unlock status, active & attached eCards, and progression progress.

#### Finding BG-05: Configurable eCards (Rules, Expiry, Min Spend, Restrictions & Idempotent Redemption)
- **Where to Look:**
  - Backend: `apps/api/src/modules/vouchers/entities/voucher.entity.ts`, `apps/api/src/modules/vouchers/entities/voucher-transaction.entity.ts`, `apps/api/src/modules/vouchers/vouchers.controller.ts`, `apps/api/src/modules/vouchers/vouchers.service.ts`
  - Frontend: `apps/web/src/pages/business/rewards/GiftCardsPage.tsx`, `apps/web/src/pages/consumer/ConsumerWalletPage.tsx`
- **What Is Wrong / Gap:**
  - `Voucher` only models basic `code`, `value`, `currency`, `status`, `expiresAt`. It lacks `business_id`, `issuer_user_id`, `assigned_child_card_id`, `title`, `remaining_balance` (`partially_redeemed` partial draws), `minimum_spend`, `valid_from`, `allowed_business_ids`, `allowed_product_ids`, `allowed_location_ids`, `allow_family_subcard`, and `allow_friend_subcard`.
  - `voucher_transactions` lacks `idempotency_key`, `business_id`, `product_id`, `location_id`, and `order_amount`.
  - `VouchersService` has no pessimistic locking or rule validation on redemption (`SEC-03`), and there are no `/api/ecards` routes or dedicated Admin/Business/Consumer eCard configuration & attachment UIs.
- **Why It Matters:** Without transactional locking, idempotency keys, and server-side rule enforcement, eCards are vulnerable to double-spending, expired redemption, minimum-spend bypass, and unauthorized cross-business usage.
- **How to Fix (Actionable Instructions):**
  1. Extend `vouchers` and `voucher_transactions` with the columns above (including `remaining_balance` backfilled from `value`, and `'partially_redeemed'` status).
  2. Expose `/api/ecards` aliases alongside `/api/vouchers` with strict RBAC (`ADMIN` / issuing `BUSINESS_OWNER` / owning `CUSTOMER`).
  3. Wrap `claim` and `redeem` in a PostgreSQL transaction using `SELECT ... FOR UPDATE`, enforcing `idempotencyKey` deduplication, `validFrom <= now() <= expiresAt`, `orderAmount >= minimumSpend`, `remainingBalance >= amount`, and business/product/location allowlists.

#### Finding BG-06: Dynamic QR (Schedule, Active Period, Content & Social Sharing on Scan)
- **Where to Look:**
  - Backend: `apps/api/src/modules/qr-codes/entities/qr-code.entity.ts`, `apps/api/src/modules/qr-codes/qr-codes.controller.ts`, `apps/api/src/modules/qr-codes/qr-codes.service.ts`
  - Frontend: `apps/web/src/pages/public/QRResolvePage.tsx`, `apps/web/src/pages/admin/qr-management/DynamicQRCodesPage.tsx`, `apps/web/src/pages/admin/qr-management/QRRoutingRulesPage.tsx`, `apps/web/src/services/qrCustomizerStore.ts`
- **What Is Wrong / Gap:**
  - `QrCode` lacks `business_id`, `title`, `content_payload`, `active_from`, `active_until`, `schedule_rules`, `enable_social_share_on_scan`, `share_payload`, and `max_scans`.
  - `GET /api/qr-codes/:id/resolve` does not evaluate active windows, day/time schedules, or scan caps, nor return configurable content/social-share-on-scan payloads.
  - Admin QR management pages (`DynamicQRCodesPage.tsx`, `QRRoutingRulesPage.tsx`, `QRAnalyticsPage.tsx`, etc.) display static hardcoded arrays (`QRS`, etc.) instead of real `qr_codes` records.
- **Why It Matters:** Dynamic QR routing by schedule/campaign window with social sharing on scan is a core blueprint pillar; meanwhile `scripts/smoke-card-flow.mjs:219` requires `GET /api/qr-codes/:id/resolve` to preserve top-level `destination_type` and `destination`.
- **How to Fix (Actionable Instructions):**
  1. Extend `qr_codes` with `business_id`, `title`, `content_payload`, `active_from`, `active_until`, `schedule_rules`, `enable_social_share_on_scan`, `share_payload`, and `max_scans`.
  2. Enforce `isActive`, `activeFrom`/`activeUntil`, `scheduleRules`, and `maxScans` inside `QrCodesService.resolve`, **preserving top-level `destination_type` and `destination`** while appending `contentPayload` and `sharePayload` when `enableSocialShareOnScan` is enabled.
  3. Wire `QRResolvePage.tsx`, Business QR management (inside `/b/vcards` & `/b/cards` or `/b/qr` deep link), and Admin `/admin/qr/*` pages to real APIs.

#### Finding BG-07: Share / Exchange / Redeem Real Persisted Actions
- **Where to Look:**
  - Backend: `apps/api/src/modules/shares/` (`shares.controller.ts`, `shares.service.ts`, `entities/share.entity.ts`)
  - Frontend: `apps/web/src/components/consumer/vcard/VCardActionModal.tsx` (lines `48–54`, `80–120`), `apps/web/src/pages/business/vcard/ShareExchangeRedeemPanel.tsx`
- **What Is Wrong / Gap:**
  - `VCardActionModal.tsx:50-54` generates fake `MCOM-${random}` codes via `Math.random()` in the browser with no backend persistence, verification, or expiration.
  - There is no `ShareableContent` entity (`'business' | 'event' | 'product' | 'offer' | 'local_story'`), no `ContactExchange` entity (`POST /api/exchanges/initiate`, `POST /api/exchanges/accept`, `GET /api/exchanges`) with cryptographic time-limited exchange codes, and no unified `POST /api/redeem/verify` & `POST /api/redeem/confirm` endpoint backed by transactional `Voucher` / `Coupon` / `Offer` redemption.
- **Why It Matters:** Core consumer and business actions (Share, Exchange, Redeem) currently produce non-verifiable client-side tokens that cannot be audited, redeemed at a business, or counted toward tier progression.
- **How to Fix (Actionable Instructions):**
  1. Add `shareable_contents` and `contact_exchanges` tables/entities and endpoints (`POST /api/shares`, `POST /api/exchanges/initiate`, `POST /api/exchanges/accept`, `GET /api/exchanges`, `POST /api/redeem/verify`, `POST /api/redeem/confirm`).
  2. Record real share/exchange/redeem events into analytics and trigger `ProgressionRule` evaluation.
  3. Replace `VCardActionModal.tsx` `generateCode()` and `ShareExchangeRedeemPanel.tsx` local state with live API calls.

#### Finding BG-08: Dashboards, Route Architecture & Missing Admin Routes
- **Where to Look:**
  - `apps/web/src/components/admin/AdminSidebar.tsx` (lines `8–139`), `apps/web/src/App.tsx` (lines `278–470`)
  - `apps/web/src/components/business/layout/BusinessSidebar.tsx` (lines `16–24`), `apps/web/src/components/consumer/layout/ConsumerSideNav.tsx` (lines `12–20`, `72–77`)
  - `PHASE4_ROUTE_AUDIT.md`, `apps/web/src/pages/business/ReportsPage.tsx` (lines `122–135`)
- **What Is Wrong / Gap:**
  1. **13 Admin Sidebar Links Are Dead (404/Unmatched):** `AdminSidebar.tsx` links to `/admin/qr/settings`, `/admin/integrations/connected`, `/admin/integrations/coming-soon`, `/admin/integration-activity`, `/admin/audit-log`, `/admin/system-events`, `/admin/settings/vcards`, `/admin/settings/cards`, `/admin/settings/membership`, `/admin/settings/allocation`, `/admin/settings/qr`, `/admin/settings/notifications`, and `/admin/settings/integrations` — **none of these 13 routes exist in `App.tsx`**.
  2. **Dead Consumer Log Out Button:** `ConsumerSideNav.tsx:72` renders `<button ...>Log out</button>` with **no `onClick` handler**, making it impossible for consumers to log out from the sidebar.
  3. **Fake Export in Business Reports:** `ReportsPage.tsx:130` toggles `exported` state with `setTimeout(..., 2000)` and downloads nothing.
  4. **Sidebar Discipline (`PHASE4_ROUTE_AUDIT.md`):** Business (`BusinessSidebar.tsx`) and Consumer (`ConsumerSideNav.tsx`) sidebars must preserve their exact 7 primary navigation entries (`/b/dashboard`, `/b/vcards`, `/b/cards`, `/b/appointments`, `/b/wallet`, `/b/notifications`, `/b/settings`; and `/c/dashboard`, `/c/vcard`, `/c/family`, `/c/wallet`, `/c/bookings`, `/c/notifications`, `/c/settings`). Missing blueprint workflows (`My Level`, `My Progress`, `My eCards`, `Share`, `Exchange`, `Redeem`, Business Catalog/eCards/Dynamic QR) must be surfaced via in-page tabs/hubs and deep-link routes (`/c/ecards`, `/c/progress`, `/c/actions`, `/b/ecards`, `/b/catalog`).
- **Why It Matters:** Dead navigation links break Admin operations and trap Consumers in sessions without a working logout. Violating `PHASE4_ROUTE_AUDIT.md` would regress the agreed 7-item dashboard UX.
- **How to Fix (Actionable Instructions):**
  1. Extract `apps/web/src/routes/adminRoutes.tsx` and register all 13 missing Admin routes plus Subcard Unlock Queue, Dynamic QR manager, eCard config, Configurable Memberships & Progression Rules, Coming Soon toggles, and Activity/Audit Logs.
  2. Wire `useAuth().logout()` to the Consumer `Log out` button (`ConsumerSideNav.tsx:72`).
  3. Implement real CSV/JSON Blob download in `ReportsPage.tsx` backed by live `businessService.getReports(range)` data.
  4. Keep the 7-item sidebars intact while adding deep-link routes (`/c/ecards`, `/c/progress`, `/c/actions`, `/b/ecards`, `/b/catalog`) and in-page hubs.

---

### 2.2 COMING SOON — Admin-Toggleable Ecosystem Placeholders

- **Where to Look:**
  - `apps/web/src/pages/business/IntegrationsPage.tsx` (lines `7–12`, `26`)
  - `apps/web/src/pages/admin/marketplace/MarketplacePage.tsx`
  - Backend: no `coming_soon_modules` table or `/api/coming-soon` / `/api/admin/coming-soon` controller currently exists.
- **What Is Wrong / Gap:**
  - `IntegrationsPage.tsx:7-12` hardcodes a static `INTEGRATIONS` array (`MCOM Rewards`, `MCOM Mall`, `MCOM Expo`, `MCOM Global Pay`), completely missing **MCOMSpin**, **FundOrDonate**, and **247GBS Audit**, and providing zero Admin configurability (`isVisible`, `badgeText`, `customMessage`, `targetAudiences`, `ctaLabel`).
  - No architectural extension boundaries exist to bind placeholder UI cards cleanly to future external sync hooks without rebuilding external engines inside MCOMVCard.
- **Why It Matters:** The blueprint requires exactly 5 ecosystem placeholders—**MCOM Rewards / 247GBS Rewards**, **MCOMMall Cashback**, **MCOMSpin**, **FundOrDonate**, and **247GBS Audit**—controllable by Admin without implementing external rewards/gamification/audit engines locally.
- **How to Fix (Actionable Instructions):**
  1. Create `coming_soon_modules` table + `ComingSoonModule` entity (`key`, `title`, `badge_text`, `custom_message`, `cta_label`, `is_visible`, `target_audiences`, `sort_order`, `updated_by_admin_id`, `updated_at`) and seed all 5 modules:
     - `mcom_rewards` (`MCOM Rewards / 247GBS Rewards` → `RewardBalance` sync hook)
     - `mcommall_cashback` (`MCOMMall Cashback` → `CashbackAccount` sync hook)
     - `mcom_spin` (`MCOMSpin Gamification` → spin reward campaign trigger boundary)
     - `fund_or_donate` (`FundOrDonate` → charity pledge hook)
     - `audit_247gbs` (`247GBS Business Audit` → business audit score hook)
  2. Expose `GET /api/coming-soon` (public/authenticated filtered by audience & `isVisible`) and `GET/PATCH /api/admin/coming-soon` (`@Roles('ADMIN')`).
  3. Implement `/admin/integrations/coming-soon` and render dynamic Coming Soon cards on Consumer Wallet/VCard, Business Integrations/Dashboard, and Admin Integrations.

---

### 2.3 INTEGRATION READY — Preserved Ecosystem Boundaries

- **Where to Look:**
  - `apps/api/src/modules/mcom/mcom.controller.ts` (`@Controller('v1/auth/sso')` → `/api/v1/auth/sso/*`)
  - `apps/api/src/modules/mcom/direct-handshake.controller.ts` (`@Controller('v1/auth/sso-login')` → `/api/v1/auth/sso-login`)
  - `apps/api/src/modules/mcom/webhooks/mcom-webhook.controller.ts` (`@Controller('v1/mcom/webhook')` → `/api/v1/mcom/webhook`)
  - `apps/api/src/modules/mcom/service-mesh.controller.ts` (`@Controller('v1/service')` → `/api/v1/service/*`)
  - `apps/api/src/modules/mcom/wallet/mcom-wallet.service.ts`, `apps/api/src/modules/mcom/pay/mcom-pay.service.ts`, `apps/api/src/modules/mcom/packages/mcom-packages.controller.ts`
  - `apps/api/src/modules/system-plans/system-plans.controller.ts` (`VCARD_PLAN_SCHEMA`)
- **What Is Wrong / Gap:**
  1. Integration routes are implemented, **but** Admin visibility routes (`/admin/integrations/connected`, `/admin/integration-activity`) are missing from `App.tsx` and lack live queries against `mcom_webhook_events` and `users.mcom_user_id`.
  2. Security defects affect the integration boundary: `mcom-crypto.util.ts:11` uses a hardcoded `'mcom-default-dev-key'` fallback; `DirectHandshakeController` omits `algorithms: ['HS256']`; `McomController.safeReturnPath` omits backslash `/\evil.com` validation; `SystemApiKeyGuard` uses non-constant-time `!==`; `McomWebhookService` runs dedupe/apply/insert non-transactionally (`SEC-21`, `SEC-22`).
- **Why It Matters:** Preserving exact `/api/v1/*` route contracts ensures zero breakage with MCOM Solutions Central Hub while closing cryptographic, redirect, and replay gaps.
- **How to Fix (Actionable Instructions):**
  1. Preserve all `/api/v1/auth/sso/*`, `/api/v1/auth/sso-login`, `/api/v1/mcom/webhook`, `/api/v1/service/*`, and `VCARD_PLAN_SCHEMA` (`maxVCards`) contracts intact.
  2. Fix the security defects listed in `SEC-21` and `SEC-22`.
  3. Wire `/admin/integrations/connected` and `/admin/integration-activity` to live `mcom_webhook_events` and MCOM-linked user/package metadata.

---

## 3. Non-Seed Hardcoded & Mocked Runtime Data Inventory

### 3.1 Legitimate Seed Scripts (Keep & Fix)

| File | Classification | Current Issue / Required Fix |
| --- | --- | --- |
| `apps/api/src/scripts/seed.ts` | **Legitimate DB Seed (Keep & Fix)** | 1) `DEFAULT_ROLES` (lines `14–19`) omits `CUSTOMER`, risking missing role on fresh DBs.<br>2) `BUSINESS_PLANS` (lines `36–80`) uses `maxVCards` (canonical — **preserve**), but omits `maxBusinessCards`, `maxFriendsFamily`, `share`, `exchange`, `redeem`, `dynamicQr`, `eCards`.<br>3) Needs default `MembershipTier` + `ProgressionRule` rows and default `ComingSoonModule` rows (`mcom_rewards`, `mcommall_cashback`, `mcom_spin`, `fund_or_donate`, `audit_247gbs`). |
| `apps/api/src/migrations/1712000000046-SeedAdminAccount.ts` | **Legitimate Seed Migration (Keep & Fix)** | Lines `23–29` use `ON CONFLICT ("email") DO UPDATE SET "password_hash" = EXCLUDED."password_hash"...`, which silently **resets rotated production admin credentials** whenever migrations re-run or verify. Change to `ON CONFLICT ("email") DO NOTHING`. |

### 3.2 Non-Seed Mock & `localStorage` Stores (`apps/web/src/services/`)

All files below store runtime business logic, pricing, templates, protection PINs, or catalog items in memory / `localStorage` / hardcoded arrays instead of PostgreSQL APIs:

| File | Current Mechanism | Impact / Gap | Required Action |
| --- | --- | --- | --- |
| `apps/web/src/services/mockData.ts` | 67 KB static mock datasets (`mockUsers`, mock businesses, mock transactions, etc.) | Masks missing API wiring; violates R3 | **Delete** and migrate any residual TypeScript types to `apps/web/src/types/`. |
| `apps/web/src/services/consumerPricingStore.ts` | `localStorage` + hardcoded consumer pricing/tier matrix | Conflicts with `membership_tiers` & allows direct consumer pricing illusion | **Delete**; read consumer levels & progression from `/api/admin/memberships/tiers` and `/api/consumer/progression`. |
| `apps/web/src/services/membershipPricingStore.ts` | `localStorage` + hardcoded `Bronze`/`Silver`/`Gold`/`Platinum` pricing | Conflicts with `plans` (`AdminPlansController`) | **Delete**; read business plans from `/api/plans` and `/api/admin/plans`. |
| `apps/web/src/services/consumerMembership.ts` | Hardcoded `FAMILY_CARDS_BY_LEVEL`, `FRIEND_CARDS_BY_LEVEL` | Bypasses Admin-configured `MembershipTier` limits | **Delete**; consume live entitlements from `/api/consumer/profile` and `/api/consumer/progression`. |
| `apps/web/src/services/businessStore.ts` | 18 KB local mock business store | Duplicates `businessApi.ts` with fake local mutations | **Delete**; route exclusively through unified `api.ts` / `businessApi.ts`. |
| `apps/web/src/services/cardProtection.ts` | In-memory `Map` + plain client-side passcode check (`verify`) | Protection state resets on reload and exposes passcode verification client-side (`SEC-02`) | Replace with `/api/cards/:id/access` and server-side `POST /api/cards/public/:slug/unlock`. |
| `apps/web/src/services/cardTemplateStore.ts` | `localStorage` working copy + `Math.random()` UID generation | Templates edited in browser never sync across Admin/devices | Persist via `/api/admin/templates` and `/api/templates`; use `crypto.randomUUID()`. |
| `apps/web/src/services/vcardTemplateStore.ts`, `vcardTemplateCatalogue.ts`, `vcardTemplateActions.ts` | `localStorage` template catalogue & actions | Desynchronized from PostgreSQL `templates` / `template_fields` | Replace with `vcardTemplateApi.ts` calls against backend endpoints. |
| `apps/web/src/services/qrCustomizerStore.ts` | `localStorage` QR style presets | Admin QR customizations lost across sessions | Persist QR design settings via `/api/admin/settings` or `/api/qr-codes`. |
| `apps/web/src/services/participatingBusinesses.ts` | `localStorage` `FEATURED_KEY` + mock fallback mapping | Featured business badges only visible in creator's browser | Add `is_featured` on `businesses` table; fetch from `/api/businesses/public`. |
| `apps/web/src/services/businessVCardEditorStore.ts`, `businessCardEditorStore.ts` | `localStorage` keys (`CONTROLS_KEY`, `APPOINTMENT_KEY`, `STORAGE_KEY`, `CENTRE_EDIT_KEY`, `PROTECTION_KEY`) + `mockBusinessProfile` | Business VCard/Card edits save locally and diverge from `/api/cards/:id/sections` | Retain pure schema metadata (`BIZ_SECTIONS`, `BIZ_CARD_SECTIONS`) ONLY; remove all `localStorage` & `mockBusinessProfile` fallbacks. |
| `apps/web/src/services/catalogStore.ts`, `seasonalConfig.ts` | `localStorage` sectors/seasons defaults + `Math.random()` IDs | Admin sector/season edits fail to persist across browsers | Wire directly to `/api/sectors`, `/api/seasons`, `/api/admin/settings`. |
| `apps/web/src/services/onboardingStore.ts`, `consumerSetupStore.ts`, `consumerWishlist.ts` | `localStorage` onboarding, setup, and wishlist state | Lost on device switch; bypasses backend persistence | Replace with `/api/consumer/setup`, `/api/wishlists`, `/api/plans` state. |
| `apps/web/src/services/landingConfig.ts`, `landingSlides.ts`, `featuresConfig.ts`, `contentEmbeds.ts` | `localStorage` CMS/sliders/features/embeds + `Math.random()` IDs | Public landing CMS edits only exist in Admin's browser | Persist via `/api/admin/front-cms` / `/api/front-cms` backend endpoints. |

### 3.3 Hardcoded Static Arrays, `Math.random()`, `setTimeout` Fakes & Backend Stubs

#### Frontend Pages & Components (`apps/web/src/`)
- `apps/web/src/pages/admin/vcard-management/businessVCardData.ts` & `consumerVCardData.ts`: Large static demo VCard datasets. **Fix:** Delete both files; query `/api/admin/vcards`.
- `apps/web/src/pages/admin/analytics/AnalyticsPage.tsx`: Static `MONTHLY`, `DEVICES`, and metric arrays. **Fix:** Wire to `GET /api/admin/dashboard` / analytics API.
- `apps/web/src/pages/admin/card-management/CardActivityPage.tsx` & `CardManagementDashboardPage.tsx`: Static `LIVE_FEED`, `TIMELINE_EVENTS`, `BUSINESSES` arrays. **Fix:** Wire to `/api/admin/activity-logs` and `/api/admin/cards`.
- `apps/web/src/pages/admin/qr-management/**` (`DynamicQRCodesPage.tsx` `QRS` array, `QRDashboardPage.tsx`, `QRRoutingRulesPage.tsx`, `QRAnalyticsPage.tsx`, `QRCampaignsPage.tsx`, `QRAssetsDownloadsPage.tsx`, `QRActivityPage.tsx`, `QRDesignSystemPage.tsx`): Hardcoded QR lists and metrics. **Fix:** Wire to `/api/admin/qr-codes` & `/api/qr-codes`.
- `apps/web/src/pages/admin/membership/*` (`BusinessMembershipsPage.tsx` `MEMBERSHIPS`, `ConsumerMembershipsPage.tsx` `CONSUMERS`, `EntitlementsPage.tsx`, `UpgradesDowngradesPage.tsx`, `PromotionsPage.tsx`): Hardcoded member lists and rules. **Fix:** Wire to `/api/admin/memberships`, `/api/admin/plans`, `/api/admin/progression-rules`.
- `apps/web/src/pages/admin/businesses/BusinessProfilePage.tsx`: Uses `Math.random()` and static `planMap`. **Fix:** Load real business profile, plans, cards, and activity from `/api/admin/businesses/:id`.
- `apps/web/src/pages/admin/consumers/ConsumerProfilePage.tsx`: Uses static fallback data. **Fix:** Load real consumer profile, subcards, eCards, and progression from `/api/admin/consumers/:id` (or `/api/admin/users/:id`).
- `apps/web/src/components/consumer/vcard/VCardActionModal.tsx:50-54`: `generateCode()` uses `Math.random()` for fake `MCOM-*` codes. **Fix:** Use real `/api/exchanges/initiate` and `/api/redeem/*` APIs.
- `apps/web/src/pages/business/ReportsPage.tsx:130`: Fake export button (`setTimeout` toggle). **Fix:** Generate and download real CSV/JSON Blob from report data.
- `apps/web/src/pages/business/IntegrationsPage.tsx:7-12`: Hardcoded `INTEGRATIONS` array. **Fix:** Fetch from `GET /api/coming-soon`.
- `apps/web/src/pages/business/VCardDetailPage.tsx:21-27,87,110,114`: Hardcoded `getSeason()` (`'Spring 2026'`), `Number(id)`, `parseInt(..., 16)`, and `localStorage` protection/centre controls. **Fix:** Use live `GET /api/seasons`, real UUID `id`, and API centre controls/access.
- `apps/web/src/pages/public/BusinessPublicProfilePage.tsx:18-41,66-93`: `PseudoQR`, `Number(id)` UUID bug, `setTimeout(900)` fake connect. **Fix:** Real UUID/slug lookup + real `qrcode` + real issuance/claim API.
- `apps/web/src/pages/consumer/ConsumerSettingsPage.tsx`: Stores notification preferences in `localStorage`. **Fix:** Persist via `PATCH /api/profile/settings`.

#### Backend Modules (`apps/api/src/modules/`)
- `apps/api/src/modules/businesses/businesses.service.ts:98-145`: Hardcoded `PLAN_LIMIT_MATRIX` bypasses DB `plans` / `CapabilitiesService`. **Fix:** Delegate to `CapabilitiesService.resolveForUser`.
- `apps/api/src/modules/consumer/consumer.service.ts:474-478`: `loadWallet()` hardcodes `giftCards: 0, coupons: 0, locked: 0`. **Fix:** Query real gift card / eCard / coupon / locked subcard allocation totals from PostgreSQL.
- `apps/api/src/modules/profile/profile.service.ts:99,101,111-112`: `getUsageStats()` counts `CONSUMER_VCARD` and `CONSUMER_STORE_CARD` globally across ALL users (missing `ownerId: userId` filter!) and hardcodes `familyAllocations = 0`, `friendAllocations = 0`. **Fix:** Filter by `ownerId: userId` and aggregate real `FAMILY` vs `FRIEND` `child_cards` rows.
- `apps/api/src/modules/admin/admin-roles.controller.ts:185`: `GET /admin/roles/:id/permissions` hardcodes `return ApiResponse.success({ permissions: [] }, ...)`, and `CreateRoleBodyDto`/`UpdateRoleBodyDto` accept `permissions?: string[]` and silently discard them. **Fix:** Persist and return role permissions on `roles` or remove unused DTO field / wire `permissions` JSONB column.
- `apps/api/src/modules/admin/admin.controller.ts` & `apps/api/src/modules/dashboard/dashboard.service.ts`: Audit any zeroed fallback metrics (`avgRating: 0`, etc.) when no business exists and ensure Admin dashboard aggregates include real eCards, dynamic QR scans, subcard unlock counts, and progression events.

---

## 4. Security Vulnerabilities, Bugs & Code Quality Findings (`SEC-01` – `SEC-22`)

| ID | Severity | Where to Look | What Is Wrong / Gap | Why It Matters | How to Fix |
| --- | --- | --- | --- | --- | --- |
| **SEC-01** | **CRITICAL** | `apps/api/src/modules/cards/cards.controller.ts` (`findOne`, `findResolved`, `findBySlug`, `getProfile`, `getCustomization`, `listSocialLinks`, `getAccess`, `getCardStats`, `getCardActivity`, `listSections`, `listCentreControls`, `getStoreData`) | Authenticated IDOR: any logged-in user can read any other user's private card details, stats, activity, access settings, and store data by passing their card UUID or slug. | Exposes private business/consumer card internals and access config across tenants. | Enforce `cardsService.findOwnedOrAdmin(id, user)` on all owner-private endpoints; keep public sharing strictly on `CardsPublicController`. |
| **SEC-02** | **CRITICAL** | `apps/api/src/modules/cards/cards-public.controller.ts:26-32`, `apps/api/src/modules/cards/dto/card-response.dto.ts`, `apps/web/src/components/public/ProtectedCardGate.tsx`, `apps/web/src/services/cardProtection.ts` | Unauthenticated PII leak + client-only passcode gate: `GET /cards/public/:slug/resolved` returns `owner.email` publicly and sends ALL protected sections in the JSON payload even when `card.access.isEnabled === true`. | Anyone can read owner emails and protected wallet/offers/services data via DevTools/curl without entering the 6-digit PIN. | Create `PublicCardResponseDto` omitting `owner.email`; strip protected sections server-side when `access.isEnabled` (or expired); add `POST /api/cards/public/:slug/unlock` verifying against `CardAccess.passwordHash` (`bcrypt`) and returning protected sections + short-lived unlock token. Preserve `/c/:slug` QR target. |
| **SEC-03** | **CRITICAL** | `apps/api/src/modules/vouchers/vouchers.controller.ts:33-120`, `apps/api/src/modules/vouchers/vouchers.service.ts` | Missing RBAC/ownership on voucher create/list/get/cancel + non-transactional `claimVoucher`/`redeemVoucher` double-spend race condition. | Any authenticated user can create/read/cancel arbitrary vouchers and concurrently redeem the same voucher balance multiple times. | Restrict create/cancel/admin-list to `ADMIN` or issuing `BUSINESS_OWNER`; scope consumer `GET` to owned/assigned vouchers; wrap claim & redeem in DB transaction with `SELECT ... FOR UPDATE`, `idempotencyKey`, expiry/minSpend, and allowlist checks. |
| **SEC-04** | **HIGH** | `apps/api/src/modules/users/users.controller.ts:31-99` | IDOR on `GET /users/:id/family-cards` and `GET /users/:id/share-content` (no check that `:id === user.id || isAdmin`); `GET /users/by-email/:email` returns `status` and `created_at` unnecessarily. | Any `CUSTOMER` can enumerate another customer's family relationships, wallet allocations, and shared content. | Enforce `if (id !== user.id && !isAdmin) throw new ForbiddenException()`; minimize `UserBasicResponseDto` fields on `by-email`. |
| **SEC-05** | **HIGH** | `apps/api/src/modules/admin/admin-settings.controller.ts:55-117` | Plaintext secrets (`mail_password`/`smtp_pass`, `stripe_secret`, `paypal_secret`, etc.) returned in `GET /admin/settings/*`; `PATCH` accepts arbitrary `Record<string, unknown>` mass assignment. | Leaks third-party API secrets to browser clients/logs and allows arbitrary setting key injection. | Mask secrets on `GET` (`'••••'` + `isConfigured` boolean); on `PATCH` skip masked placeholders and validate keys against strict per-group allowlisted DTOs. |
| **SEC-06** | **HIGH** | `apps/api/src/modules/child-cards/child-cards.service.ts:19-137` | 1) Lines `105–114` mutate the child's global `User` profile (`firstName`, `lastName`, `phone`) from parent subcard edits.<br>2) `create()` does not enforce `MembershipTier` `familyCardLimit`/`friendCardLimit`.<br>3) No `isLocked` enforcement or atomic `walletAllocation` transaction. | Parent can overwrite another user's identity, bypass tier subcard quotas, and race wallet allocations or change Family/Friend post-lock. | Stop mutating `User` record from `ChildCardsService.update`; enforce tier limits in `create`; enforce `isLocked` (`403 Forbidden`); run `lock` and `unlock-decision` inside DB transactions with `SELECT ... FOR UPDATE`. |
| **SEC-07** | **HIGH** | `apps/api/src/modules/cards/cards.service.ts:121-151` & `upsertSections` | 1) `POST /api/cards` allows consumers to create `CONSUMER_VCARD` / `CONSUMER_STORE_CARD` directly without business/campaign/loyalty/admin issuance.<br>2) `upsertSections` ignores `face` (`'front' | 'back'`). | Breaks the consumer acquisition blueprint rule and corrupts 2-sided short business card sections. | Enforce consumer acquisition checks at controller/context level; add `face` column to `card_sections` and match on `{ cardId, face, schemaId }`. |
| **SEC-08** | **MEDIUM** | `apps/web/src/services/businessApi.ts:1-15` | Instantiates a separate `axios.create({ baseURL: '/api' })` missing `VITE_API_URL` and `attach401Retry` token refresh logic. | Business API calls break in non-proxied deployments and silently log out on expired access tokens instead of refreshing. | Replace standalone Axios client in `businessApi.ts` with shared `api` from `apps/web/src/services/api.ts`. |
| **SEC-09** | **MEDIUM** | `ConsumerSideNav.tsx:72`, `AdminSidebar.tsx`, `ReportsPage.tsx:130` | Dead Consumer `Log out` button (no `onClick`); `13` dead Admin sidebar routes missing from `App.tsx`; fake export button in `ReportsPage.tsx`. | Users cannot log out from consumer sidebar, Admin clicks lead to blank routes, and Business export produces no file. | Wire `logout()`, register all `AdminSidebar` routes in `routes/adminRoutes.tsx`, and implement real CSV Blob download in `ReportsPage.tsx`. |
| **SEC-10** | **MEDIUM** | `apps/api/src/modules/media/media.controller.ts`, `media.service.ts`, `apps/api/src/main.ts` | File upload lacks MIME allowlist and magic-byte verification (allowing `.html` / `.svg` uploads served under `/media/uploads`). | Stored XSS via uploaded SVG/HTML opened directly in the same origin. | Allowlist `image/jpeg`, `image/png`, `image/webp`, `application/pdf`; validate file magic bytes server-side; serve uploads with `X-Content-Type-Options: nosniff`. |
| **SEC-11** | **CRITICAL** | `apps/api/src/modules/memberships/memberships.controller.ts:313-408` | `POST /memberships`, `PATCH /memberships/:id`, and `DELETE /memberships/:id` have **no `@Roles('ADMIN')` guard** and no payment verification. | **Any authenticated user can self-assign `Platinum` membership or extend `expires_at` indefinitely for free.** | Lock `POST/PATCH/DELETE /memberships*` to `@Roles('ADMIN')` (or internal verified service grants); keep `GET /memberships` owner-scoped read-only. |
| **SEC-12** | **CRITICAL** | `apps/api/src/modules/finance/wallet.controller.ts:93-111`, `rewards.controller.ts:90-108`, `cashback.controller.ts:34-128,189-207`, `wallet.service.ts` | `POST /wallet/transactions`, `POST /rewards/transactions`, and `POST /cashback/transactions` let any user self-credit (`CREDIT`/`EARN`/`ADJUST`, e.g. `amount: 999999`); `POST/PATCH/DELETE /cashback/rules` allow *"Any authenticated user can manage rules"* with zero `@Roles('ADMIN')` guard. | **Complete financial integrity bypass** — any user can mint unlimited wallet balance, reward points, and cashback or rewrite platform cashback rules. | Lock `/cashback/rules` writes to `@Roles('ADMIN')`; lock arbitrary ledger `CREDIT`/`EARN`/`ADJUST` to `@Roles('ADMIN')`/internal services; use `SELECT ... FOR UPDATE` + idempotency keys on `WalletService` transfers/allocations. |
| **SEC-13** | **HIGH** | `apps/api/src/modules/finance/catalog.controller.ts:31-133`, `apps/api/src/app.module.ts:82,102-103` | `FinanceModule` is imported before `GiftCardsModule` and `CashbackProgramsModule`, causing `CatalogController` to shadow `/gift-cards*` and `/cashback-programs*` **without `CapabilityGuard`**. | Plan capability gates (`@RequireCapability('giftCards')` / `'cashbackPrograms'`) are completely bypassed at runtime. | Remove `CatalogController` (or its shadowed routes) from `FinanceModule` so `GiftCardsController` and `CashbackProgramsController` handle those routes exclusively. |
| **SEC-14** | **HIGH** | `apps/api/src/modules/capabilities/capabilities.service.ts:182-185` | `assertFeature()` runs `if (!resolved.allowed) return resolved` (failing open when `NO_ACTIVE_PLAN`), whereas `assertQuota()` (line `214`) throws `ForbiddenException`. | Users without an active plan can call `@RequireCapability`-protected endpoints (`WalletController`, `QrCodesController`, `GiftCardsController`, etc.). | Make `assertFeature()` throw `ForbiddenException` when `!resolved.allowed` (matching `assertQuota()`), verifying no legitimate non-plan consumer/admin caller hits a `@RequireCapability` route. |
| **SEC-15** | **HIGH** | `apps/api/src/modules/auth/jwt.strategy.ts:18-27`, `apps/api/src/modules/auth/auth.service.ts:278-329` | 1) `JwtStrategy.validate` trusts `payload.roles` embedded in the JWT instead of querying current DB roles.<br>2) Password reset JWTs are not rejected in `JwtStrategy` (`type === 'password_reset'`) and are not invalidated after single use in `resetPassword`. | Revoking an `ADMIN` or `BUSINESS_OWNER` role leaves existing JWTs privileged until expiry; password-reset JWTs can be replayed repeatedly or used as bearer tokens. | Resolve fresh roles via `RolesService.getRoleNamesForUser(user.id)` in `JwtStrategy.validate`; reject `payload.type === 'password_reset'` in `JwtStrategy`; record and consume single-use reset tokens in `verification_codes` inside `AuthService.resetPassword`. |
| **SEC-16** | **HIGH** | `apps/api/src/modules/admin/admin-impersonation.controller.ts:67-103`, `admin-users.controller.ts:594-637`, `auth/auth.service.ts:187-202` | `AdminImpersonationController` allows impersonating inactive or `ADMIN` users, logs no `ActivityLog`, and `POST /admin/impersonate/stop` is a no-op stub; `AdminUsersController` bypasses `AuthService.impersonate` (no refresh token, no `impersonated_by` claim). | Unaudited admin privilege escalation/lateral movement and inability to revoke impersonation sessions. | Consolidate through `AuthService.impersonate`, forbid `ADMIN` targets & require `status === 'active'`, add `impersonated_by` claim, revoke token on `stop`, and write `ActivityLog` on start/stop (preserving `admin-impersonation.controller.spec.ts`). |
| **SEC-17** | **CRITICAL** | `apps/api/src/modules/activity/activity.service.ts:46,63`, `coupon-codes/coupon-codes.service.ts:35`, `newsletter/newsletter.service.ts:38` | `.orderBy(\`log.${sort}\`, order)`, `.orderBy(\`c.${sort}\`, order)` interpolate unsanitized client `sort` and raw `order` query strings directly into TypeORM QueryBuilder (`activity.service.ts:46` also defaults `sort = 'created_at'` on entity alias `log` whose property is `createdAt`). | **SQL Injection / QueryBuilder 500 crashes** on Admin activity, coupon, and newsletter listing endpoints. | Add strict `sortMap` allowlists mapping allowed API keys to entity properties and normalize `order === 'ASC' ? 'ASC' : 'DESC'` in all three services. |
| **SEC-18** | **HIGH** | `apps/api/src/modules/admin/admin-users.controller.ts:212`, `apps/api/src/modules/admin/admins.service.ts:40,46` | `AdminUsersController` maps `name: 'u.name'` (non-existent property); `AdminsService` uses snake_case DB column names (`u.first_name`, `u.last_name`, `u.created_at`) instead of entity properties (`u.firstName`, `u.lastName`, `u.createdAt`). | Guaranteed **HTTP 500 crashes** when sorting users by name or calling `GET /api/admin/admins`. | Map `name` to `'u.firstName'` in `AdminUsersController` and update `AdminsService` QueryBuilder to `'u.firstName'`, `'u.lastName'`, `'u.createdAt'`. |
| **SEC-19** | **HIGH** | `apps/api/src/modules/contact/contact.service.ts:29-37`, `consumer/consumer.service.ts:1261`, `mail/mail.service.ts:92-135` | Unescaped user-controlled `name`, `email`, `subject`, `message`, and `inviterName` interpolated directly into HTML email bodies. | HTML/phishing injection inside transactional and contact emails sent from the platform domain. | Add a shared `escapeHtml()` utility in `apps/api/src/modules/mail/` and escape every user-supplied value before HTML interpolation. |
| **SEC-20** | **HIGH** | `apps/web/src/components/landing/ContentEmbeds.tsx:54` | `<iframe src={...} srcDoc={embed.html} sandbox="allow-scripts allow-same-origin allow-forms allow-popups" />` combines `allow-scripts` with `allow-same-origin` on `srcDoc`. | Complete sandbox escape — embedded HTML/JS executes in the host origin and can read `localStorage`/tokens and hijack `window.parent`. | Remove `allow-same-origin` on `srcDoc` embeds (`sandbox="allow-scripts allow-forms allow-popups"`) and allowlist only `https:`/`http:` URLs for `embed.url`. |
| **SEC-21** | **HIGH** | `apps/web/src/pages/auth/AuthCallbackPage.tsx:44-46,106-114`, `apps/api/src/modules/mcom/mcom.controller.ts:58-62` | `mcom.controller.ts` `safeReturnPath` checks `!path.startsWith('/') || path.startsWith('//')` but allows `/\evil.com` (backslash open redirect); `AuthCallbackPage.tsx` calls `navigate(returnTo)` unvalidated and renders `<a href={upgradeUrl}>` directly from API error payload. | Open redirect and `javascript:` URI XSS vector during OAuth callback/upgrade error handling. | Enforce `/^\/(?![/\\])/` on `returnTo` in both `mcom.controller.ts` and `AuthCallbackPage.tsx`; allowlist `https:`/`http:` protocols for `upgradeUrl`. |
| **SEC-22** | **HIGH** | 1) `BusinessPublicProfilePage.tsx:66-72`, `VCardDetailPage.tsx:87,110,114`<br>2) `businesses.controller.ts:100,120`<br>3) `cards-public.controller.ts`, `auth.controller.ts`<br>4) `mcom-crypto.util.ts:11`<br>5) `system-api-key.guard.ts:28`<br>6) `direct-handshake.controller.ts:48`<br>7) `wishlists.controller.ts:77,233`<br>8) `events.service.ts:388-389`, `campaigns.service.ts:255-260`<br>9) `mcom-webhook.service.ts:61-73` | 1) Frontend parses UUID `:id` with `Number(id)` / `parseInt` (breaks all UUID profile/detail views).<br>2) `GET /businesses/:id` & `by-slug/:slug` lack ownership/public-DTO filtering.<br>3) Missing strict `@Throttle` on `/cards/public/:slug/unlock` and auth endpoints (`/login`, `/register`, `/forgot-password`, `/reset-password`).<br>4) `mcom-crypto.util.ts` hardcodes `'mcom-default-dev-key'` fallback.<br>5) `SystemApiKeyGuard` uses non-constant-time `!==`.<br>6) `DirectHandshakeController` calls `jwt.verify` without `algorithms: ['HS256']`.<br>7) `WishlistsController` declares `wishlists/:id` (line 77) before `wishlists/shared-with-me` (line 233), causing `ParseUUIDPipe` 400 on `shared-with-me`.<br>8) `EventsService.register` & `CampaignsService.redeemCoupon` lack `SELECT ... FOR UPDATE`/atomic updates (oversell/over-redeem race); `EventsService` accesses private `(cardsService as any).cardsRepo`.<br>9) `McomWebhookService` runs dedupe check, `applyEvent`, and `insert` outside a transaction. | Breaks business/VCard detail pages, leaks private business records, allows 6-digit PIN brute-force, weakens crypto/key verification, breaks `wishlists/shared-with-me`, and permits capacity/coupon/webhook race conditions. | Fix UUID parsing in frontend pages; add ownership/public-safe DTO on `BusinessesController`; add `@Throttle({ default: { ttl: 60000, limit: 5 } })` on PIN unlock & auth endpoints; fail fast in `mcom-crypto.util.ts`; use `crypto.timingSafeEqual` in `SystemApiKeyGuard`; pass `algorithms: ['HS256']` in `DirectHandshakeController`; move `shared-with-me` above `:id` in `WishlistsController`; use pessimistic/atomic updates + clean `Card` repo injection in `EventsService` & `CampaignsService`; wrap `McomWebhookService.process` in a DB transaction catching unique-constraint conflicts. |

---

## 5. Typography, Font Sizing, Contrast, Layout & UX Findings

### 5.1 Sub-12px Font-Size Epidemic (Outside Explicit Print Components)
- **Where to Look:**
  - `apps/web/src/index.css` (lines `354–400` only bump fonts inside `.admin-app`; lines `405–556` define `#print-root` rules)
  - Across `apps/web/src/pages/**` and `apps/web/src/components/**` (e.g., `ConsumerVCard.tsx:87,90,115`, `ConsumerSideNav.tsx:69`, `BusinessSidebar.tsx:67,98,109`, `ReportsPage.tsx:77,79`, `VCardDetailPage.tsx:37,39-40`, `BusinessPublicProfilePage.tsx:38,47,165,172,220,225,227,232,236,295,299,303,307`, `SharedCardView.tsx:80`, `ProtectedCardGate.tsx:53`, `AuthCallbackPage.tsx:104,113`).
- **What Is Wrong / Gap:**
  - Automated scan of `apps/web/src` found **`4,148` total occurrences** of sub-12px Tailwind classes (`text-[6px]`: `10`, `text-[7px]`: `45`, `text-[8px]`: `145`, `text-[9px]`: `1,019`, `text-[10px]`: `2,340`, `text-[11px]`: `589`)—of which **`4,085` occurrences are outside print preview components** (`~3,952`+ baseline estimate).
  - `index.css:354-400` only patches `.admin-app`, leaving Consumer, Business, Onboarding, Landing, and Public VCard pages with near-illegible 8px–11px body/badge/metadata text.
- **Why It Matters:** Sub-12px UI text fails readability and mobile accessibility guidelines and degrades first-time user comprehension across every non-print screen.
- **How to Fix (Actionable Instructions):**
  - Replace every `text-[6px]`–`text-[11px]` class across `apps/web/src/pages/**` and `apps/web/src/components/**` with `text-xs` (`12px` / `0.75rem`) or larger, and establish clean global >=12px typography rules in `apps/web/src/index.css`.
  - **CRITICAL PRINT EXCLUSION:** **Do NOT alter** font sizes or layout dimensions inside `apps/web/src/components/admin/CardPreview.tsx`, `apps/web/src/components/print/**` (`PrintArea.tsx`, `CardPrintSheet.tsx`, `VCardPrintSheet.tsx`), or `#print-root` rules in `apps/web/src/index.css` so `e2e/print.spec.ts` (`85×55mm` / `321×208px`) stays pixel-exact.

### 5.2 Contrast, Color & Accessibility Defects
- **Where to Look:**
  - `apps/web/src/pages/consumer/ConsumerHomePage.tsx:98`
  - `apps/web/src/components/consumer/ConsumerVCard.tsx:22-24`
  - `apps/web/src/index.css:37-79`
  - Interactive `<div>` rows & toggles across `apps/web/src/pages/admin/**`, `apps/web/src/pages/business/**`, `apps/web/src/pages/consumer/**`
- **What Is Wrong / Gap:**
  1. `ConsumerHomePage.tsx:98` renders the Bronze membership badge with `bg-orange-200/25 text-orange-50` **directly on a white `bg-white` card**—near-invisible light-cream text on white!
  2. `ConsumerVCard.tsx:22-24` uses `text-amber-100` / `text-orange-50` over light-amber gradients, and secondary labels across several cards use `text-gray-400` on light surfaces or `text-gray-600` on dark cards.
  3. Several clickable cards/rows use `<div>` without `button` semantics or `role="switch"` / `aria-checked` / `aria-label` attributes.
- **Why It Matters:** Fails WCAG 2.1 AA contrast (`>= 4.5:1` normal text) and keyboard/screen-reader usability.
- **How to Fix (Actionable Instructions):**
  1. On light surfaces (`ConsumerHomePage.tsx:98` etc.), use `bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200`; on dark VCard gradients (`ConsumerVCard.tsx`), use `bg-amber-950/40 text-white border-white/40`.
  2. Ensure muted/secondary labels use `text-gray-600 dark:text-gray-300`.
  3. Convert clickable `<div>` action rows to native `<button>` elements and add `role="switch"` + `aria-checked` on toggle controls while keeping `e2e/a11y.spec.ts` (`main` landmark, canonical titles) green.

### 5.3 Dead Links, Mobile Overflow & UX Friction
- **Where to Look:**
  - Dead `/register` links: `BusinessPublicProfilePage.tsx:248`, `FindBusinessPage.tsx:449`, `PreviewModal.tsx:202`, `BusinessFeaturesPage.tsx:135`, `FeaturesHubPage.tsx:133`, `McomVCardBusinessPage.tsx:36`
  - Dead `/vcard/:slug` link: `apps/web/src/components/common/VCardPreviewModal.tsx:185`
  - Dead Admin links: `AdminSidebar.tsx` (`13` missing `/admin/*` routes)
  - Dead Consumer `Log out`: `ConsumerSideNav.tsx:72`
  - Wide tables in `apps/web/src/pages/admin/**` and `apps/web/src/pages/business/**`
- **What Is Wrong / Gap:**
  - `/register` and `/vcard/:slug` are not registered in `App.tsx` (consumers/visitors hit blank routes); 13 Admin sidebar items hit blank routes; Consumer `Log out` does nothing; Admin/Business data tables lack `overflow-x-auto` wrappers on `375×812` mobile viewports.
- **Why It Matters:** Broken navigation and horizontal page overflow immediately fail first-time user journeys on desktop and mobile.
- **How to Fix (Actionable Instructions):**
  1. Replace `/register` links with `/sso-login` or `/onboarding/mcom-solutions` (or `/login` for existing accounts) consistent with MCOM Solutions central authentication; fix `VCardPreviewModal.tsx:185` `/vcard/${vcard.url_slug}` → `/c/${vcard.url_slug}`.
  2. Register all 13 Admin routes via `routes/adminRoutes.tsx` and wire `ConsumerSideNav.tsx:72` to `logout()`.
  3. Wrap all wide tables in `overflow-x-auto` and add clear inline helper copy explaining subcard post-confirmation locking, eCard rules, and consumer business-issuance acquisition.

---

## 6. Remediation & Verification Roadmap (Waves 1–6)

| Wave | Milestone(s) | Primary Scope & Owned Deliverables | Verification Gate |
| --- | --- | --- | --- |
| **Wave 0 (Done)** | **M0** | `BLUEPRINT_AUDIT_REPORT.md` (read-only audit; zero code edits). | `git status --short` shows only `?? BLUEPRINT_AUDIT_REPORT.md`. |
| **Wave 1** | **M1** | Fix `1712000000046-SeedAdminAccount.ts` (`DO NOTHING`); create migrations `1712000000061` (Configurable Memberships & Progression), `0062` (Subcard Locking, Acquisition Fields, Card Section `face`, eCard `remaining_balance` & Rules), `0063` (Dynamic QR Scheduling, `shareable_contents`, `contact_exchanges`, `coming_soon_modules`); extend/create entity classes, module `TypeOrmModule.forFeature` wiring, and fix `seed.ts` (`CUSTOMER` role, canonical `maxVCards` + capabilities, default tiers/rules/Coming Soon rows). | `pnpm migrate` on fresh DB, `pnpm seed`, `pnpm build:api`. |
| **Wave 2 (Parallel)** | **M2 \|\| M3** | **`M2`**: Auth/JWT fresh roles & single-use reset (`SEC-15`), `AuthService.impersonate` (`SEC-16`), auth/PIN `@Throttle` (`SEC-22`), `memberships` `@Roles('ADMIN')` (`SEC-11`), `finance` self-credit/rules RBAC + remove `CatalogController` shadowing (`SEC-12`, `SEC-13`), `CapabilitiesService.assertFeature` fail-closed (`SEC-14`), `CardsController` IDOR (`SEC-01`), `PublicCardResponseDto` + server PIN `unlock` (`SEC-02`), `CardsService` acquisition & `face` upsert (`SEC-07`), `ChildCardsService` `FAMILY`/`FRIEND` + lock/unlock request + tier quotas (`SEC-06`), `UsersController` IDOR (`SEC-04`), `BusinessesService` remove `PLAN_LIMIT_MATRIX` + ownership/public DTO (`SEC-22`), `Media` magic-byte validation (`SEC-10`), `Mail`/`Contact` `escapeHtml()` (`SEC-19`), `mcom-crypto.util.ts` & `mcom/*` hardening (`SEC-21`, `SEC-22`).<br>**`M3`**: eCards (`vouchers` RBAC, `SELECT ... FOR UPDATE`, idempotency, rules, `/api/ecards`, `SEC-03`), `GiftCards`, `QrCodes` scheduling/social-share-on-scan (preserving `destination_type`/`destination`), `Shares` (`ShareableContent`, `ContactExchange`, `Redeem`), `Activity`/`CouponCodes`/`Newsletter` `orderBy` allowlists (`SEC-17`), `SystemApiKeyGuard` `timingSafeEqual` (`SEC-22`), `WishlistsController` route order (`SEC-22`), `Events`/`Campaigns` pessimistic locking (`SEC-22`), `Admin` masked settings (`SEC-05`), `AdminsService`/`AdminUsersController` sort crash (`SEC-18`), `AdminImpersonation` audit (`SEC-16`), `AdminSubcardsController`, `AdminComingSoonController`, `AdminQrController`. | `pnpm build:api` and `pnpm --filter api test` pass cleanly. |
| **Wave 3** | **M4** | Fix `businessApi.ts` via shared `api.ts` (`SEC-08`); delete `mockData.ts`, `consumerPricingStore.ts`, `membershipPricingStore.ts`, `consumerMembership.ts`, `businessStore.ts`; migrate all `localStorage`/in-memory stores in `apps/web/src/services/**` to real API calls; extract `apps/web/src/routes/adminRoutes.tsx` and wire into `App.tsx`. | `pnpm build:web` compiles cleanly. |
| **Wave 4 (Parallel)** | **M5 \|\| M6** | **`M5`**: Delete `businessVCardData.ts` & `consumerVCardData.ts`; replace all Admin mock arrays with live `adminService` calls; register all 13 missing Admin routes + Subcard Unlock Queue, Dynamic QR, eCards, Progression Rules, Coming Soon toggles, Audit Logs in `routes/adminRoutes.tsx`.<br>**`M6`**: Wire Consumer `Log out` (`SEC-09`), Business/Consumer 7-item sidebars + deep links (`/c/ecards`, `/c/progress`, `/c/actions`, `/b/ecards`, `/b/catalog`), real Share/Exchange/Redeem in `VCardActionModal.tsx`, real CSV export in `ReportsPage.tsx`, `ComingSoon` placeholders from `/api/coming-soon`, distinct Consumer VCard social-top/wallet/progression/local layout (`ConsumerVCard.tsx`, `SharedCardView.tsx`), server `ProtectedCardGate`, `ContentEmbeds.tsx` sandbox fix (`SEC-20`), `AuthCallbackPage.tsx` open-redirect fix (`SEC-21`), `BusinessPublicProfilePage.tsx` & `VCardDetailPage.tsx` UUID/API fixes (`SEC-22`), fix dead `/register` & `/vcard/:slug` links. | `pnpm build:web` succeeds with zero TypeScript errors. |
| **Wave 5** | **M7** | Replace `4,085` non-print `text-[6px]`–`text-[11px]` classes with `text-xs`+ (strictly excluding `CardPreview.tsx`, `components/print/**`, and `#print-root`); fix Bronze/muted contrast (`ConsumerHomePage.tsx`, `ConsumerVCard.tsx`); wrap wide tables in `overflow-x-auto`; convert clickable `div`s to accessible controls. | Zero non-print computed text < 12px; zero horizontal overflow at `375×812`. |
| **Wave 6** | **M8** | Expand `scripts/check-demo-data.mjs` to `services/` & `pages/admin/`; fix `cards.e2e-spec.ts` & `businesses.e2e-spec.ts` failures; add `e2e/blueprint-flows.spec.ts` covering Admin, Business, Consumer, Public VCard, security gates, Coming Soon, 375×812 mobile layout, and >=12px fonts. | `pnpm build`, `pnpm check:demo`, `pnpm --filter api test`, `pnpm --filter api test:e2e`, `pnpm smoke`, `pnpm test:print`, `pnpm test:a11y`, and `blueprint-flows.spec.ts` all pass with zero console/page/5xx errors. |
