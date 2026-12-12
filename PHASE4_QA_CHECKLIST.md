# Phase 4 — QA and operations checklist

Run this before deploying a card-journey change, and again immediately after a
deploy. Anything marked **manual** needs a person in front of a real browser or
printer.

## 1. Automated gates

```bash
pnpm build                       # API type-check + web production build
pnpm --filter api test           # unit/controller suites
pnpm check:demo                  # no demo names in public/business/consumer views
pnpm test:print                  # Playwright print snapshots
pnpm test:a11y                   # Playwright + axe serious/critical gate
pnpm smoke                       # post-deploy card journey smoke test
```

`test:print` and `test:a11y` need the local API/web running (they create their
own cards and clean them up). They use the system Chrome; set `CHROME_PATH` if
Chrome lives elsewhere.

`pnpm smoke` needs a running API and web app plus these environment variables:

| Variable | Example |
| --- | --- |
| `API_URL` | `http://localhost:9024/api` |
| `WEB_URL` | `http://localhost:9023` |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | admin credentials |
| `OWNER_EMAIL` / `OWNER_PASSWORD` | a business owner with an active business |

It checks: Admin publishes a template → business claims it → anonymous visitor
resolves the public card → the public page returns 200 → the printed QR target
is the same public card URL.

## 2. Clean-database startup check

Confirms the currencies migration history is consistent and the API can boot on
an empty schema.

```bash
# Use your local Postgres credentials; the QA stack here is 127.0.0.1:55432.
psql -h 127.0.0.1 -p 55432 -U <user> -d postgres -c 'CREATE DATABASE mcomvcard_phase4_check'

POSTGRES_HOST=127.0.0.1 POSTGRES_PORT=55432 \
POSTGRES_USERNAME=<user> POSTGRES_PASSWORD=<password> POSTGRES_NAME=mcomvcard_phase4_check \
pnpm --filter api migration:run

cd apps/api
POSTGRES_HOST=127.0.0.1 POSTGRES_PORT=55432 \
POSTGRES_USERNAME=<user> POSTGRES_PASSWORD=<password> POSTGRES_NAME=mcomvcard_phase4_check \
PORT=9026 node dist/main.js

curl -fsS http://localhost:9026/api/health
```

Expected:

- every migration applies once, with no ordering or duplicate-table errors;
- `currencies` exists and `SetDefaultCurrencyGbp` + `CreateMissingModuleTables`
  are recorded in `migrations`;
- `/api/health` reports `database: up`.

## 3. Print layout

`pnpm test:print` checks these automatically against the running web app:

- short-card faces are exactly **85 × 55 mm** (321 × 208 CSS px at 96 dpi);
- the short card has two printable pages (front and back);
- the long VCard has a header, body, footer and QR with no horizontal overflow;
- the long-card body sections use `break-inside: avoid`.

Still **manual**, because the browser print dialog cannot be asserted:

- [ ] Native print preview matches the sheet for both formats.
- [ ] Printing on real paper does not clip text at the card edges.
- [ ] The printed QR scans to the public card.
- [ ] A long VCard paginates between sections, not through the middle of one.

## 4. Accessibility

`pnpm test:a11y` runs axe on the public long VCard, the public short card,
business My VCard, business My Card, consumer My VCard and consumer My Wallet.
The gate fails on **serious** or **critical** violations (contrast, labels,
button/select names, landmarks). The JSON reports are written to
`test-results/a11y/`.

The automated gate is supported by a manual pass:

- [ ] Keyboard-only tab through both card editors and the public cards.
- [ ] Focus is visible on every control.
- [ ] Screen-reader spot check of the public card and My VCard.
- [ ] Mobile 390 × 844 check of the public card, My VCard and My Card.
- [ ] No horizontal overflow on any of those pages.

## 5. Operations

### PM2 log rotation (deployment host)

```bash
bash scripts/ops/pm2-logrotate.sh
pm2 conf pm2-logrotate
```

Keeps 14 compressed daily files, caps each file at 10 MB, and saves the settings
with `pm2 save`.

### After every deploy

- [ ] `pnpm smoke` passes against the deployed URL.
- [ ] Admin impersonation sets the refresh cookie and lands in the target
      dashboard.
- [ ] Both wallets show a clear disconnected state instead of a broken number.
- [ ] Notices & Updates still receives Admin notices.
