# M1-09 · Partner order board: accept, pick up, count, process, deliver

| Field           | Value                                               |
| --------------- | --------------------------------------------------- |
| Phase           | Marketplace 1                                       |
| Depends on      | M1-08                                               |
| Suggested model | Opus                                                |
| Size            | L (4–5 days)                                        |
| Plan references | docs/plan/marketplace-plan.md §7, §4                |
| ADRs            | ADR-0023, ADR-0014, ADR-0027                        |
| Reviewers       | code-reviewer, security-reviewer, rtl-i18n-reviewer |

## Goal

Laundry staff run every order from one board on a counter tablet or phone. They accept or reject new orders, assign a driver, record the pickup count with photos (asking the customer to approve changes), and move the order to processing, ready and delivered or collected, marking it paid.

## Context

Uses `transition_order` from M1-08. Mockup §3 shows the board. Laundry is the category where the vendor recounts at pickup and the customer approves changes.

## Research first (before any code)

Record answers in `docs/research/YYYY-MM-DD-M1-09-order-board.md`.

- [ ] Realtime and an audible new-order alert in a PWA on Android tablets and iOS (autoplay restrictions, wake lock).
- [ ] Photo capture and upload from mobile browsers: compression, private storage, signed URLs and per-order RLS.
- [ ] Google Maps directions deep links for drivers (no API cost).

## Requirements

### Must

- **Board** with columns New, To pick up, Processing, Ready, Out for delivery (and collected/delivered history). Cards show order number, district, item count, slot, method and payment intent.
- **Actions by role** (owner/manager/staff/driver):
  - accept or reject with a reason;
  - assign a driver;
  - mark picked up with at least one photo;
  - enter counted quantities. If they differ from the estimate, the order moves to `awaiting_customer_approval`, and the customer approves or rejects in `apps/market`;
  - mark processing, ready, out for delivery, delivered, or awaiting collection then collected;
  - mark paid (cash or card on delivery).
- **Driver view:** my assigned pickups and deliveries today, a directions link, call and WhatsApp links to the customer, and the photo step.
- A new-order alert with sound and badge while the app is open. An unaccepted order after N minutes is flagged.
- **Disputes:** the customer can report an issue within a set window after delivery (photos and text). It appears on the board and in the admin queue.

### Must not

- Let a driver see orders not assigned to them, or prices they don't need (shown read-only).
- Let anyone skip `transition_order`.

## Deliverables

- `apps/partners` board, order detail and driver views; storage policies; customer approval and dispute UI in `apps/market`; pgTAP tests; research note

## Acceptance criteria

1. An order placed in M1-08 can be taken through the whole pickup & delivery flow and the drop-off/collect flow by E2E, in EN and AR.
2. A recount difference requires customer approval before processing. A rejection follows the defined path (plan §7).
3. A driver sees only assigned orders. Staff can't change prices. Photos are visible only to the vendor, the customer and admins.
4. A new order makes the board alert within 5 seconds in a test environment.

## Tests to write

- Unit: board grouping and role/action matrix.
- Database (pgTAP): photo storage RLS; driver visibility; transition permissions by role.
- E2E (EN + AR, 360 + 1280): full flows; recount approval; dispute.

## Out of scope

- WhatsApp/SMS sending (M1-10), live driver location and native apps (M3).

## Stop and ask if

- Reliable alerts need native push (that is M3; record the gap instead of building it).

## Handoff

- Update `docs/prompts/README.md`; research note
