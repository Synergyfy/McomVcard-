# Phase 4 — QA and operations checklist

Run this before deploying a card-journey change, and again immediately after a
deploy. Anything marked **manual** needs a person in front of a real browser or
printer.

## 1. Automated gates

```bash
pnpm build                       # API type-check + web production build
pnpm --filter api test           # unit/controller suites
pnpm smoke                       # post-deploy card journey smoke test
```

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

## 3. Print layout — **manual**

The print sheets are portalled into `#print-root`, which is hidden on screen and
shown only under `@media print`.

### Short business card

- [ ] Front and back print on separate pages.
- [ ] Each face measures **85 × 55 mm** (321 × 208 CSS px at 96 dpi).
- [ ] The QR footer is present and scans to the public card.
- [ ] Nothing from the dashboard chrome appears on the page.
- [ ] Text is not clipped at the card edges when printed on real paper.

### Long business VCard

- [ ] Header, body and footer print with no horizontal overflow.
- [ ] Long content paginates instead of being cut off.
- [ ] The header/footer QR scans to the same public VCard.
- [ ] The live phone preview is hidden while printing.
- [ ] Print preview in the native dialog matches the sheet on screen.

## 4. Accessibility — **manual** pass

Checked with keyboard tabbing and DOM inspection at desktop and 390 × 844:

- [x] Every page has a language, a main landmark and a meaningful title.
- [x] No images without `alt`; logo links get their name from the image `alt`.
- [x] No focusable control without an accessible name (link inputs now have
      `aria-label`).
- [x] No positive `tabindex` values; tab order follows the visual order.
- [x] Focus is visibly outlined on links, buttons and form controls.
- [x] No horizontal overflow on the public card, My VCard or My Card.
- [x] The printable copy no longer duplicates the live card's element ids.

Pages audited: public long VCard, public short card, business My VCard, business
My Card, consumer My VCard, consumer My Wallet, Admin consumer profile.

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
