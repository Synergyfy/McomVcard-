# MCOMVCard Core Blueprint — Gap Closure Plan

**Date:** 2026-12-14  
**Source:** MCOMVCard Core Product Blueprint + codebase audit  
**Status:** In progress — Milestones 1 and 2 implemented and tested

### Progress

| Milestone | Status | Notes |
|---|---|---|
| 1. eCard foundation | ✅ Done | Email/open-claim eCards, claim by code/token, claim links, business plan `eCards` / `maxECardsIssued` / `maxECardValue` enforcement, migration 068, API + unit/e2e coverage |
| 2. Counter redemption | ✅ Done | Business verify/confirm by code, idempotent redemption, redemption history endpoint, `/b/ecards` counter UI |
| 3. Admin benefits | ⬜ Next | |
| 4. Catalog/VCard | ⬜ Pending | |
| 5. Navigation/Coming Soon/rewards | ⬜ Pending | |
| 6. QR/public actions | ⬜ Pending | |
| 7. Docs/full E2E | ⬜ Pending | |

#### Milestone 1–2 verification caveats

- Email sending is wired and attempted, but live delivery depends on a verified
  Resend/SMTP domain. The current Resend sandbox rejects non-owner recipients,
  so the claim link/code is verified, not real inbox delivery.
- Claim throttling is configured through the global throttler and a per-route
  decorator; it has not been load-tested specifically for the claim route.
- The counter redemption UI is route-health checked but not yet covered by a
  dedicated click-through browser test.
- Existing live business plans were migrated permissively (`eCards: true`) to
  avoid breaking legacy accounts. Admins must now set the intended limits.

---

## 1. Objective

Close the remaining blueprint gaps without rebuilding what already works and
without pulling future ecosystem engines (MCOM Rewards, Cashback, MCOMSpin,
FundOrDonate, 247GBS Audit) into MCOMVCard.

The target end state is:

```text
Admin configures tiers, benefits, quotas and eCard entitlements
        ↓
Business gets a membership and can issue VCard + eCard to a consumer
        ↓
Consumer receives and claims both
        ↓
Consumer gets level, wallet, subcards and eCard allowance
        ↓
Consumer allocates Family/Friend subcards and attaches an eCard
        ↓
Consumer shares / exchanges / redeems
        ↓
Business verifies and completes the redemption
```

Everything in that chain should be reachable from normal navigation and
backed by persisted PostgreSQL data.

---

## 2. Guiding rules

1. **No new mock stores.** All data must come from the API.
2. **Admin owns policy.** Prices, quotas, tier limits, eCard limits and
   benefits must be editable from Admin, not hard-coded.
3. **Server-side enforcement.** UI gates are convenience only; quotas,
   ownership, lock state and redemption rules must be enforced in the API.
4. **Keep the seven-item primary sidebar.** Add missing entry points through
   dashboard quick actions, the mobile “More” sheet and in-page links unless a
   route is genuinely core enough to replace an existing item.
5. **Do not rebuild external engines.** Rewards, Cashback, MCOMSpin,
   FundOrDonate and Audit remain Coming Soon with integration boundaries.
6. **Preserve existing contracts.** Keep public card/QR contracts used by the
   smoke suite (`destination_type`, `destination`, `/c/:slug`, print selectors).
7. **Every fix gets a test.** API unit/e2e plus browser coverage where the
   user journey matters.

---

## 3. Workstreams at a glance

| ID | Workstream | Priority | Depends on |
|---|---|---|---|
| WS-1 | eCard delivery: issue by email, open claim, claim by code | P0 | — |
| WS-2 | Business-side eCard verification and redemption | P0 | WS-1 |
| WS-3 | Business plan eCard entitlements and enforcement | P0 | — |
| WS-4 | Admin consumer benefits/restrictions + consumer display | P1 | — |
| WS-5 | Business catalog CRUD + public Business VCard wiring | P1 | — |
| WS-6 | Business Coming Soon surface + navigation cleanup | P1 | — |
| WS-7 | Dynamic QR product/event/shareable destinations | P1 | WS-5 |
| WS-8 | Public Consumer VCard exchange/redeem entry points | P2 | WS-2 |
| WS-9 | Business rewards page: correct Coming Soon behavior | P2 | — |
| WS-10 | Integration readiness documentation | P2 | — |
| WS-11 | Full end-to-end and navigation regression tests | P2 | WS-1…WS-10 |

---

## 4. Detailed workstreams

### WS-1 — eCard delivery to consumers

**Problem**

A business can only pre-assign an eCard by entering a raw consumer UUID.
If the business leaves it unassigned, the consumer has no screen to claim the
code. In practice, businesses cannot hand eCards to normal consumers.

**Data model**

Add a migration (068) to `vouchers`:

| Column | Type | Notes |
|---|---|---|
| `recipient_email` | `varchar(255) NULL` | Intended recipient, if issued by email |
| `claim_token` | `varchar(64) NULL UNIQUE` | Cryptographic claim token for email/open claim |
| `claimed_at` | `timestamptz NULL` | When the consumer claimed it |

Keep the existing `assigned_to_user_id` as the authoritative owner after claim.

**API**

Extend `CreateVoucherDto`:

- `recipient_email?: string`
- `open_claim?: boolean`

Add service behavior:

1. If `recipient_email` matches an existing user:
   - assign immediately (`assigned_to_user_id`, status `ASSIGNED`),
   - still send an email with the eCard details.
2. If the email does not match a user:
   - store `recipient_email`,
   - generate `claim_token`,
   - leave status `AVAILABLE`,
   - email a claim link/code.
3. If `open_claim: true`:
   - no email required,
   - generate `claim_token`,
   - first authenticated consumer to claim becomes the owner.
4. Enforce the consumer eCard allowance at claim time (already implemented via
   `assertConsumerECardAllowance`).

New endpoints:

| Method | Route | Purpose |
|---|---|---|
| `POST` | `/api/ecards/claim` | Claim by `{ code }` or `{ token }` |
| `POST` | `/api/ecards/:id/resend-claim` | Resend the claim email/link |
| `GET` | `/api/ecards/:id/claim-link` | Return the claim URL and status to the issuer |

Claim rules:

- authenticated `CUSTOMER` only,
- token/code must be live,
- eCard must be `AVAILABLE` or assigned to the caller,
- if `recipient_email` is set, the caller’s email must match,
- expired/cancelled/redeemed eCards rejected,
- transactional `SELECT … FOR UPDATE` and idempotency key,
- throttle the claim endpoint to prevent code guessing.

**UI**

- Business `/b/ecards`:
  - add “Recipient email” field,
  - add “Open claim code” toggle,
  - keep direct pre-assignment by UUID as an admin/fallback mode,
  - show claim link/code in the issued eCard table with Copy/Resend actions.
- Admin `/admin/ecards`: same recipient-email/open-claim controls.
- Consumer `/c/ecards`:
  - add “Claim an eCard” panel with code input,
  - on success refresh the list and show the attached/available state.
- Email template:
  - “Business sent you an eCard” with value, expiry, rules and claim link.

**Acceptance criteria**

- Business issues an eCard by email; consumer logs in with that email and
  claims it.
- Wrong email cannot claim an email-bound eCard.
- Open-claim eCard can be claimed once; second claim is rejected.
- Expired/cancelled eCard cannot be claimed.
- Claim is idempotent.
- Claimed eCard appears in the consumer wallet and `/c/ecards`.
- Existing pre-assigned eCards still work.
- Tests: service unit, API e2e, browser claim flow.

**Files likely touched**

- `apps/api/src/modules/vouchers/entities/voucher.entity.ts`
- `apps/api/src/modules/vouchers/dto/voucher.dto.ts`
- `apps/api/src/modules/vouchers/vouchers.service.ts`
- `apps/api/src/modules/vouchers/ecards.controller.ts`
- `apps/api/src/modules/vouchers/vouchers.controller.ts`
- `apps/api/src/migrations/…-AddECardClaim.ts`
- `apps/web/src/pages/business/ECardsPage.tsx`
- `apps/web/src/pages/admin/ecards/ECardsPage.tsx`
- `apps/web/src/pages/consumer/ConsumerECardsPage.tsx`
- `apps/web/src/services/businessApi.ts`
- `apps/web/src/services/consumer.ts`
- `apps/web/src/services/admin.ts`

---

### WS-2 — Business-side eCard verification and redemption

**Problem**

Redemption is currently consumer self-service. A business cannot verify or
consume a consumer’s eCard at a counter or checkout, even though the blueprint
describes redemption at the business/benefit level.

**API**

Add business-scoped endpoints:

| Method | Route | Purpose |
|---|---|---|
| `POST` | `/api/ecards/redeem/verify` | Resolve a code and return eligibility |
| `POST` | `/api/ecards/redeem/confirm` | Complete the redemption |
| `GET` | `/api/businesses/:id/ecard-redemptions` | Redemption history for the business |

Verify request:

```json
{
  "code": "ECARD-AB12CD34EF",
  "business_id": "uuid",
  "order_amount": 42.5,
  "product_id": "uuid",
  "location_id": "uuid"
}
```

Verify response:

- eCard title, masked code, holder name/email (only if permitted),
- remaining balance,
- minimum spend,
- valid-from/expiry,
- allowed business/product/location,
- `eligible: true | false`,
- reason when ineligible.

Confirm request adds:

- `amount` (defaults to remaining balance),
- `idempotency_key`.

Confirm must reuse the existing transactional redemption logic and enforce:

- actor owns or is staff of the target business,
- the eCard is assigned and active,
- the business is allowed,
- min spend/product/location rules,
- no double redemption,
- audit transaction and business ledger entry.

**UI**

- Add a “Redeem eCard” action on `/b/ecards` or a dedicated `/b/redeem` page:
  - code input,
  - order amount,
  - product/location pickers,
  - Verify panel,
  - Confirm button,
  - receipt with remaining balance.
- Business redemption history: code reference, consumer, amount, order total,
  location, timestamp.
- Keep consumer self-redemption for online use, but label it clearly.

**Acceptance criteria**

- Business can look up a live eCard by code.
- Ineligible eCards show a reason and cannot be confirmed.
- Correct eCard deducts atomically and shows a receipt.
- Duplicate confirm with the same idempotency key does not double-charge.
- Another business cannot redeem a restricted eCard.
- Consumer sees the updated remaining balance.
- Tests: unit, e2e, browser verify/confirm flow.

---

### WS-3 — Business plan eCard entitlements

**Problem**

The business plan does not contain eCard allocation or face-value limits.
`EcardsController` is not capability-gated. Seed data contains an `eCards`
flag that is not in the capability schema and is therefore ignored.

**Plan schema**

Add business capability fields (API and Web schema):

| Key | Type | Meaning |
|---|---|---|
| `eCards` | feature flag | Enable eCard issuance |
| `maxECardsIssued` | quota | Maximum live eCards a business can issue |
| `maxECardValue` | quota | Maximum face value per issued eCard |

Definitions:

- `-1` = unlimited,
- `0` = feature disabled,
- positive integer = finite limit.

**Enforcement**

- Add `CapabilityGuard` + `@RequireCapability('eCards')` to the eCard creation
  endpoint only. Claim, view and redemption must remain available to consumers
  regardless of their own plan.
- In `VouchersService.createVoucher`, for a business issuer:
  - check `eCards` is enabled,
  - check `value <= maxECardValue`,
  - count live eCards (`AVAILABLE`, `ASSIGNED`, `PARTIALLY_REDEEMED`) and
    reject at `maxECardsIssued`.
- Admin is exempt.
- Remove the current hard-coded fallback limit `50`; every existing plan must
  receive an explicit migrated value.

**Migration / seed**

- Backfill existing business plans:
  - if `configuration.featureFlags.eCards === true`:
    `maxECardsIssued = -1`, `maxECardValue = -1`;
  - if `false` or absent: `0`.
- Update seed plans with explicit values.
- Remove or map dead seed keys (`eCards`, `dynamicQr`, `allowNfc`) to the
  canonical schema keys so Admin edits have runtime effect.

**UI**

- Admin plan builder shows the new fields and eCard feature toggle.
- Business eCards page shows:
  - eCards used / remaining,
  - max face value,
  - disabled state when the plan has no eCards.
- If the plan is not entitled, show an upgrade/Coming Soon state rather than a
  form that will fail.

**Acceptance criteria**

- A plan with `eCards=false` cannot issue an eCard.
- A plan with `maxECardsIssued=2` rejects the third live eCard.
- A plan with `maxECardValue=50` rejects a £51 eCard.
- Admin can override these values and the change takes effect without deploy.
- Existing plans are migrated to explicit values.
- Tests: capability schema, service quota, admin update, browser disabled state.

---

### WS-4 — Admin consumer benefits and restrictions

**Problem**

`benefits` and `membership_benefits` exist, but Admin has no page to manage
them or attach them to tiers. Consumer levels therefore expose only numeric
limits and derived benefits.

**Admin UI**

Add a “Benefits & Restrictions” area, either:

- a new page `/admin/membership/consumer-benefits`, or
- a tab inside `/admin/membership/consumer-memberships`.

Capabilities:

1. Benefit catalogue CRUD:
   - name,
   - description,
   - type,
   - status.
2. Attach/detach benefits to a tier.
3. Edit tier restrictions in `permissions_json`:
   - share,
   - exchange,
   - redeem,
   - other future flags.
4. Edit tier discount type/value.
5. Existing family/friend limits and eCard allowances remain in the tier form.

Use the existing endpoints:

- `GET/POST/PATCH/DELETE /admin/memberships/benefits`
- `POST/DELETE /memberships/membership-tiers/:id/benefits`

**Consumer API/UI**

- `GET /api/consumer/membership` returns:
  - tier,
  - benefits linked to that tier,
  - restrictions,
  - discount.
- `ConsumerMembershipPage` renders the configured benefits instead of only
  derived family/friend/eCard text.
- Keep derived allowances visible; they describe what the tier enables.

**Acceptance criteria**

- Admin creates a benefit, attaches it to Gold, and it appears on a Gold
  consumer’s membership page.
- Detaching the benefit removes it.
- Restricted share/exchange/redeem flags are visible and enforced where
  applicable.
- Admin changes are audited.
- Tests: API and browser.

**Files likely touched**

- `apps/api/src/modules/memberships/memberships.controller.ts`
- `apps/api/src/modules/consumer/consumer.service.ts`
- `apps/web/src/pages/admin/membership/ConsumerMembershipsPage.tsx` or new page
- `apps/web/src/pages/consumer/ConsumerMembershipPage.tsx`
- `apps/web/src/services/admin.ts`
- `apps/web/src/services/consumer.ts`
- Admin route table/sidebar

---

### WS-5 — Business catalog CRUD and public Business VCard wiring

**Problem**

Business can create services and shareable content, but products/events are
read-only. Catalog records are not rendered by the public Business VCard.
The catalog is effectively a data silo.

**Business catalog UI**

Extend `/b/catalog`:

- Products:
  - create, edit, delete,
  - name, description, price, image, status.
- Events:
  - create, edit, delete,
  - title, description, start/end, location, status.
- Services:
  - add edit/delete if not already complete.
- Add visibility/status controls so the business can hide a record without
  deleting it.

Use existing APIs where possible:

- `/businesses/:id/products`
- `/products/:id`
- `/businesses/:id/services`
- `/services/:id`
- `/events`
- `/events/:id`

**Public Business VCard**

Add a public catalog endpoint:

`GET /api/businesses/public/:slug/catalog`

Returns only active, publicly safe data:

- services,
- products,
- events,
- shareable content (or let the existing shareable endpoint handle this).

`PublicBusinessCardView` then renders:

- “Products & Services”,
- “Upcoming Events”,
- “Offers & Local Highlights”.

Decisions:

- Show the sections only when at least one active record exists.
- Business can hide records individually; no new card-level toggle is needed
  for the first version.
- Do not expose owner IDs, internal notes or private fields.
- Keep the existing template sections; catalog sections supplement them.

**Consumer VCard**

Consumer pages already load shareable content. Extend the same feed so product
and event shareables can be shared. No new catalog data should be exposed
beyond what the business marks active/public.

**Acceptance criteria**

- Business creates a product and event from `/b/catalog`.
- Both appear on the public Business VCard.
- Deactivating/hiding a record removes it from the public card.
- Consumer can share a catalog item if it is published as shareable content.
- Public endpoint returns no private owner data.
- Tests: API, browser business create, public render.

---

### WS-6 — Business Coming Soon surface and navigation cleanup

**Problem**

The five Coming Soon modules are visible to consumers and admins, but the
business-facing placeholder exists only on `/b/integrations`, which is not in
the Business sidebar or dashboard. Several other core/deep pages are orphaned.

**Business Coming Soon**

Add `ComingSoonSection audience="business"` to:

- `/b/dashboard` (compact card),
- `/b/membership` or `/b/settings` (full card),
- `/b/integrations` (already there).

Add a dashboard/More-sheet link “MCOM Ecosystem” pointing to `/b/integrations`.

**Navigation cleanup**

Admin:

- Add `Users` under Management.
- Add `Reports & Analytics` under Overview or System.
- Fix dashboard quick actions that say “Create Business VCard” /
  “Create Consumer VCard” but land on a list with no create action.
  Either implement admin card creation or relabel them to “View …”.
- Confirm every sidebar item resolves to a real route.

Business:

- Add dashboard or More-sheet links for:
  - Membership,
  - Customers,
  - Reports,
  - Analytics,
  - Integrations,
  - Help.
- Remove `/b/family` if it remains legacy and unreferenced.

Consumer:

- Link the consumer membership page from the dashboard membership card.
- Decide whether `/c/rewards`, `/c/referrals`, `/c/wishlist` are live or
  Coming Soon; link them or remove them from the route table.
- Confirm `/c/activity` is reachable from the dashboard timeline.

**Guard against regressions**

Add a browser navigation test that opens core pages through the UI, not by
typing URLs. This is important because the existing route-health suite checks
sidebar routes only.

**Acceptance criteria**

- A business owner can reach membership, Coming Soon, customers, reports and
  analytics without typing a URL.
- An admin can reach Users and Analytics from the sidebar.
- No core route is orphaned.
- Broken “Create …” quick actions are fixed or relabelled.

---

### WS-7 — Dynamic QR destinations for product/event/local content

**Problem**

QR destination types are limited to `VCARD`, `BUSINESS_PROFILE`, `OFFER` and
`CAMPAIGN`. `OFFER` and `CAMPAIGN` currently route to a generic business
directory. Product, event and local-story destinations are not supported.

**Model**

Extend `QrDestinationType` with:

- `SHAREABLE_CONTENT` (recommended first),
- optionally `PRODUCT`, `EVENT`, `LOCAL_STORY`.

`SHAREABLE_CONTENT` covers all four shareable content types and avoids four
parallel implementations.

`destination` holds the shareable content ID or slug.

**API**

- Extend the QR create/update DTO enum.
- Resolve returns the same top-level `destination_type` and `destination`
  contract plus the shareable payload when applicable.
- Preserve the existing smoke contract.

**Public page**

Add a public shareable content page:

`/s/:id`

It should:

- render the title, summary, media, offer details and expiry,
- provide Share / Copy Link,
- provide Exchange / Redeem CTAs for signed-in consumers,
- show a safe not-found state.

Then `targetRouteFor` in `QRResolvePage.tsx` maps:

- `SHAREABLE_CONTENT` / `PRODUCT` / `EVENT` / `LOCAL_STORY` → `/s/:id`
- existing types unchanged.

**UI**

- Business Dynamic QR form: add the new destination type and a shareable
  content picker.
- Admin QR form: same.
- QR resolve page: display rich content and continue button.

**Acceptance criteria**

- Business creates a QR pointing to a product/event shareable record.
- Scanning opens the specific content, not the generic directory.
- Share works and records a share event.
- Existing VCARD/BUSINESS_PROFILE QR codes still resolve exactly as before.
- Tests: API resolve, public page, smoke contract.

---

### WS-8 — Public Consumer VCard exchange/redeem entry points

**Problem**

The public consumer VCard has Share but no Exchange or Redeem action. Those
exist only inside the logged-in `/c/actions` page.

**UI**

Add an action bar to `SharedCardView`:

- Share (existing),
- Exchange,
- Redeem.

Behavior:

- If the visitor is signed in as a consumer:
  - Exchange → `/c/actions?tab=exchange`
  - Redeem → `/c/actions?tab=redeem`
- If not signed in:
  - redirect to `/login?redirect=...` and return to the action.
- The public page must not expose someone else’s wallet/eCards.

`ConsumerActionsPage` reads `?tab=` and opens the requested tab.

**Acceptance criteria**

- A public consumer card shows Exchange and Redeem.
- Signed-in consumer lands on the correct tab.
- Anonymous visitor is prompted to sign in and returned to the action.
- No private eCard/wallet data is exposed publicly.
- Browser test at desktop and 375×812.

---

### WS-9 — Business rewards page: correct Coming Soon behavior

**Problem**

`/b/rewards/issue` looks functional but is not:

- it calls the business owner’s own reward ledger,
- the selected customer is only written into the description,
- `EARN`/`ADJUST` are Admin-only, so a business owner receives a 403.

Since MCOM Rewards is explicitly Coming Soon, this should not be presented as
a working business feature.

**Recommended fix**

- Convert `/b/rewards` into a clear “MCOM Rewards — Coming Soon” hub.
- Remove or hide `/b/rewards/issue` until a real customer-reward API exists.
- Keep read-only ledger/history pages only if they show real business data and
  are clearly labelled.
- Add a link to `/admin/integrations/coming-soon` or the business Integrations
  page for the roadmap.

**Do not**

- Build a points engine inside MCOMVCard.
- Let business owners call the Admin reward-issuance endpoint.
- Keep a form that silently writes to the wrong balance.

**Acceptance criteria**

- Business rewards area is honest about Coming Soon.
- No business-facing control produces a 403 or writes to the owner’s balance.
- The five Coming Soon modules remain visible from the business area.

---

### WS-10 — Integration readiness documentation

**Problem**

The code has central SSO and webhook plumbing, but there is no written Step 12
deliverable for future platform integrations.

**Deliverable**

Create `INTEGRATION_READINESS.md` covering:

1. Identity:
   - MCOM user ID,
   - SSO claims,
   - roles/entitlements,
   - token storage and refresh.
2. Events:
   - events MCOMVCard consumes,
   - events MCOMVCard should publish,
   - idempotency and replay handling.
3. Platform mappings:

| Platform | Needed IDs | Direction | Data |
|---|---|---|---|
| MCOM Rewards / 247GBS Rewards | MCOM user ID, business ID | both | points, balances, earn/redeem events |
| MCOMMall Cashback | MCOM user ID, order ID | both | cashback accrual/redemption |
| MCOMSpin | MCOM user ID, campaign ID | in | spin results/reward grants |
| FundOrDonate | MCOM user ID, cause ID | in | donation/fundraising events |
| 247GBS Audit | business ID | out/in | audit request, score/result |

4. API contracts and auth:
   - endpoints,
   - scopes/keys,
   - error semantics,
   - retries.
5. Ownership boundaries:
   - what MCOMVCard stores,
   - what the external platform owns,
   - what is only a reference ID.
6. Open questions and phasing.

Also add the five future platforms to Admin Connected Platforms with status
`coming_soon`, not `connected`.

**Acceptance criteria**

- A backend or integration developer can implement any of the five
  integrations from the document without reverse-engineering the codebase.
- The document matches the actual SSO/webhook implementation.

---

### WS-11 — Full end-to-end and navigation regression tests

**New browser journey**

Add `e2e/core-blueprint-journey.spec.ts`:

1. Admin:
   - configure a consumer tier with family/friend/eCard limits,
   - add a benefit and attach it,
   - set business plan eCard quota.
2. Business:
   - create a consumer VCard invitation by email,
   - issue an eCard by email,
   - create a product/event and verify public Business VCard.
3. Consumer:
   - claim the VCard,
   - claim the eCard,
   - invite/accept a family member (use a second test account),
   - attach the eCard to the subcard,
   - share, exchange and verify/redeem.
4. Business:
   - verify and confirm the eCard redemption,
   - see the redemption history.
5. Public:
   - open the consumer VCard,
   - see Exchange/Redeem prompts,
   - scan a QR to a shareable content page.

**API e2e**

Add negative coverage:

- eCard claim wrong email,
- eCard claim duplicate,
- eCard value over plan limit,
- eCard count over plan limit,
- business redemption with wrong business,
- public catalog hides inactive records,
- QR shareable destination resolution,
- consumer benefits payload includes attached benefits.

**Navigation test**

Add `e2e/core-navigation.spec.ts` that visits core pages through visible links
only:

- Admin: Users, Analytics, eCards, Subcards, Coming Soon.
- Business: Membership, Coming Soon, Customers, Reports, Analytics.
- Consumer: Membership, eCards, Progress, Actions.

**Route health**

Update `e2e/route-health.spec.ts` to include:

- new business catalog/redeem pages,
- new admin benefits page,
- new public shareable content page.

**Acceptance criteria**

- One command runs the full core journey.
- No core page depends on a direct URL.
- Desktop and 375×812 both pass.
- No console errors, unexpected 4xx/5xx, overflow or sub-12px text outside
  print/preview exclusions.

---

## 5. Migration plan

### Migration 068 — eCard claim + plan entitlements

Add:

- `vouchers.recipient_email`
- `vouchers.claim_token` (unique)
- `vouchers.claimed_at`
- indexes on `recipient_email`, `claim_token`

Backfill business plan configuration:

- `maxECardsIssued`
- `maxECardValue`
- canonical `eCards` flag

Backfill consumer-card issuance limits for legacy plans if needed so the
hard-coded fallback can be removed.

### Migration 069 — only if public catalog visibility needs a column

Prefer no migration: use existing `status` fields and shareable content active
windows.

### Migration 070 — only if QR needs new columns

None expected; `destination_type` is already a varchar.

---

## 6. API summary

### New/extended eCard APIs

```text
POST /api/ecards
  body: { recipient_email?, open_claim?, assigned_to_user_id?, ...existing }

POST /api/ecards/claim
  body: { code? , token?, idempotency_key? }

POST /api/ecards/:id/resend-claim
GET  /api/ecards/:id/claim-link

POST /api/ecards/redeem/verify
POST /api/ecards/redeem/confirm
GET  /api/businesses/:id/ecard-redemptions
```

### Consumer/membership

```text
GET /api/consumer/membership
  + benefits[]
  + restrictions
  + discount
```

### Public catalog

```text
GET /api/businesses/public/:slug/catalog
```

### QR

```text
POST /api/qr-codes
PATCH /api/qr-codes/:id
  destination_type: VCARD | BUSINESS_PROFILE | OFFER | CAMPAIGN | SHAREABLE_CONTENT
```

### Existing routes preserved

- `GET /api/qr-codes/:id/resolve` keeps `destination_type` and `destination`.
- `GET /api/cards/public/:slug/resolved` keeps `/c/:slug` behaviour.
- Print selectors and a11y page titles unchanged.

---

## 7. UI/routes summary

### New pages

| Route | Purpose |
|---|---|
| `/b/redeem` or `/b/ecards` redeem tab | Business eCard verification/redemption |
| `/s/:id` | Public shareable content page |
| `/admin/membership/consumer-benefits` (optional) | Admin benefit catalogue and tier assignment |

### New links

- Admin sidebar: Users, Reports & Analytics.
- Business dashboard/More: Membership, Customers, Reports, Analytics,
  Integrations, Help, Coming Soon.
- Consumer dashboard: Membership.
- Public consumer VCard: Exchange, Redeem.

### Fixed CTAs

- Admin “Create Business VCard” / “Create Consumer VCard” quick actions.
- Business `/b/rewards/issue` removed or replaced with Coming Soon.

---

## 8. Delivery order

### Milestone 1 — eCard foundation

- WS-1 and WS-3
- Migration 068
- eCard claim by email/code
- business plan quotas and feature gate
- API tests

### Milestone 2 — redemption

- WS-2
- business verify/confirm UI
- redemption history
- API + browser tests

### Milestone 3 — admin policy and consumer benefits

- WS-4
- benefits UI
- consumer membership payload/UI
- tests

### Milestone 4 — catalog and public surfaces

- WS-5
- product/event CRUD
- public business catalog endpoint and render
- tests

### Milestone 5 — navigation, Coming Soon, rewards honesty

- WS-6 and WS-9
- business Coming Soon section
- admin users/analytics links
- business rewards Coming Soon
- navigation tests

### Milestone 6 — QR and public actions

- WS-7 and WS-8
- shareable content public page
- QR destination types
- public exchange/redeem CTA
- tests

### Milestone 7 — documentation and final gate

- WS-10
- WS-11 full journey
- route health/a11y/print/smoke
- update handover/status docs

---

## 9. Definition of done

All of the following must pass:

| Gate | Requirement |
|---|---|
| Build | `pnpm build` |
| Demo/mock scan | `pnpm check:demo` |
| API unit | `pnpm --filter api test` |
| API e2e | `pnpm --filter api test:e2e` |
| Smoke | `pnpm smoke` |
| Blueprint browser flows | `npx playwright test e2e/blueprint-flows.spec.ts` |
| New core journey | `npx playwright test e2e/core-blueprint-journey.spec.ts` |
| Navigation reachability | `npx playwright test e2e/core-navigation.spec.ts` |
| Route health | `npx playwright test e2e/route-health.spec.ts` |
| Accessibility | `npx playwright test e2e/a11y.spec.ts` |
| Print | `npx playwright test e2e/print.spec.ts` |

Manual checks:

- Admin changes eCard/tier limits and the business UI reflects them.
- Business issues an eCard by email; consumer claims it.
- Business verifies and redeems that eCard.
- Consumer attaches an eCard to a Family subcard.
- Public consumer VCard shows Exchange/Redeem and handles anonymous users.
- Business Coming Soon modules are visible without typing a URL.
- Dynamic QR opens a specific product/event/shareable page.

---

## 10. Risks and decisions

| Risk/decision | Recommendation |
|---|---|
| Adding eCard fields to `vouchers` vs a new issuance table | Extend `vouchers`; the eCard code already exists and the claim state is small |
| Business eCard quota defaults | Migrate existing plans explicitly; fail closed for new unconfigured plans |
| Keeping consumer self-redemption | Keep for online use, but make merchant verification the primary redemption path |
| Catalog auto-render vs manual VCard sections | Auto-render active catalog records; business hides items by status |
| Seven-item sidebar | Keep it; use dashboard quick actions and the mobile More sheet |
| Public Exchange/Redeem | Require login; never expose wallet/eCard data publicly |
| Business Rewards | Do not build the engine; show Coming Soon and remove the broken form |
| Admin VCard create action | Relabel to “View” now; admin card creation is a separate later feature |
| QR destination scope | Add `SHAREABLE_CONTENT` first; it covers product/event/offer/local content |
| Integration readiness | Write the mapping document before building any engine integration |

---

## 11. Explicitly out of scope

- MCOM Rewards points engine
- Stamps engine
- MCOMMall Cashback engine
- MCOMSpin engine
- FundOrDonate engine
- 247GBS Audit engine
- Building a POS/payment terminal
- Replacing the central MCOM Solutions identity provider
- Admin-side creation of arbitrary VCards/cards (unless product decides it is
  required; the current quick actions only need correction)

These remain Coming Soon or Integration Ready.
