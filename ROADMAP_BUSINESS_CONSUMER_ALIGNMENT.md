# MCOM VCard — Business & Consumer Dashboard Compliance Audit and Roadmap

**Date:** 11 December 2026  
**Scope:** Business dashboard (`/b/*`), consumer dashboard (`/c/*`), the public card experience (`/c/:slug`), and the Admin template/plan plumbing that feeds them.  
**Code reviewed:** local working tree at `feat/access-pass-integration` (30 changed files vs `HEAD`) and the deployed build on the VPS.  
**Live environment:** `https://mcomvcard.centralhubsolution.com`  
**Status:** Audit complete. No application code was changed. This document is the roadmap.

---

## 1. Executive verdict

**The product is not yet compliant with the Business & Consumer Dashboard storyline, and the core customer journey cannot be completed on the live environment today.**

The individual modules exist and several are well built, but they are not connected into the simple journey the document describes:

> Admin creates and assigns the card → Business receives the long VCard and short card → Business customises permitted fields, shares and prints both cards → Customer scans the QR / opens the link → Customer sees the business card and books an appointment.

On the live site, the chain breaks at the most important points:

| Core promise | Live result |
|---|---|
| Customer scans a QR or opens a shared card link | **Broken.** Anonymous visitors get “Card not found” because the public card page calls an authenticated API. |
| Printed QR opens the digital card | **Broken.** QR codes point at `https://mcomvcard.link/...`, a domain with no DNS. The VCard share link points at `https://mcomvcard.app/...`, also with no DNS. |
| Admin publishes a template and the business receives it | **Broken.** The deployed Admin VCard builder saves to browser `localStorage`; the database `templates` table stays empty. |
| Business prints its long VCard and short card with QR | **Not implemented.** “Print” on My Card is a toast message. My VCard has no print action. Only the separate QR page really prints anything. |
| Consumer My VCard reflects the Admin-assigned design | **Not implemented.** The consumer VCard is assembled from a hard-coded section list, not the assigned template. |
| Customer books an appointment from a card | **Not implemented.** No public booking widget; the business-side create flow fails without configured availability. |
| Consumer Friends & Family allowance works from the plan | **Broken.** The plan builder cannot configure `familyCards` / `friendCards`, so live consumers see `0 of 0`. |

There is also a deployment gap: the VPS is on commit `a8b1d9c` with a clean tree, while the local working tree contains 26 modified files and 4 new files (1,652 insertions) that already fix some of the most serious issues, including public card resolution and VCard template persistence. **The live app is older than the code being reviewed.**

**Overall rating: Red / not ready for business or consumer use.**

---

## 2. How this audit was performed

1. Read the Business & Consumer Dashboard document and mapped every requirement to a page, route, service, or API.
2. Inspected the current local codebase and the deployed VPS build.
3. SSH’d into the VPS (`/var/www/McomVcard`), checked `pm2 list`, `pm2 describe vcard-api`, the API/web build timestamps, the PostgreSQL schema/migrations, and the PM2 logs.
4. Logged into the live app and walked every business and consumer route, plus the public card page and the relevant Admin template/plan screens.
5. Created temporary QA data only to exercise pages that would otherwise be empty. The QA data and account changes are listed in section 12 and were removed after the walkthrough.

### Environment snapshot

| Item | Value |
|---|---|
| Host | `server1.mcomsolutions.com` (`199.192.19.189`) |
| App directory | `/var/www/McomVcard` |
| Git branch / commit | `feat/access-pass-integration` / `a8b1d9c` (clean tree) |
| API process | `vcard-api` (PM2 id 6), `apps/api/dist/main.js`, port `4003`, online 25h, 0 restarts |
| API build | 2 Nov 2026 18:00 UTC |
| Web build | 3 Nov 2026 08:34 UTC (`apps/web/dist`) |
| Reverse proxy | nginx `mcomvcard.centralhubsolution.com` → static web + `/api/` → `127.0.0.1:4003` |
| Database | PostgreSQL `mcomvcard` |
| Migrations applied | through `CreateAccessPassTables1712000000055` |
| Missing migration | `AddVCardTemplateContent1712000000056` (new local file) — `templates` lacks `template_code` and `content` |
| Live data before QA | 9 users, 0 businesses, 0 memberships, 3 plans, 3 subscribed plans, 0 templates, 0 cards, 0 appointments |
| Wallet mode | `MCOM_WALLET_ENABLED=true` |
| API error log | `/root/.pm2/logs/vcard-api-error.log`, ~505 MB (needs rotation) |
| API out log | `/root/.pm2/logs/vcard-api-out.log` |

### Deployment gap

The local working tree is materially ahead of the VPS:

- `26` modified files and `4` new files.
- New: `AddVCardTemplateContent` migration, `personalization.util.ts`, its spec, and `vcardTemplateApi.ts`.
- These changes add backend template persistence, public resolved-card endpoints, and personalised section rendering.

**Do not build duplicate fixes before committing, deploying, and re-testing this work.** Several P0 items below may already be partly addressed by it.

### Logs observed

| Log entry | Assessment |
|---|---|
| `QueryFailedError: relation "currencies" does not exist` | Historical, from 2 Nov 2026 when the API was pointed at the wrong database. The table exists now. Not a current startup failure, but the 505 MB log should be rotated and a clean boot verified after the next deploy. |
| `TypeError: res.cookie is not a function` on `POST /api/admin/impersonate/:id` | **Current bug.** Admin impersonation returns HTTP 500 because the controller uses `@Param() res` instead of `@Res({ passthrough: true })`. This blocks safe QA/support access to business and consumer accounts. |
| `400 Bad Request` on `POST /api/businesses/:id/appointments` | Default booking rule requires 24 hours’ notice, while the form defaults to today; then “No availability for the requested slot” because no availability is configured. |
| `400 Bad Request` on `/api/wallet` and `/api/wallet/transactions` | Expected for an unlinked Central account (“Account is not linked to MCOM Solutions”), but the UI silently shows `—` instead of explaining the state. |
| `401 Unauthorized` on `/api/cards/by-slug/...` for an anonymous visitor | **Critical.** This is why public card links fail. |

---

## 3. Live walkthrough — what actually happens

### 3.1 Business dashboard

| Route | Result |
|---|---|
| `/b/dashboard` | Loads. Shows VCard/Card counts, stats, quick actions, alerts. Sidebar has 17 destinations. On the QA business account it showed “Could not load your plan. Please try again.” and “No active membership” even though the business role and access flag were present. |
| `/b/vcards` | Loads. Shows quota as “0 of 999 created · 999 remaining · Bronze plan” — the label comes from the legacy membership matrix and the number from the capability resolver, so two entitlement sources are displayed together. “My Templates (0)” on the live DB because Admin templates are not persisted. |
| `/b/vcards` → **My Templates** | After inserting a published template directly into the database, the tab crashes with `TypeError: Cannot read properties of undefined (reading 'charAt')` inside `ScrollingVCard`. |
| `/b/vcards/:id` | Loads after claiming a template via API, but the preview renders **GreenLeaf Coffee demo data**, not the business’s “QA Test Salon” data. Header actions: View VCard, QR Code, Share, Copy VCard Link, Change Template, Publish/Update, Edit Content. No Print. “View VCard”, “Share”, and “QR Code” use `https://mcomvcard.app/...` (dead domain). “Publish / Update” is a toast only. |
| `/b/cards` | Loads. “1 of Unlimited created · Bronze plan · QA Test Salon”. Card preview is grey/empty because there is no persisted Business Card template. Actions: Use Template, Replace Template, Share, Download, Print, Duplicate, QR Code, Customize. **Print and Download are toast-only.** Share navigates to `/b/vcards`, not to the card. |
| `/b/cards/:id` | Loads. Has Preview and Edit Content, but no Share/Print/Download/QR actions on the detail page. |
| `/b/appointments` | Loads. Create booking fails with a 400 unless a future date is entered; even then it fails with “No availability for the requested slot”. The page can only Confirm/Complete and toggle Paid. No Reject, Cancel, or Reschedule. No availability/service setup is reachable from the page. |
| `/b/family` | Loads and is labelled “Extra cards you give to your team.” This page is not in the document’s business sidebar. |
| `/b/wallet` | Loads. Shows “— / No wallet yet” for an unlinked Central account. Architecture copy correctly says Smart Money is held via MCOM Wallet. |
| `/b/notifications` | Loads. Empty state works. Named “Notifications”, not “Notices & Updates”. |
| `/b/qr` | Loads a real QR and real print action. **QR URL is `https://mcomvcard.link/qr/...`, which does not resolve.** Scan rules come from the browser `localStorage` pricing store, not the Admin plan variant. |
| `/b/settings` | Loads. One API call returns 400. Screen includes Account, Business, VCard, Business Card, Appointments, Notifications, Rewards, and Integrations groups. Several items are dead toasts (“managed by MCOM Solutions”), and VCard/Card/Appointments/Integrations duplicate other pages. |
| `/b/reports`, `/b/analytics`, `/b/customers`, `/b/rewards/*`, `/b/membership`, `/b/help`, `/b/integrations` | Load, but none of these are in the document’s final business sidebar. They make the dashboard feel like the old operations console rather than the simple two-card dashboard. |

### 3.2 Consumer dashboard

| Route | Result |
|---|---|
| `/c/dashboard` | Loads. Dense: greeting, 4 stat tiles, VCard, wallet, membership overview, activity, rewards, family preview, e-card, campaigns, nearby offers. |
| `/c/vcard` | Loads and is visually the best match to the document: live preview, Share/Exchange/Redeem actions, QR, wallet summary. **But it is not in the sidebar and is assembled from a hard-coded `SECTIONS` list, not the Admin-assigned consumer template.** |
| `/c/cards` | Loads. Duplicates “My VCard” with a different card-inventory model. |
| `/c/vcard-templates` | Loads. “My vCards 0 vCards · 0 / 50”. A second template-claim surface. |
| `/c/card-designs` | Loads. “My Cards 0 cards claimed · 0 / 100”. A third card surface. |
| `/c/family` | Loads. Shows `0 of 0 family cards · 0/0 friend cards`, because the plan builder cannot set `familyCards` / `friendCards`. Add-member flow requires the recipient to already have a Central account; there is no invitation flow. |
| `/c/bookings` | Loads. “My Bookings” with upcoming/past sections. **Not in the sidebar. No cancel or reschedule actions.** |
| `/c/wallet` | Loads. Correctly describes a centralised MCOM Wallet. A payments-wallet request returns 400 for an unlinked account. |
| `/c/notifications` | Loads. Named “Notifications”, not “Notices & Updates”. |
| `/c/settings` | Loads with six tabs: Profile, Account, Security, Notifications, Preferences, Privacy. More than the document’s “limited to personal details, contact, password/security, preferences”. |
| `/c/activity`, `/c/rewards`, `/c/referrals`, `/c/wishlist` | Load, but are outside the document’s consumer sidebar. |

### 3.3 Public / customer-facing experience

| Route | Result |
|---|---|
| `/c/qa-long-vcard` while logged in | Renders, but shows every section as “No details added yet.” |
| `/c/qa-long-vcard` after logout | **“Card not found.”** Console shows 401 from `/api/cards/by-slug/...`. |
| `/c/qa-business-card` | **“Card not found.”** |
| `https://mcomvcard.link/...` | **DNS does not resolve.** |
| `https://mcomvcard.app/...` | **DNS does not resolve.** |
| `/find-a-business`, `/find-a-business/:id` | Public business profile loads, but has no appointment-booking action. |
| `/t/:templateId` | Public template preview exists; it renders the builder preview, not a business card. |

### 3.4 Admin (unchanged visually, but the plumbing matters)

| Route | Result |
|---|---|
| `/admin/login` | Works with the seeded ADMIN account. |
| `/admin` | Loads. |
| `/admin/plans` | 3 plans (Bronze, Silver, Gold), all business audience. No consumer plans. |
| `/admin/vcard-management/business-vcard-templates` | Loads. After publishing one template it shows “Total Templates 1 · Published 1 · Businesses Using 1”, but the database `templates` table is still empty. The template exists only in the browser’s `localStorage`. |
| `/admin/card-management/business-card-templates` | Loads. 0 templates. The builder persists to `localStorage`, not a backend table. |
| `/admin/card-management/consumer-card-templates` | Loads. Same localStorage-only persistence. |
| Admin impersonation | **HTTP 500** (`res.cookie is not a function`). |

---

## 4. Compliance matrix against the document

Legend: **Meets** = usable as described; **Partial** = exists but incomplete or disconnected; **Missing** = not implemented; **Broken** = present but fails live.

### 4.1 Business dashboard

| Document requirement | Current state | Verdict |
|---|---|---|
| Sidebar: Dashboard, My VCard, My Card, Appointments, My Wallet, Notices & Updates, Settings only | Sidebar: Home, VCards, Cards, Customers, Rewards, Share, Exchange, Redeem, Membership, Friends & Family, Appointments, Campaigns, QR Code, Analytics, Wallet / Smart Money, Notifications, Reports, Help & Support, Settings | **Broken** |
| My VCard = long scrolling card | `/b/vcards` + `/b/vcards/:id`; long scrolling preview exists | **Partial** |
| Shows assigned Admin template, business branding, approved content, promotions | Inline preview uses `apiSections` when present, but falls back to GreenLeaf demo data; Admin template persistence is missing on live | **Broken** |
| Actions: View, Preview, Customise, Share, Print | View/Preview/Customise exist; Share uses dead `mcomvcard.app`; Print missing | **Broken** |
| Attached dynamic QR | QR sheet exists, but value uses dead `mcomvcard.app` | **Broken** |
| My Card = short business-card format | `/b/cards`; flip preview and QR sheet exist | **Partial** |
| Essential info: name, logo, contact, QR, Admin fields | Preview is built from VCard sections/templates, not a persisted Business Card template; shows grey card on live | **Broken** |
| Actions: View, Preview, Share, Print | View/Preview/Customize exist; Share goes to `/b/vcards`; Print is a toast; Download is a toast | **Broken** |
| Print both formats with dynamic QR | No VCard print; no card print; only separate QR page prints | **Missing** |
| No separate QR page | `/b/qr` is a sidebar page and Settings links to it | **Broken** |
| No separate Share/Exchange/Redeem pages | Sidebar has dedicated Share, Exchange, Redeem entries (they redirect into VCard centres) | **Broken** |
| Appointments: view, accept/confirm, reject/reschedule, completed/cancelled | View, confirm/complete, paid toggle exist; reject/reschedule/cancel missing; create fails without availability | **Partial** |
| My Wallet connected to Central Wallet | Central wallet service exists and is enabled; disconnected state is unhelpful | **Partial** |
| Notices & Updates from Admin | Notifications page exists; naming differs; no admin notice authoring verified | **Partial** |
| Simple Settings | Settings is a large grouped page that duplicates VCard, Card, Appointments, Rewards, Integrations, with dead actions | **Broken** |
| Business should see only what Admin assigned | Capability checks exist, but template assignment and Business Card templates are not persisted, and `required_membership_level` is ignored by the UI | **Partial** |

### 4.2 Consumer dashboard

| Document requirement | Current state | Verdict |
|---|---|---|
| Sidebar: Dashboard, My VCard, Family & Friends, My Wallet, My Appointments, Notices & Updates, Settings | Sidebar: Home, Cards, Wallet, Activity, Friends & Family, Membership, Notifications, Settings | **Broken** |
| My VCard is the main personal card | `/c/vcard` exists but is not in the sidebar; `/c/cards` is the visible “Cards” entry | **Broken** |
| Reflects membership level, approved design, features, benefits, campaigns, QR | Shows member data and wallet; layout is hard-coded, template ignored, membership progression not inside VCard | **Broken** |
| Share, Exchange, Redeem, QR inside the VCard | Implemented inside `/c/vcard` via action modal | **Meets** |
| No separate Share/Exchange/Redeem pages | No separate pages; good | **Meets** |
| Membership status and upgrade/progression inside My VCard | Separate `/c/membership` page; progression modal exists but not in VCard | **Partial** |
| Family & Friends: add eligible members, view status, share benefits, manage invitations, see benefits | Page and child-card model exist; entitlements are `0/0`; no invitation flow; requires existing Central account | **Partial** |
| My Wallet via Central Wallet | Correct architecture and copy; unlinked-account state shows 400 | **Partial** |
| My Appointments: upcoming, details, status, cancel/reschedule, previous | `/c/bookings` works for viewing; not in sidebar; no cancel/reschedule | **Partial** |
| Notices & Updates | Notifications page exists; naming differs | **Partial** |
| Simple Settings | Six tabs; more than the document asks for | **Partial** |

### 4.3 Cross-cutting requirements

| Requirement | Current state | Verdict |
|---|---|---|
| Admin template configuration drives fields, sections, buttons, features | VCard builder has full section/centre/lock model; live persistence missing; Business Card templates localStorage-only; consumer VCard hard-coded | **Broken** |
| Business and consumer see only functionality applicable to their membership | Business has capability gates and UI filtering; consumer entitlements and plan audiences are incomplete; legacy matrix and capabilities disagree | **Partial** |
| Admin changes a template → business sees updated design | Card sections are copied at claim time; no propagation/version update | **Missing** |
| No duplicate registration for the two business card formats | Shared business profile and cards; good | **Meets** |
| QR belongs inside each card | QR sheets exist inside VCard and Card; separate QR page still exists | **Partial** |
| Share/Exchange/Redeem belong inside each card | Centres exist inside VCard; separate sidebar entries remain | **Partial** |
| Printed QR opens the digital card | Domains dead and public page auth-protected | **Broken** |
| One identity, no duplicate pages | Three consumer card surfaces (`/c/cards`, `/c/vcard-templates`, `/c/card-designs`) plus `/c/vcard` | **Broken** |

---

## 5. Root causes and critical defects (P0)

### D1 — Public card links are not public

**Evidence:** the deployed `SharedCardPage` calls `api.get('/cards/by-slug/:slug')` (authenticated). `CardsController` is protected by `JwtAuthGuard`. Anonymous visitors get 401 → “Card not found”. Verified after logout.

**Impact:** customers cannot open a shared card or a scanned QR. This breaks the central product promise.

**Fix direction:** use the public endpoint already present in the local working tree (`GET /cards/public/:slug/resolved`) and remove all auth dependencies from the public card page. Add a public endpoint for Business Cards as well. Acceptance: anonymous incognito request to `/c/:slug` renders the card for both VCard and Business Card types.

### D2 — QR and share URLs point at dead domains

**Evidence:**

- `QR_PUBLIC_BASE_URL = 'https://mcomvcard.link/qr'` in `apps/api/src/modules/qr-codes/entities/qr-code.entity.ts:19`.
- `https://mcomvcard.app/${slug}` in `apps/web/src/pages/business/VCardDetailPage.tsx:169`.
- `https://mcomvcard.app/...` in the unused `DetailTabs.tsx`.
- Both domains have no DNS (`getent hosts` returns nothing).

**Impact:** every printed QR from the QR page and every copied VCard link is unusable.

**Fix direction:** derive public URLs from one configured `WEB_PUBLIC_URL` (or the request origin) and one canonical route. Configure a short-link domain only if it actually resolves and proxies to the app. Acceptance: scanning the generated QR in a private window opens the card.

### D3 — Admin templates are not persisted on the live environment

**Evidence:** publishing a template in the Admin VCard builder showed “Total Templates 1”, while `SELECT count(*) FROM templates` returned 0. The deployed builder writes to browser `localStorage`; the DB migration `AddVCardTemplateContent1712000000056` is not applied, and the `templates` table has no `template_code`/`content` columns.

**Impact:** Admin work is browser-local. A business logging in from another browser/machine sees no template. The whole “Admin creates, business receives” model fails.

**Fix direction:** commit and deploy the local `vcardTemplateApi.sync` work, apply migration 0056, and verify a published template appears in `templates` with `status='published'`, `content`, and `template_code`. Acceptance: publish in Admin → query DB → claim in Business in a different browser.

### D4 — Business Card templates are localStorage-only

**Evidence:** `apps/web/src/services/cardTemplateStore.ts` explicitly says “Persisted in localStorage.” `CardTemplateBuilderPage` publishes via `upsertCardTemplate(...)`, with no API call. `CardsPage` loads templates from `/templates` (the VCard template table), so My Card is actually using VCard templates.

**Impact:** Admin cannot create or assign a short Business Card template that a business can use. The two card formats are not distinct in data.

**Fix direction:** add backend persistence and assignment for Business Card templates (business and consumer), and have My Card read only Business Card templates. Acceptance: Admin publishes a short-card template → business sees it under My Card → applied design and QR render in a separate browser.

### D5 — Printing is not implemented; “Print” is a toast

**Evidence:**

- `CardsPage.tsx:386` `onClick: () => toast.success('Print sheet opened')`.
- `CardsPage.tsx:385` Download is also a toast.
- `VCardDetailPage` has no print action.
- No `window.print()` or `@media print` in the business/consumer card pages.
- Only `QRCodePage.tsx` really prints, and that page is meant to be removed.

**Impact:** the business cannot hand out or display a printed card; the required printed QR never exists.

**Fix direction:** add real print layouts for both formats, with the dynamic QR embedded, plus print CSS and a print/PDF action inside each card. Acceptance: browser print preview shows the full long VCard with QR; Business Card prints at 85 × 55 mm with QR; scanning the printed QR opens the card.

### D6 — Real cards fall back to demo GreenLeaf data

**Evidence:** `VCardDetailPage` uses `getVCardEditorContent(...)` when API sections are empty; `businessVCardEditorStore.ts` contains seeded GreenLeaf Coffee content. Live preview showed “GreenLeaf Coffee” for “QA Test Salon”.

**Impact:** a real business can see another business’s demo data. This is a trust and correctness failure.

**Fix direction:** remove demo fallbacks from production card rendering; render an explicit empty state or the real business profile. Keep demo data only in builder previews. Acceptance: a new business with no content sees its own name/empty fields, never GreenLeaf.

### D7 — Consumer My VCard ignores the assigned template

**Evidence:** `ConsumerMyVCardPage.tsx:22-23` builds sections from `SECTIONS` in the Admin `TemplateBuilderPage`; it maps profile fields into that fixed list and disables sections. It never reads the consumer’s claimed template/content.

**Impact:** Admin cannot control the consumer card design or sections; every consumer sees the same hard-coded layout.

**Fix direction:** materialise the assigned consumer template’s sections/content onto the consumer card, exactly like the business VCard path, and render those. Acceptance: publish two different consumer templates → two consumers see different section sets and content.

### D8 — Appointments are not end-to-end

**Evidence:**

- Public VCard and public business profile have no booking action.
- Business appointment creation fails with “Bookings require at least 24 hours notice” (form defaults to today) and then “No availability for the requested slot” (no availability configured).
- Business UI has Confirm/Complete and Paid only. The API has a `reschedule` endpoint but the UI does not call it.
- Consumer bookings page has no cancel/reschedule.
- Consumer `/c/bookings` is not in the sidebar.

**Impact:** the example in the document — customer books a salon appointment from the VCard, salon sees it — cannot happen.

**Fix direction:** add a public booking widget (service, date, time, submit), availability/service setup, business reject/reschedule/cancel, consumer cancel/reschedule request, and sidebar link. Acceptance: book anonymously → appears in business dashboard → accept/reschedule → consumer sees updated status.

### D9 — Consumer entitlements are not configurable

**Evidence:** `consumer.service.ts:199-200` reads `familyCards` / `friendCards` / `maxFamilyCards` / `maxFriendCards`, but `planCapabilitySchema.ts` has no such keys and no `audiences` metadata. Live consumer shows `0/0`. `maxAdditionalCards` is a business-only key with no consumer meaning.

**Impact:** Friends & Family and card allowances cannot be sold or granted through the Admin plan builder.

**Fix direction:** add consumer quotas with `audiences: ['consumer']`: consumer VCards, consumer cards, family cards, friend cards, e-card face value. Ensure the consumer service and UI read the same resolved variant. Acceptance: set 5 family cards on a plan → consumer sees 5 and can allocate 5.

### D10 — Two competing entitlement sources

**Evidence:** `VCardsPage` displays “Bronze plan” (legacy `getBusinessPermissions` matrix) next to “999 remaining” (capability resolver), on the same screen. `PLAN_LIMIT_MATRIX` still drives some displays; capabilities drive others.

**Impact:** the business sees contradictory limits and stale plan names.

**Fix direction:** make the resolved plan variant the single source for labels, quotas, feature visibility, and enforcement. Remove matrix-based display from business pages. Acceptance: one plan name and one quota appear everywhere.

### D11 — Admin template changes do not reach existing cards

**Evidence:** `claimTemplate` copies sections onto the card; `applyTemplate` only runs when the business/admin explicitly applies a template. There is no template version or update propagation.

**Impact:** “If Admin changes the template, the business sees the updated design” is false for cards already claimed.

**Fix direction:** add template versioning and either (a) resolve design live from `template.content` plus card overrides, or (b) propagate published updates to linked cards while preserving approved edits. Acceptance: publish a section order/colour/content change → existing linked card reflects it after refresh.

### D12 — Admin impersonation is broken

**Evidence:** `res.cookie is not a function` at `admin-impersonation.controller.ts` because the response is injected with `@Param()`.

**Impact:** support and QA cannot safely enter a business/consumer account. This also makes it harder to reproduce the issues in this report.

**Fix direction:** use `@Res({ passthrough: true })` and set the refresh cookie correctly. Acceptance: Admin can impersonate and stop impersonating.

### D13 — Deployment process is incomplete

**Evidence:** VPS is clean at `a8b1d9c`; local has 30 changed/new files; migration 0056 is unapplied; web and API builds are from 2–3 Nov.

**Impact:** fixes already written are not live; any roadmap that assumes the local code is deployed will double-count work.

**Fix direction:** commit, review, migrate, build, deploy, and re-run the P0 acceptance tests before starting new feature work.

---

## 6. High-priority gaps (P1)

### 6.1 Sidebar and page consolidation

The current sidebars expose the old operations console. The document’s final scope is much smaller.

**Business — target**

| Sidebar | Route | Notes |
|---|---|---|
| Dashboard | `/b/dashboard` | Simple “what I have” overview |
| My VCard | `/b/vcards` | The long card; primary entry |
| My Card | `/b/cards` | The short card; primary entry |
| Appointments | `/b/appointments` | Only if enabled by plan/template |
| My Wallet | `/b/wallet` | Central Wallet view |
| Notices & Updates | `/b/notifications` | Rename |
| Settings | `/b/settings` | Profile, contact, preferences, security only |

Remove from the main sidebar (keep routes as redirects or move them inside cards/wallet): Share, Exchange, Redeem, QR Code, Customers, Rewards, Campaigns, Analytics, Reports, Integrations, Help & Support, Membership, Friends & Family.

**Consumer — target**

| Sidebar | Route | Notes |
|---|---|---|
| Dashboard | `/c/dashboard` | Simple overview |
| My VCard | `/c/vcard` | Primary personal card |
| Family & Friends | `/c/family` | Keep |
| My Wallet | `/c/wallet` | Keep |
| My Appointments | `/c/bookings` | Add to sidebar; rename route or label |
| Notices & Updates | `/c/notifications` | Rename |
| Settings | `/c/settings` | Reduce tabs |

Remove/merge: Cards (`/c/cards`), VCard Templates (`/c/vcard-templates`), Card Designs (`/c/card-designs`), Activity, Membership, Referrals, Wishlist. Some can live inside My VCard/My Wallet, but they must not be separate primary destinations.

### 6.2 Naming and language

- “VCards” → **My VCard**
- “Cards” → **My Card** (business) / merged into **My VCard** (consumer)
- “Notifications” → **Notices & Updates**
- “My Business Card” → **My Card**
- “Wallet / Smart Money” → **My Wallet** (keep Smart Money as a subtitle)
- “Home” → **Dashboard**
- “Friends & Family” business page → remove or rename; the document assigns this feature to consumers

### 6.3 Business Home

The current Home is a dense operations dashboard with alerts, activity, campaigns, reports, analytics, and quick actions. The document’s success test is simpler:

> “I have a long VCard. I have a short printable card. I can customise approved fields. I can share and print both. Customers can scan my QR. Customers can book appointments. I can manage appointments. I can access my wallet and updates.”

Design the Home around those two cards and the next action, not around CRM metrics. Remove the “Could not load your plan” error and stale “No active membership” when access is granted.

### 6.4 Consumer Home

Reduce to: My VCard, membership status/progression, Family & Friends summary, wallet summary, next appointment, notices. Remove the four-stat strip and the rewards/campaigns/nearby-offers density unless the document explicitly wants them on Home.

### 6.5 Family & Friends

- Make the consumer allowance come from the plan variant.
- Add a real invitation flow (email invite / pending invitation) rather than requiring the recipient to already exist in Central.
- Show per-person access status and which benefits are shared.
- Remove the business-side Friends & Family page from the business sidebar.

### 6.6 Settings

- Business: business profile, contact, opening hours/location, account preferences, password/security. Remove VCard/Card/Appointments/Rewards/Integrations groups or make them deep links to the relevant card.
- Consumer: profile, contact, password/security (delegated to Central), preferences. Remove or collapse the extra tabs.
- Remove dead toasts that claim an action happened when it did not.

### 6.7 Wallet disconnected state

When `MCOM_WALLET_ENABLED=true` but the user has no `mcom_user_id`, show a clear “Connect your MCOM account to see your wallet” state with a CTA, not `—` and silent 400s. The same applies to consumer `/c/wallet`.

### 6.8 Admin plan audiences and consumer plans

- Add `audiences` metadata to every quota and feature flag.
- Add consumer-only quotas.
- Stop showing business controls on consumer plans.
- Add at least one consumer plan definition so the consumer dashboard can be configured and tested.
- Keep the Admin UI visually unchanged; this is data/contract work.

### 6.9 Template assignment and membership eligibility

- `apiTemplateToBiz` hard-codes membership support to all tiers; `required_membership_level` is ignored.
- There is no per-business assignment record; every published template is available to every eligible business.
- Decide whether the model is “membership-wide availability” or “explicit assignment”. The document says “assigned or made available”, so either is acceptable, but the UI and enforcement must match.

### 6.10 QR scan rules

The separate QR page reads scan options from `loadMembershipPricing()` (`localStorage`), while the plan variant is the real entitlement source. Remove the QR page and move scan rules into My VCard/My Card, reading the capability/plan configuration.

---

## 7. Roadmap

The order below is deliberate: first make the current work real, then make the card journey work, then simplify the interface, then harden.

### Phase 0 — Stabilise the deployment (blocking)

**Goal:** the live site runs the code being reviewed and the database matches it.

Tasks:

1. Commit/review the 30 local changes; run the test suite.
2. Apply migration `1712000000056-AddVCardTemplateContent`.
3. Build API and web; deploy both; restart `vcard-api`; verify a clean boot (rotate/archive the 505 MB error log first).
4. Verify `templates` has `template_code` and `content`.
5. Re-run the P0 acceptance tests in section 9.

**Done when:** VPS commit matches the reviewed commit, migration is listed in `migrations`, API boots without exceptions, and public card resolution uses the public endpoint.

**Size:** S (mostly deployment), but blocking.

---

### Phase 1 — Make the two business cards real (P0)

**Goal:** Admin publishes a template; a business sees it, customises permitted fields, shares it, prints it, and a customer can open it anonymously.

Tasks:

1. **Persist VCard templates** (finish Phase 0 work) and **persist Business Card templates** to a backend table.
2. **Distinct template types:** business VCard, business card, consumer VCard. Do not let My Card consume VCard templates.
3. **Assignment model:** publish → available/assigned to the correct membership or business. Enforce `required_membership_level`.
4. **Render real data only:** remove GreenLeaf/demo fallbacks from production; render the business profile and template content.
5. **Fix all public URLs:** one canonical public base URL; no `mcomvcard.app`, no `mcomvcard.link` unless configured.
6. **Public anonymous access:** `/c/:slug` and any short-link route must resolve both card types without auth.
7. **Real print** for both formats with embedded dynamic QR; remove fake Print/Download toasts.
8. **Share/QR inside each card:** QR sheet and share action in My VCard and My Card; no separate QR/Share/Exchange/Redeem sidebar entries.
9. **Template update propagation:** published template changes reach linked cards (version or live resolution).

**Acceptance:**

- Admin publishes a long VCard template and a short card template.
- Business logs in from a different browser and sees both.
- Business edits only unlocked fields.
- Business prints both; printed QR scans to the correct public card.
- Anonymous customer opens the shared link and sees the business’s real data.
- Admin changes a template section; the existing card reflects the change.

**Size:** L.

---

### Phase 2 — Complete appointments and consumer entitlements (P0/P1)

**Goal:** the document’s salon example works end-to-end.

Tasks:

1. **Public booking widget** on the business VCard when the section/template/plan enables appointments: service, date, time, submit, confirmation.
2. **Availability and service setup** accessible from Appointments/Settings (not a dead toast).
3. **Business actions:** confirm, reject, reschedule, cancel, complete, paid toggle.
4. **Consumer actions:** view upcoming/past, cancel request, reschedule request.
5. **Default dates respect lead time** (e.g. first selectable date = today + booking rule).
6. **Sidebar link** for consumer My Appointments.
7. **Consumer plan quotas:** `familyCards`, `friendCards`, `consumerVCards`, `consumerCards`, `eCardFaceValue` with audience metadata.
8. **Friends & Friends invitation flow** and entitlement enforcement.

**Acceptance:**

- Anonymous customer books from a VCard.
- Appointment appears in the business dashboard.
- Business accepts/reschedules; consumer sees the updated status.
- Consumer cancels; business sees cancellation.
- A plan with 5 family cards grants 5; a plan with 0 blocks the action with an upgrade prompt.

**Size:** L.

---

### Phase 3 — Simplify the dashboards (P1)

**Goal:** the visible product matches the document’s sidebar and success tests.

Tasks:

1. Replace business sidebar with the seven-item structure.
2. Replace consumer sidebar with the seven-item structure.
3. Rename labels/routes as in section 6.2.
4. Redirect or remove old destinations; keep deep links working where practical.
5. Remove business Friends & Family from the sidebar; move benefits to My VCard or remove.
6. Merge consumer `/c/cards`, `/c/vcard-templates`, `/c/card-designs` into My VCard.
7. Simplify Business Home and Consumer Home.
8. Simplify Settings.
9. Rename Notifications to Notices & Updates and ensure Admin notices reach both dashboards.
10. Remove the separate QR page and QR/Share/Exchange/Redeem sidebar entries; keep the functionality inside cards.

**Acceptance:** a new business and a new consumer can complete the document’s “What success should look like” checklist without leaving the seven sidebar entries.

**Size:** M–L.

---

### Phase 4 — Quality, operations, and polish (P2)

Tasks:

1. Fix Admin impersonation (`res.cookie` bug).
2. Rotate PM2 logs and add log rotation.
3. Fix/verify the `currencies` migration history and run a clean startup check.
4. Graceful disconnected-wallet state in both dashboards.
5. Remove unused `DetailTabs` and other dead code.
6. Add tests:
   - public card access (anonymous, both types)
   - QR URL generation
   - print layout snapshot/manual checklist
   - template publish → business claim
   - template update → card refresh
   - appointment lifecycle
   - consumer family quota boundaries
   - plan audience filtering
7. Accessibility and mobile checks for the two card pages and print layouts.
8. Add a smoke test that runs after every deploy: publish template → claim → open anonymous → scan QR → print.

**Size:** M.

---

## 8. Target Admin configuration contract (UI unchanged)

The Admin screens can stay visually as they are, but the following contract must hold.

### 8.1 Template types

| Template type | Used by | Must persist | Must drive |
|---|---|---|---|
| Business VCard (long) | Business My VCard | Yes | Section order, content, locked/editable fields, centres, QR/button/feature visibility |
| Business Card (short) | Business My Card | Yes | Front/back layout, fields, QR, print size |
| Consumer VCard | Consumer My VCard | Yes | Section order, content, membership block, Share/Exchange/Redeem centres |
| Consumer Card (short, if kept) | Consumer | Yes, if in scope | Card inventory/loyalty display |

### 8.2 Per-template configuration

- Name, code, status (draft/published/archived), audience.
- Membership eligibility (or explicit business assignment).
- Sections and order.
- Per-section locked/editable state.
- Field-level edit permissions.
- Centre configuration (Share, Exchange, Redeem).
- Feature buttons (Share, Exchange, Redeem, QR, Appointment, Password).
- Promotional blocks, season/campaign associations.
- Print settings (long format pagination; short format 85 × 55 mm + bleed).
- Version and publish timestamp.

### 8.3 Per-plan configuration

- Quotas with audience metadata:
  - business: `maxVCards`, `maxBusinessCards`, `maxAdditionalCards`
  - consumer: `consumerVCards`, `consumerCards`, `familyCards`, `friendCards`, `eCardFaceValue`
- Feature flags with audience metadata.
- One resolved variant is the single source of truth for:
  - sidebar visibility
  - route guards
  - create/claim/allocate limits
  - quota labels
  - QR scan rules
  - report exports
- No page may read `PLAN_LIMIT_MATRIX` for display once the variant is resolved.

### 8.4 Propagation

- Publishing a template update must either:
  - resolve the design/content live from the template at render time, with card-level overrides, or
  - version the template and apply the new version to linked cards while preserving approved edits.
- The business should see the new design after refresh; no manual “Change Template” step should be required for Admin-driven changes.

---

## 9. End-to-end acceptance script

Run this on a fresh staging environment (or a cleaned live environment) after each phase.

### A. New business

1. Create a business with a Gold (or equivalent) membership.
2. Admin publishes one long VCard template and one short Business Card template.
3. Business logs in from a different browser/device.
4. Business sees exactly two cards: **My VCard** and **My Card**.
5. Business opens My VCard: sees its own name/logo/contact, not demo data.
6. Business edits an unlocked field; locked fields are read-only.
7. Business taps Print on My VCard: print preview shows the full scrolling card + QR.
8. Business taps Print on My Card: 85 × 55 mm print preview + QR.
9. Business copies the share link; an anonymous browser opens it and sees the card.
10. Business scans the printed QR with a phone; the card opens.
11. Admin changes a section and republishes; the business refreshes and sees the change.

### B. Customer booking

1. Customer opens a business VCard anonymously.
2. Appointment section is visible only if the plan/template enables it.
3. Customer selects a service, date, and time; submits.
4. Customer sees confirmation.
5. Business sees the pending appointment.
6. Business accepts; customer sees confirmed.
7. Business reschedules; customer sees the new time.
8. Customer requests cancellation; business sees it.
9. Completed/cancelled history is visible on both sides.

### C. New consumer

1. Consumer logs in; sidebar has exactly Dashboard, My VCard, Family & Friends, My Wallet, My Appointments, Notices & Updates, Settings.
2. My VCard uses the Admin-assigned consumer template.
3. Membership level, status, and progression are visible inside My VCard.
4. Share/Exchange/Redeem/QR work inside the VCard.
5. Family & Friends shows the allowance from the plan; adding a member works; invitation/status is clear.
6. My Wallet shows the Central Wallet state or a clear “connect” state.
7. My Appointments lists upcoming and past, with cancel/reschedule request.
8. Notices & Updates shows Admin notices.
9. Settings is limited to profile, contact, preferences, security.

### D. Failure/edge cases

- Anonymous user opens a deleted/invalid slug → friendly “card not found”, no 401 console spam.
- Business on a plan without appointments → no appointment section/sidebar entry.
- Business at VCard limit → create/claim blocked with an upgrade message.
- Consumer at family limit → add blocked with an upgrade message.
- Wallet not linked → clear CTA, no silent 400.
- Template has an empty section → empty state, never demo data.
- Old share links and QR codes → still resolve after the route cleanup.

---

## 10. What to keep

The roadmap is not a rewrite. These pieces are worth preserving:

- The **locked/editable section model** in the business VCard and card editors.
- The **flip-card preview** and 85 × 55 mm card renderer.
- The **dynamic QR engine**, scan statistics, and download/print primitives.
- The **Central Wallet** service and the “owned by MCOM Rewards / MCOM Mall” copy.
- The **child-card / family** data model and the add-member wizard.
- The **notification** infrastructure.
- The **CapabilityGuard / useCapabilities** enforcement layer.
- The **Admin plan builder** data-entry surface.
- The **consumer VCard action modal** (Share/Exchange/Redeem) — it is the closest part to the target experience.

---

## 11. Open decisions

These need a product decision before or during Phase 1/3:

1. **Business pages outside the document’s sidebar** — Customers, Rewards, Campaigns, Analytics, Reports, Integrations, Help, Membership. Remove from the sidebar, hide behind a “More” menu, or keep for a later phase? The document’s final scope says no.
2. **Business Friends & Family** — remove entirely, or repurpose as “team cards”? The document assigns F&F to consumers.
3. **Print output** — browser print only, or generated PDF download as well? Long VCard pagination needs a defined format.
4. **Short-card QR target** — should My Card’s QR open the long VCard, a dedicated short-card landing page, or the business profile?
5. **Domain strategy** — configure `mcomvcard.link` and `mcomvcard.app`, or standardise on `mcomvcard.centralhubsolution.com` / a new canonical domain?
6. **Template assignment** — membership-wide availability or explicit per-business assignment? The document allows either, but the schema and UI must agree.
7. **Consumer family invitations** — require an existing Central account, or add email invitations with a pending state?
8. **Consumer short card** — is the consumer “card inventory” (store/loyalty/rewards cards) in scope, or should everything collapse into My VCard + My Wallet?
9. **Reviews/referrals/wishlist/activity** — keep, hide, or move inside My VCard/My Wallet?

---

## 12. QA data and cleanup

To exercise the dashboards, the following temporary changes were made on the live database:

- Enabled the seeded test accounts for QA:
  - `owner@example.com`: set business role/access/membership level.
  - `user@example.com`: set customer role and added the `CUSTOMER` role.
- Created a temporary business “QA Test Salon”.
- Created one temporary published VCard template.
- Claimed one temporary Business VCard and one temporary Business Card via the API.
- Created a temporary QR code while testing the QR page.

These were QA artifacts, not product data. **They have been removed and the seeded accounts restored to their pre-audit state.** Live counts after cleanup: 0 businesses, 0 cards, 0 templates. The live routes and links referenced above therefore no longer resolve to QA records; the findings remain valid and can be reproduced on staging.

---

## 13. Route coverage

Top-level routes were opened on the live site. Deep editor routes were inspected in code but not always exercised because the live database had no persisted fixtures; they should be covered in the Phase 1 test pass.

| Area | Routes opened live | Notes |
|---|---|---|
| Business | `/b/dashboard`, `/b/vcards`, `/b/vcards/:id`, `/b/cards`, `/b/cards/:id`, `/b/customers`, `/b/rewards`, `/b/rewards/issue`, `/b/rewards/campaigns`, `/b/rewards/coupons`, `/b/rewards/cashback`, `/b/rewards/gift-cards`, `/b/family`, `/b/appointments`, `/b/analytics`, `/b/notifications`, `/b/wallet`, `/b/qr`, `/b/membership`, `/b/settings`, `/b/help`, `/b/reports` | `/b/vcards/:id/edit` and `/b/cards/:id/edit` inspected in code only. `/b/reports` loaded; export actions were not run. |
| Consumer | `/c/dashboard`, `/c/cards`, `/c/wallet`, `/c/activity`, `/c/family`, `/c/membership`, `/c/notifications`, `/c/settings`, `/c/vcard`, `/c/vcard-templates`, `/c/card-designs`, `/c/wishlist`, `/c/bookings`, `/c/rewards`, `/c/referrals` | `/c/family/:id`, `/c/cards/:designId/edit`, `/c/vcard-templates/:id/edit` inspected in code only. |
| Public | `/c/qa-long-vcard` (authenticated and anonymous), `/c/qa-business-card`, `/find-a-business/:id`, `/t/:templateId` | Public card reproduction used temporary QA records; records were removed after the audit. |
| Admin | `/admin/login`, `/admin`, `/admin/plans`, `/admin/vcard-management/business-vcard-templates`, `/admin/vcard-management/template-builder`, `/admin/card-management/business-card-templates`, `/admin/card-management/consumer-card-templates`, `/admin/vcard-management/consumer-vcard-templates`, `/admin/templates` | Admin is out of scope for redesign; only template/plan plumbing was checked. |

---

## 14. Phase 0 local execution log (11 December 2026)

Scope: **local only**. The VPS was not touched and nothing was deployed.

### Environment used

| Item | Value |
|---|---|
| Isolated PostgreSQL cluster | `/tmp/opencode/mcom-pg`, port `55432` (PostgreSQL 18.3) |
| Database | `mcomvcard` |
| Migrations applied | 61, including `AddVCardTemplateContent1712000000056` |
| Seed data | Admin + seeded owner/user/staff + Bronze/Silver/Gold plans |
| Local API | `http://localhost:9024/api` |
| Local web | `http://localhost:9023` |
| Local Redis | existing local Redis on `6379` |

### Results

| Check | Result |
|---|---|
| `git diff --check` | Clean |
| `pnpm --filter api test -- --runInBand` | **PASS** — 15 suites, 249 tests |
| `pnpm build:api` | **PASS** |
| `pnpm build:web` | **PASS** |
| Migration chain from empty DB | **PASS** — 61 migrations, `templates.template_code` and `templates.content` exist |
| Seed | **PASS** — admin + 3 business plans |
| Admin publishes a VCard template | **PASS** — row persisted with `template_code = BVT-000001`, `content` JSON, 28 sections |
| Business My Templates | **PASS** — shows the published template and no longer crashes |
| Business VCard detail | **PASS (local)** — renders template content and the real business name; no GreenLeaf fallback on this path |
| Anonymous public API | **PASS** — `GET /api/cards/public/local-qa-vcard/resolved` returns `200` without auth |
| Old authenticated public route | Confirms the regression: `GET /api/cards/by-slug/local-qa-vcard` returns `401` |
| Consumer dashboard | **PASS** — loads with the seeded customer |
| QR creation | **FAIL (known Phase 1)** — still returns `https://mcomvcard.link/qr/...` |
| Print actions | **FAIL (known Phase 1)** — still toast-only |
| Public card rendering | **FAIL — new finding** (see below) |

### New findings from the local run

1. **Public card view does not understand the new section content shape.**
   - `/c/local-qa-vcard` resolves and loads anonymously, but the page renders raw metadata such as `order 1 body centre header label` instead of the section values.
   - It also logs repeated `Encountered two children with the same key: services` warnings.
   - Cause: `SharedCardView.contentRows()` flattens the entire `section.content` object, including new builder metadata, and multiple sections map to the same `ProtectedSectionKey`.
   - This is a customer-facing regression introduced/exposed by the new persisted template content. Fix before deploying the current working tree.

2. **Local testing must use `http://localhost:9023`, not `http://127.0.0.1:9023`.**
   - `apps/web/.env` points `VITE_API_URL` at `http://localhost:9024/api`.
   - Mixing `127.0.0.1` for the page and `localhost` for the API breaks admin/user refresh cookies and produces spurious 401s.
   - This is a local-dev configuration issue, not a live product bug.

3. **Admin session survives hard reload on `localhost`.**
   - After switching to `http://localhost:9023/admin/login`, a full reload of `/admin/vcard-management/business-vcard-templates` restored the admin session correctly.

### Recommendation

**Do not deploy the current working tree yet.** The template persistence and anonymous public API are working, but the public card view needs to render the new content shape before customers see it. That fix belongs at the start of Phase 1.

The working tree was **reviewed, built and tested but not committed**.

---

## 15. Phase 1 local implementation log (11 December 2026)

Scope: **local only**. Nothing was deployed to the VPS and nothing was committed.

### Implemented

| Area | Change |
|---|---|
| Public VCard rendering | New `PublicBusinessCardView` renders `BUSINESS_VCARD` with the real Admin template sections/centres through `ScrollingVCard`, and `BUSINESS_CARD` as a front/back 85 × 55 mm card. |
| Public content mapping | Added `vcardSectionMapping.ts` so business pages, public pages and the consumer page all map API sections the same way. |
| Public URLs | Added `publicUrls.ts`; VCard share/QR, card QR, invite links and `DetailTabs` no longer use `mcomvcard.app` or `mcomvcard.link`. |
| Dynamic QR routing | Added `/qr/:id` (`QRResolvePage`) which resolves the QR through the API and redirects to the card. Backend QR URLs now derive from `WEB_PUBLIC_URL`. |
| Real printing | Added `PrintArea`, `VCardPrintSheet`, `CardPrintSheet`, `QrImage` and print CSS. My VCard prints the long card with QR; My Card prints both faces at 85 × 55 mm with QR. Fake Print/Download toasts removed. |
| Short-card templates | Added `templates.kind` (`vcard` / `card`) and backend sync from the Admin Card Template Builder. My Card now reads only `kind = card` templates; My VCard reads only `vcard`. |
| Card section uniqueness | Migration `AddCardSectionFaceUnique` scopes uniqueness to `(card_id, schema_id, face)`, so front/back templates can reuse section schemas without a 500. |
| Template propagation | `refreshCardsForTemplate` runs after an Admin publish and updates linked cards’ structure/order/name while preserving business-entered values. |
| Membership eligibility | VCard templates now respect `required_membership_level` with tier hierarchy (a Gold business can claim Bronze/Silver/Gold templates). |
| Consumer claim | Claiming a business card now copies its sections/centres onto the consumer card; claiming a template materialises the template payload. Existing claims are backfilled. |
| Consumer My VCard | The consumer page prefers the assigned card/template sections and only falls back to the old layout when no card exists. |
| Demo data removal | Business VCard detail and card detail/editor no longer merge the GreenLeaf demo state into real API cards. |

### Migrations added

- `1712000000057-AddTemplateKind`
- `1712000000058-AddCardSectionFaceUnique`

Both applied successfully to the local isolated database.

### Verified locally

| Check | Result |
|---|---|
| `pnpm build:api` | **PASS** |
| `pnpm build:web` | **PASS** |
| API tests | **PASS** — 249 tests |
| Admin publishes a short card | **PASS** — `BCT-000001`, `kind = card`, 38 builder sections |
| Business My Card list | **PASS** — QA Short Card appears in the template chooser |
| Business My Card render | **PASS** — short-card front renders; print root contains card + QR |
| Business My VCard render | **PASS** — real template content, no GreenLeaf fallback |
| Public VCard `/c/local-qa-vcard` | **PASS** — real sections and centres, no console errors |
| Public short card `/c/local-qa-business-card` | **PASS** — front/back card + QR |
| QR `/qr/:id` | **PASS** — redirects to `/c/local-qa-vcard` |
| Admin republish propagation | **PASS** — linked card `last_admin_update` changed |
| Consumer claim + My VCard | **PASS** — claimed card received 33 sections / 5 centres; `/c/vcard` rendered assigned sections |
| Admin fresh-browser template list | **PASS** — clearing `localStorage` still shows BCT-000001, imported from the API |
| Print visual QA | **PASS** — long VCard sheet shows real content + valid QR; short-card sheet shows front/back at 85 × 55 mm + QR |
| Consumer membership panel | **PASS** — current/next level and progression modal render inside My VCard |
| Consumer fallback notice | **PASS** — consumers without an assigned custom template are told they are on the default layout |

### Phase 1 decisions made

1. **Assignment model:** membership-wide availability is the default for this phase. A Gold business can claim Bronze/Silver/Gold VCard templates; explicit per-business assignment is deferred.
2. **Template propagation:** Admin updates refresh structure, names, order and new fields; business-entered values win. Locked-section overwrite semantics still need product sign-off.
3. **Consumer fallback:** consumers without a claimed card receive the default card layout plus a clear notice, rather than a broken page.

### Remaining Phase 1 gaps

1. Explicit per-business template assignment (`business_templates` join) is not implemented. Current behaviour is membership-wide availability.
2. Template propagation overwrite policy for locked Admin sections needs product sign-off.
3. Public VCard currently renders inside the phone-frame preview; the final customer page presentation should be reviewed.
4. QR routes depend on `WEB_PUBLIC_URL` being correct in the deploy environment.
5. The long VCard print sheet can be very long; A4 pagination and page-break polish should be reviewed with a real printer/PDF.
6. Appointments, wallet, Family & Friends entitlements and sidebar consolidation remain in later phases.

---

## 16. Bottom line

The document describes a simple product: **Admin creates, the business receives two cards, the consumer receives one card, and the activities live inside those cards.**

The codebase already contains most of the raw materials. What is missing is the connective tissue and the discipline to keep the surface small:

1. Persist what Admin creates.
2. Make public links and QR codes actually public and actually resolvable.
3. Render real data from the assigned template, never demo data.
4. Implement real printing with the QR.
5. Finish the appointment and family flows.
6. Then remove the extra sidebar destinations so the product feels as simple as the document promises.

Until Phase 1 is complete, the product should not be presented to businesses or consumers as ready.
