# Route audit after the seven-item simplification

The primary navigation deliberately exposes seven entries per role. Other
routes still exist for direct links, editors and in-page actions. This audit
records what each route is for so nobody re-adds it to the sidebar by accident.

## Primary navigation

| Role | Routes |
| --- | --- |
| Business | `/b/dashboard`, `/b/vcards`, `/b/cards`, `/b/appointments`, `/b/wallet`, `/b/notifications`, `/b/settings` |
| Consumer | `/c/dashboard`, `/c/vcard`, `/c/family`, `/c/wallet`, `/c/bookings`, `/c/notifications`, `/c/settings` |

## Kept as deep links / editors

These are reached from a card, a row action or an email link, not the sidebar.

| Route | Why it stays |
| --- | --- |
| `/b/vcards/:id`, `/b/vcards/:id/edit` | Card detail and content editor |
| `/b/cards/:id`, `/b/cards/:id/edit` | Short-card detail and editor |
| `/b/membership`, `/b/membership/plans`, `/b/membership/confirmation` | Plan purchase/confirmation links |
| `/b/reports`, `/b/integrations`, `/b/help` | Capability-gated tools |
| `/b/customers`, `/b/customers/:id` | CRM deep links |
| `/b/rewards/*` | Reward, coupon, cashback and gift-card actions |
| `/b/distribution` | Business-issued consumer VCard invitations, claim link/QR and quota |
| `/claim-card/:token` | Email invitation claim page for a business-issued Consumer VCard |
| `/b/family` | Legacy business Friends & Family deep link (not in the sidebar) |
| `/b/analytics` | Capability-gated analytics |
| `/c/family/:id` | Family member detail |
| `/c/cards/:designId/edit` | Consumer card editor |
| `/c/vcard-templates/:id/edit` | Consumer VCard editor |
| `/c/activity`, `/c/membership`, `/c/wishlist`, `/c/rewards`, `/c/referrals` | In-page deep links from My VCard / My Wallet |
| `/faq`, `/contact`, `/terms`, `/privacy` etc. | Public information pages |

## Redirects (old destinations)

| Old route | New route |
| --- | --- |
| `/b/qr` | `/b/vcards` |
| `/c/cards` | `/c/vcard` |
| `/c/card-designs` | `/c/vcard` |
| `/c/vcard-templates` | `/c/vcard` |
| `/user/vcards/*`, `/user/cards/*`, `/user/templates/*` | `/b/vcards` / `/b/cards` |

## Removed

| File | Reason |
| --- | --- |
| `apps/web/src/pages/business/QRCodePage.tsx` | `/b/qr` already redirects; QR actions live inside My VCard / My Card |
| `apps/web/src/components/business/detail/DetailTabs.tsx` | Replaced by the card detail/editor pages |
| GreenLeaf demo arrays in `components/public/sharedCardSections.tsx` | Public family card now renders real member data |

## Rule for future work

Do not add a route to the sidebar unless it is one of the seven. Use an in-page
link, a row action, or a redirect to the canonical page instead. If a legacy
route stops being reachable from any action or email, delete the page rather
than keeping it as dead code.
