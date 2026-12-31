# Dashboard Navigation Access Control

Admin-controlled dashboard navigation access for the MCOM VCard application.
Platform admins can enable/disable individual pages and whole sections per
audience (`business` and `customer`) without removing entries from navigation.

## Inputs discovered in the repository

| Input | Value |
| --- | --- |
| Admin application | Same React 19 + Vite SPA at `/admin/*` (`AdminAuthProvider`, isolated `/api/admin/auth` session) |
| End-user applications | Business dashboard `/b/*` (plus legacy `/user/*` aliases and `/profile`), Customer dashboard `/c/*` (`/profile` shared core, `/c/setup` core) |
| Backend API | NestJS 10 under `/api`, JWT bearer access token + HttpOnly refresh cookie, roles from `roles`/`user_roles` (`ADMIN`, `BUSINESS_OWNER`, `STAFF`, `CUSTOMER`, `USER`) |
| Dashboard route roots | Business: `/b`, legacy `/user`, `/profile`, `/dashboard`; Customer: `/c` (except public `/c/:cardId`) |
| Database / migrations | PostgreSQL + TypeORM 0.3 custom SQL migrations (`apps/api/src/migrations`) |
| Cache / invalidation | In-process snapshot cache + PostgreSQL `LISTEN/NOTIFY` (`dashboard_access_changed`) with bounded TTL fallback |
| Shared package | `packages/dashboard-access-catalog` (`@mcom/dashboard-access-catalog`, dual CJS/ESM build in `lib/`) |
| Account manager URL | `VITE_ACCOUNT_MANAGER_URL` + `/dashboard/account-manager` (local `http://localhost:3000`, production `https://www.centralhubsolution.com`) |

## Catalog (single source of truth)

`packages/dashboard-access-catalog/src/index.ts` defines:

- **Business** sections: `business.overview` (core dashboard + core profile), `business.cards` (My VCard, My Card, QR, eCards, Catalog, Consumer Distribution), `business.customers` (Customers, Appointments, Friends & Family), `business.rewards` (Rewards + child pages), `business.billing` (Wallet + business-only Membership/Plans/Confirmation), `business.insights` (Analytics, Reports, Integrations, Help), `business.account` (Notices, Settings).
- **Customer** sections: `customer.home` (core dashboard, profile, setup), `customer.cards` (My VCard + child editors, eCards), `customer.family` (Family & Friends + member), `customer.wallet` (Wallet, Rewards, Referrals), `customer.activity` (My Appointments, Notices, Activity, Wishlist), `customer.account` (Settings, Membership, Progress, Share/Exchange/Redeem).
- Business-only pages (Membership/Plans/Confirmation, `/user/*` legacy routes) are never present in the customer catalog.
- `/profile` is a shared core page in both catalogs; `/c/setup` is a customer core page.
- Core pages and sections containing core pages are locked in validation and in the admin UI (`CORE_LOCKED`, `SECTION_NOT_GATEABLE`).
- Query-string variants are views of the owning page (`views` metadata, e.g. VCard editor `?centre=`); pathname resolution strips query/hash and trailing slashes.
- `DASHBOARD_CATALOG_VERSION` is a deterministic hash of the catalog, checked by `PUT /admin/dashboard-access`.

### API ownership map (page-exclusive gates)

| Page key | Gated endpoints / controllers |
| --- | --- |
| `business.customers` | Customer detail and notes endpoints (`CustomersController` detail/notes); the list endpoint stays shared with reward issuance |
| `business.appointments` | `AppointmentsController` management endpoints (booking rules, availability, appointment CRUD) |
| `business.analytics` | `GET /analytics/overview`, `GET /analytics/timeseries` (event tracking stays shared) |
| `business.reports` | `GET /dashboard/reports` |
| `business.qr` | `GET /dashboard/qr-stats`, authenticated `/qr-codes` CRUD (public resolve stays open) |
| `business.family` | `BusinessFamilyController` |
| `business.distribution` | `BusinessConsumerDistributionController` |
| `business.ecards` | `EcardsController` (business key; customer role skips because the key is absent from the customer catalog) |
| `business.wallet` | `WalletController` (business key; customer role skips, so consumer family transfers still work) |
| `business.notifications` | `NotificationsController` (business key; customer role skips) |
| `business.rewards.*` | Reward issuance mutations, gift-card/cashback mutations, campaign create/update/delete; GETs shared with Wallet stay open |
| `customer.wallet` | `GET /consumer/wallet`, `GET /consumer/wallet/transactions` |
| `customer.membership` | `GET /consumer/membership` |
| `customer.rewards` | `GET /consumer/rewards` |
| `customer.activity` | `GET /consumer/activity` |
| `customer.referrals` | `GET /consumer/referrals`, `POST /consumer/referrals/invite` |
| `customer.notifications` | `GET/PATCH/DELETE /consumer/notifications*` (shell unread counter catches errors) |
| `customer.bookings` | `GET /consumer/bookings`, cancel/reschedule |
| `customer.family` | family invitation list/create/revoke; token accept/view stays shared |
| `customer.wishlist` | wishlist add/update/remove; list stays shared with Wallet |

Shared/public APIs deliberately remain ungated: auth, profile (`/users/me*`), checkout/plans, public cards/businesses, webhooks, system mesh, admin APIs, `/dashboard-access/*`, health.

## Persistence and API

Migration `1712000000069-CreateDashboardAccessTables` creates:

- `dashboard_access_control` singleton (`id=1`, `version`, actor fields, `updated_at`)
- `dashboard_access_states` composite PK `(surface, entity_type, entity_key)`, `enabled`, `updated_by`, `updated_at` (missing row = enabled)
- `dashboard_access_audit_logs` (version, actor, catalog version, raw changes JSONB, effective summary JSONB, `created_at`)

Endpoints:

- `GET /api/dashboard-access/me` — authenticated member; derives audience from server-side roles; rejects unsupported roles (`AUDIENCE_UNSUPPORTED`) and ambiguous role sets (`AUDIENCE_AMBIGUOUS`).
- `GET /api/admin/dashboard-access` — ADMIN; fresh committed snapshot.
- `POST /api/admin/dashboard-access/preview` — ADMIN; validates changes and returns recomputed raw diff/effective impact without mutating.
- `PUT /api/admin/dashboard-access` — ADMIN; row-locks control singleton, checks `expectedVersion`/`catalogVersion`, recomputes diff/impact inside transaction, upserts states, inserts audit log, increments version, emits `pg_notify`, primes local cache. No-op saves do not increment version. Both audiences save atomically.
- `GET /api/admin/dashboard-access/audit?page=&limit=` — ADMIN; paginated audit log.
- `POST /api/admin/dashboard-access/preview-token` — ADMIN; short-lived token signed with derived preview secret/audience/type (`DASHBOARD_ACCESS_PREVIEW_TTL_SECONDS`, default 120s).
- `POST /api/dashboard-access/preview/verify` — public; accepts only preview-scoped tokens. Normal JWTs fail verification and preview tokens fail normal auth.

Error codes are returned in `error`/`code` with structured `details` (e.g. `DASHBOARD_PAGE_DISABLED` → `details.pageKey`), preserved by `AllExceptionsFilter`.

### Cache and staleness

- Snapshots are cached per API process and loaded in a `REPEATABLE READ` transaction.
- Concurrent misses coalesce into one load; errors are never cached and return `503 DASHBOARD_ACCESS_UNAVAILABLE` (fail closed).
- Saves prime the local cache after commit and emit `pg_notify('dashboard_access_changed', ...)` for other instances.
- Listener reconnects with exponential backoff and never crashes startup if unavailable.
- Fallback TTL: `DASHBOARD_ACCESS_CACHE_TTL_MS` (default `30000` ms, capped at 300000 ms). Worst-case authorization staleness without `LISTEN/NOTIFY` is the configured TTL (30s default).

## Environment variables

| App | Variable | Default / local | Production |
| --- | --- | --- | --- |
| API | `DASHBOARD_ACCESS_CACHE_TTL_MS` | `30000` | e.g. `15000`–`30000` |
| API | `DASHBOARD_ACCESS_LISTEN_ENABLED` | `true` | `true` |
| API | `DASHBOARD_ACCESS_PREVIEW_TTL_SECONDS` | `120` | `120` |
| Web (build-time) | `VITE_ACCOUNT_MANAGER_URL` | `http://localhost:3000` | `https://www.centralhubsolution.com` |
| Web (build-time) | `VITE_DASHBOARD_ACCESS_PREVIEW_URL` | `http://localhost:9023` | web app origin |
| Web (build-time) | `VITE_DASHBOARD_ACCESS_PREVIEW_ORIGINS` | `http://localhost:9023` | comma-separated admin origin(s) |

CSP `frame-ancestors` for `/preview/dashboard-access` is emitted from
`VITE_DASHBOARD_ACCESS_PREVIEW_ORIGINS` by the Vite dev/preview server plugin and
configured in `vercel.json` (`'self'`). The production reverse proxy (nginx)
should set `Content-Security-Policy: frame-ancestors 'self' <admin origins>` and
`X-Robots-Tag: noindex, nofollow, noarchive` for `/preview/dashboard-access`.
The preview page also sets a `noindex` meta tag and there is no service worker
in the app to hijack the route.

## Deployment order

1. Apply migration (`pnpm migrate`) — default state is all pages enabled, no state backfill.
2. Deploy API + shared catalog (`pnpm build`), restart API process; verify `/api/health` and `/api/dashboard-access/me`.
3. Deploy web build (`VITE_*` env must be present at build time), verify `/dashboard-access` admin page and `/preview/dashboard-access` headers/token flow.
4. Expose admin switches only after steps 1–3 are live. Rollback: re-enable items via audited UI (or code rollback in order: hide admin UI → frontend gate → API guard).

## Security notes from audit

- Repository had no injected `init` files, lifecycle droppers, obfuscated `_0x` payloads, or remote script loaders; scripts are `tsc`/`vite`/`node dist/main.js` only. `.gitignore` keeps `.env`/`.env.*` ignored with only `!.env.example` unignored.
- The host user account had an unrelated active dropper process in `~/.node_modules/.npm-ws-*` that fetched remote code from an external IP. It was terminated and `~/.node_modules` removed. **Treat any secrets available to that user session as potentially exposed and rotate them** (API JWT/SSO/HMAC/webhook keys, DB password, Resend key, GitHub token, deployment SSH keys) and audit host cron/systemd/PM2 entries.
