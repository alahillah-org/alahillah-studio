# M1-11 · QR codes: customer standees, claim flyers and scan attribution

| Field           | Value                                               |
| --------------- | --------------------------------------------------- |
| Phase           | Marketplace 1                                       |
| Depends on      | M1-05, M1-07, M1-08                                 |
| Suggested model | Sonnet                                              |
| Size            | M (2–3 days)                                        |
| Plan references | docs/plan/marketplace-plan.md §6                    |
| ADRs            | ADR-0026                                            |
| Reviewers       | code-reviewer, security-reviewer, rtl-i18n-reviewer |

## Goal

For field visits, admins print a claim flyer per listing and a customer QR kit per live shop (standee, window sticker, bag card) in Arabic and English. Every scan and the orders it leads to are counted on the shop's dashboard.

## Context

ADR-0026 defines two QR types. Before a shop is live, its customer QR opens a "coming soon, leave your number" page that feeds `join_requests`. Mockup §4 shows the standee and flyer.

## Research first (before any code)

Record answers in `docs/research/YYYY-MM-DD-M1-11-qr.md`.

- [ ] A QR generation library (MIT/Apache/BSD, maintained) or a hand-rolled SVG. Error correction level for printed stickers.
- [ ] Print-ready output: PDF or print CSS at A5/A6, with Arabic fonts embedded correctly.
- [ ] Attribution without cookies: `?src=qr-<id>` carried through login to `place_order`; privacy notes.

## Requirements

### Must

- `qr_codes` (vendor, type `customer`/`claim`, placement label) and `qr_scans` (code, time, coarse user agent; no IP stored long-term). `orders.source_qr_id` is set when an order follows a scan.
- A short redirect route in `apps/market` (`/q/<code>`) logs the scan and redirects to the live shop page, the coming-soon page or the claim page.
- **Admin print views:**
  - claim flyer per listing, with a one-time code from M1-05;
  - customer standee, window sticker and bag card per live shop;
  - all in EN and AR, with an optional third language line for staff (Urdu or Malayalam), entered by an admin.
- Vendor dashboard tiles: scans and orders from QR this month.

### Must not

- Encode personal data in any QR.
- Reuse a claim code after it is used or expired.

## Deliverables

- Migrations and pgTAP tests; redirect route; admin print views; vendor dashboard tiles; research note

## Acceptance criteria

1. Scanning a customer QR for a live shop opens its page, and an order placed afterwards has `source_qr_id` set.
2. Scanning the QR of a non-live shop opens "coming soon" and can add a join request.
3. Print views render correctly in Arabic and English (visual snapshot) and scan reliably from a phone at 30 cm.
4. Vendor tiles show correct monthly counts.

## Tests to write

- Unit: code generation and redirect decisions.
- Database (pgTAP): RLS on QR tables; attribution.
- E2E: scan → order attribution; print view snapshots in EN and AR.

## Out of scope

- Printing logistics; QR garment tags (M3).

## Stop and ask if

- A new dependency is needed and none meets ADR-0008.

## Handoff

- Update `docs/prompts/README.md`; research note
