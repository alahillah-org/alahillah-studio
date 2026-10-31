# ADR-0026: Pre-load laundries as unclaimed listings; owners claim or add shops; nothing goes live without verification

- **Status:** Accepted
- **Date:** 2026-10-31
- **Deciders:** Muhammad Basith
- **Evidence:** [`docs/research/2026-10-31-marketplace-jubail/report.md`](../research/2026-10-31-marketplace-jubail/report.md) (section "Supply first: import every laundry, let owners claim, use QR codes in the shops"), [UX mockup §4](../research/2026-10-31-marketplace-jubail/ux-mockup.html)

## Context

A new marketplace in a small city faces a chicken-and-egg problem. We will compile a list of Jubail laundries, show them in the directory, let owners claim existing listings or add missing shops, and place QR codes in shops during field visits. The risks are misrepresentation (customers ordering from shops that never agreed), hijacked claims, third-party data terms and personal data in the imported list.

## Options considered

1. **Only list shops that sign up.** Clean, but an empty directory at launch.
2. **List imported shops as orderable.** Full directory, but failed orders and misrepresentation.
3. **List imported shops as unclaimed, non-orderable listings with an "ask to join" button,** and let verified owners turn them live.

## Decision

Option 3, with these rules:

- **Lifecycle:** `imported → claim_pending → verified → live`; owner-added shops start at `pending_review`; any state can go to `removed` (owner request, honoured) or `suspended` (admin). Every vendor row stores `source` (`import | owner | admin`) and `source_ref`.
- **Unclaimed listings show only:** name, district, map pin, category, a "not on the platform yet" badge, "ask this laundry to join" and "is this your shop? claim it". They show **no** prices, slots, order button, third-party reviews, ratings or photos, and **no** personal phone numbers.
- **Claim routes:** a single-use, expiring claim code handed over in person; a code sent to the listing's business phone; or CR and municipal licence (Balady or RCJY) upload. **No listing becomes `live` until a platform admin has checked the CR and licence**, whatever the route.
- **Duplicates:** owner-added shops within about 100 m of a listing with a similar name must answer "is this your shop?" before a new row is created.
- **Data sourcing:** import business facts only (name, location, category, business phone). Do not import reviews or photos. Do not bulk-message imported numbers. Sources must respect their terms of use; the source of each row is recorded.
- **QR codes:** a claim QR (for owners) and a customer QR per shop (for its walk-in customers, shown once the shop is live; before that it opens a "coming soon" page). Scans are logged and attributed to resulting orders.

## Consequences

- Prompts M1-04 (import and claims), M1-05 (admin verification) and M1-11 (QR) implement this.
- Ownership disputes and removal requests need an admin workflow and response time.
- Lawyer review of the unclaimed-listing wording and data sourcing is part of M1-12.
