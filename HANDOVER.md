# MCOMVCard — Handover (Teamwork run stopped 2026-12-13 ~15:58 local)

> **Continuation update (2026-12-13, later):** The open items in §5 were
> completed. Gate 1 and Gate 2 now pass, the full command sequence in §5.3 was
> re-run green, and the subcard lock/unlock flow was verified in a real browser.
> See `REMEDIATION_STATUS.md` for the final command results, per-`SEC` status and
> intentional exclusions. A committed `pnpm test:routes` audit now checks every
> Admin/Business/Consumer sidebar route at desktop and 375×812. The historical
> notes below are kept unchanged.

All agents were terminated. Nothing is committed: every change is **uncommitted** on branch
`fix/fresh-user-simplification` (HEAD `84a6c1a`). That's 405 files changed (+22k / −32k), plus about 45 new untracked files.

## 1. Source of truth documents
| File | Purpose |
|---|---|
| `BLUEPRINT_AUDIT_REPORT.md` (repo root) | The audit report, written before any edits. It covers blueprint gaps, mock/hardcoded data, security items `SEC-01…SEC-22`, and typography/UX findings. **Use it as the checklist.** |
| `~/.gemini/antigravity/brain/105eca76-a354-49a6-b52b-64a67b28f4a8/scratch/.agents/teamwork/orchestrator_1/SPEC.md` | The implementation spec: gap analysis, milestones M0–M8, contracts to keep. |
| `.../orchestrator_1/BASELINE.md` | The state before any edits, including ports, credentials, and the original test results. |
| `.../orchestrator_1/GATE_RESULT.md` | The last full verification run (see §4). |

## 2. Milestone status
| Milestone | Scope | Status |
|---|---|---|
| M0 | Audit report | ✅ Done |
| M1 | Schema, migrations `…061`–`…064`, entities, module wiring, seed | ✅ Done |
| M2 | Core, auth, finance, security hardening | ✅ Done |
| M3 | Actions (Share/Exchange/Redeem), eCards, Dynamic QR, admin control plane, Coming Soon | ✅ Done |
| M4 | Frontend services, mock removal, route split (`apps/web/src/routes/`) | ✅ Done |
| M5 | Admin dashboard | ✅ Done |
| M6 | Business, Consumer, and Public VCard UIs | ✅ Done |
| M7 | Typography/UX pass (no text below 12px) | ✅ Done |
| **M8** | Build, tests, browser E2E, Gate 1 and Gate 2 | ⚠️ **In progress.** Gate 1 FAILED on one item (§4). Gate 2 (security/concurrency) was being worked on when the run stopped. |

## 3. What was added or changed (where to look)
**Backend (`apps/api/src`)**
- Migrations: `1712000000061-ConfigurableMembershipsAndProgression`, `…062-SubcardLockingAndECardEnhancements`, `…063-DynamicQrActionsAndComingSoon`, `…064-AlterVoucherTitleLength`.
- New controllers:
  - `admin/admin-coming-soon.controller.ts`, `admin/admin-qr.controller.ts`, `admin/admin-subcards.controller.ts`, `admin/entities/`
  - `shares/exchanges.controller.ts`, `shares/redeem.controller.ts`
  - `vouchers/ecards.controller.ts`
  - `coming-soon/` module
- New entities:
  - `consumer/entities/progression-rule.entity.ts`, `consumer-progression-event.entity.ts`
  - `shares/entities/shareable-content.entity.ts`, `contact-exchange.entity.ts`
- Security work:
  - Ownership/public-DTO checks on businesses.
  - `@Throttle` on the auth and PIN-unlock endpoints.
  - `mcom-crypto.util.ts` now fails fast when the key is missing (the `'mcom-default-dev-key'` fallback was removed).
  - `timingSafeEqual` in `SystemApiKeyGuard`.
  - The direct-handshake JWT now pins `algorithms:['HS256']`.
  - Fixed route order in `WishlistsController`.
  - Atomic/locking updates in events and campaign redemption.
  - Transactional webhook idempotency.
  - New `mail/html-escape.util.ts` for XSS in emails.
- New tests:
  - `cards/blueprint-parity-regression.spec.ts`, `gate2-security-concurrency.spec.ts`
  - `child-cards.service.spec.ts`, `shares.service.spec.ts`, `vouchers.service.spec.ts`, `admin-settings.controller.spec.ts`
  - `test/blueprint-security.e2e-spec.ts`

**Frontend (`apps/web/src`)**
- Mock stores deleted:
  - `services/mockData.ts`, `businessStore.ts`, `consumerMembership.ts`, `consumerPricingStore.ts`, `membershipPricingStore.ts`
  - `pages/admin/vcard-management/{business,consumer}VCardData.ts`
- New pages:
  - Admin: `admin/ecards/`, `admin/subcards/`, `admin/integrations/`, `admin/qr-management/QRSettingsPage.tsx`, `admin/settings/SectionSettingsPage.tsx`, `admin/system-info/SystemStatusPage.tsx`
  - Business: `business/{CatalogPage,DynamicQrPage,ECardsPage}.tsx`
  - Consumer: `consumer/{ConsumerActionsPage,ConsumerECardsPage,ConsumerProgressPage}.tsx`
  - Public: `public/NotFoundPage.tsx`
- New services and components: `services/comingSoon.ts`, `components/common/ComingSoonSection.tsx`, `routes/`.
- Browser E2E: `e2e/blueprint-flows.spec.ts` (Admin, Business, Consumer, and Public journeys, with console-error, mobile-overflow, and ≥12px font checks).

## 4. Last verification (Gate 1, 14:47Z) and checks after the stop
| Command | Result |
|---|---|
| `pnpm build` | ✅ |
| `pnpm check:demo` | ✅ |
| `pnpm --filter api test` | ✅ 29 suites, 346 tests |
| `pnpm --filter api test:e2e` | ✅ 5 suites, 62 tests |
| `pnpm test:print` | ✅ 2/2 |
| `pnpm test:a11y` | ✅ 6/6 |
| `pnpm smoke` | ✅ 11/11 |
| `npx playwright test e2e/blueprint-flows.spec.ts` | ❌ 3 passed, 1 failed (Consumer) |
| `tsc --noEmit` on api and web (re-run at handover) | ✅ both exit 0 |

Many files changed **after** Gate 1, so the earlier results are out of date: activity.service, admin-users controller and spec, admin-subcards, admin-auth, cards.service, blueprint-parity spec, child-cards module/service, migration 064. **Re-run everything.**

## 5. Open items: do these next
1. **Gate 1 blocker: `/c/wallet` returns 400.** `ConsumerWalletPage.tsx` (also `ConsumerECardsPage.tsx` and `ConsumerActionsPage.tsx`) calls `paymentsService.getWallet()` (`apps/web/src/services/payments.ts:43`, `GET /api/v1/payments/wallet`) every time the page loads. For consumers not linked to MCOM (for example seeded `user@example.com`), the API returns 400 "Account is not linked to MCOM Solutions". **Fix:** make the API return 200 with `{ linked:false }` for unlinked users (`apps/api/src/modules/finance/wallet.controller.ts` / `wallet.service.ts`), or have the page check link status first and skip the call. Then show a "Connect MCOM wallet" empty state. After that, `blueprint-flows.spec.ts` should pass.
2. **Gate 2 (security/concurrency):** finish and verify `gate2-security-concurrency.spec.ts` and `test/blueprint-security.e2e-spec.ts`. Go through `SEC-01…SEC-22` in the audit report and confirm each one is fixed, especially server-side enforcement of subcard lock, entitlement limits, and eCard redemption rules (expiry, minimum spend, eligible business/location, no double-redeem).
3. **Re-run the whole suite** in this order: `pnpm build && pnpm check:demo && pnpm --filter api test && pnpm --filter api test:e2e && pnpm test:print && pnpm test:a11y && npx playwright test e2e/blueprint-flows.spec.ts && pnpm smoke`. The login endpoint is throttled to 10 requests/min, so wait about 65s between Playwright suites or you'll get 429s.
4. **Manual browser pass** on desktop and at 375×812:
   - Admin: levels/tiers config, subcard unlock, eCards, QR schedule, Coming Soon toggles, reports, activity log.
   - Business: issue a VCard and eCard to a consumer, Dynamic QR, catalog.
   - Consumer: allocate subcards, then confirm and check they lock; wallet; eCards; progress; Share/Exchange/Redeem.
   - Public `/c/:slug` for both business and consumer layouts.
5. **Cross-check the audit report** line by line and mark each item fixed or still open. No final "all fixed" check against the report was done.
6. **Commit** in logical chunks: migrations/entities, backend security, backend features, frontend removal of mocks, frontend pages, tests.

## 6. Environment
- API runs on `:9024` (`node dist/main.js`, Postgres `127.0.0.1:55432` db `mcomvcard`, log `/tmp/opencode/api-9024.log`). Rebuild it (`pnpm build:api`) and restart after backend changes. Run `pnpm migrate && pnpm seed` against that DB.
- Web runs on `:9023` (Vite).
- `pnpm --filter api test:e2e` uses `apps/api/.env`, which points at Postgres `:5432`, a different DB from the live API.
- Credentials:
  - Admin: `admin@centralhubsolution.com` / `AdminPass2026!`
  - Business owner: `owner@example.com` / `owner123`
  - Consumer: `user@example.com` / `user123`
- Playwright uses system Chrome (`channel: 'chrome'`).

## 7. Contracts to keep (from SPEC §0)
- `GET /api/qr-codes/:id/resolve` must keep the `destination_type` and `destination` fields.
- `GET /api/cards/public/:slug/resolved` must keep the `/c/:slug` targets. It should omit `owner.email` and protected sections only when access is enabled.
- Keep the print selectors (`#print-root`, `.card-print-*`, `.vcard-print-*`) and the a11y page titles ("My Business VCards", "My Business Cards", "My Wallet", "My VCard").
