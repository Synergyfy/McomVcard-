# Phase 4 decisions

These are the product/architecture decisions that were open in the roadmap.
They are recorded here so the behaviour and the tests match.

## 1. Template assignment model — keep membership-wide availability

**Decision:** published templates are available to every business whose
membership tier meets `required_membership_level`. There is no per-business
`business_templates` join table in this phase.

**Why:** the roadmap allows either “assigned or made available”. Membership-wide
availability is already implemented and tested, and the API now enforces the
tier and template kind, closing the trust gap.

**If this changes:** add `business_templates`, an Admin assignment screen, claim
filtering, and tests. Until then, do not describe templates as “assigned to
one business”.

## 2. Locked-section overwrite policy — business values win

**Decision:** Admin template updates refresh structure, names, order and newly
added fields. Business-entered values on existing fields are preserved, and a
business cannot change a locked section or a non-editable centre.

**Why:** overwriting business data on every republish would silently destroy
customer edits. Locked sections remain Admin-owned because the business update
endpoint preserves the stored row.

**Still needs sign-off:** whether an Admin “force republish” should be able to
overwrite locked values. If yes, add an explicit `overwrite_locked` flag and a
test; do not make it the default.

## 3. Public VCard presentation — keep the phone-frame for now

**Decision:** the public long VCard keeps the phone-frame presentation used in
the dashboard preview. It is the same card customers see in the editor, and it
avoids a second public layout.

**Why:** changing to a full-page layout is a visual/product decision, not a
correctness fix. The current layout passes the print and accessibility gates.

**If this changes:** design the full-page variant, keep `/c/:slug` and the QR
target unchanged, and rerun `pnpm test:print` + `pnpm test:a11y`.

## 4. Long-card pagination — section-safe breaks

**Decision:** long VCard print uses `break-inside: avoid` on the print header
and on each body section, so a section that fits on one page is not split.
Oversized sections still flow; there is no hard page cap.

**Verified by:** `pnpm test:print` checks the computed `break-inside` and the
short-card dimensions. Native print/paper output remains a manual checklist
item because the browser print dialog cannot be asserted from Playwright.

## 5. Admin notices — per-recipient delivery, batch history

**Decision:** an Admin notice is inserted into the existing `notifications`
table once per recipient, with `type = 'admin_notice'`; the `admin_notices`
table records the batch (title, audience, sender, recipient count).

**Why:** both dashboards already read `notifications`, so delivery needed no
dashboard changes. The batch table gives the Admin console an audit trail
without duplicating the message per recipient.

**Audiences:** `all` = active users; `consumer` = active users with the
`CUSTOMER` role; `business` = active business owners.
