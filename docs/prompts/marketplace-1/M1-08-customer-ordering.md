# M1-08 · Customer ordering on a shop page

| Field           | Value                                               |
| --------------- | --------------------------------------------------- |
| Phase           | Marketplace 1                                       |
| Depends on      | M1-03, M1-06, M1-07                                 |
| Suggested model | Opus                                                |
| Size            | L (4–5 days)                                        |
| Plan references | docs/plan/marketplace-plan.md §4, §7, §12           |
| ADRs            | ADR-0023, ADR-0014, ADR-0024                        |
| Reviewers       | code-reviewer, security-reviewer, rtl-i18n-reviewer |

## Goal

A customer orders from a live laundry: picks items and options, chooses pickup & delivery or drop-off, picks a slot, drops a pin, chooses cash or card on delivery and places the order. They then follow its status live.

## Context

The order core generalises the studio's request pattern: one status-change function, append-only events and outbox (ADR-0014). ADR-0023: the vendor's prices, the customer pays the vendor, and no payment data. Mockup §2 shows the checkout and tracking screens.

## Research first (before any code)

Record answers in `docs/research/YYYY-MM-DD-M1-08-ordering.md`.

- [ ] Representing the laundry state machine (plan §7) with `@alahillah/modules` `defineModule`, and mirroring it in a transitions table as in ADR-0014.
- [ ] Supabase Realtime (Postgres changes vs broadcast) for order status under RLS: limits on the current plan.
- [ ] The Saudi National Address short-code lookup (official API, HERE or Hudhud): terms and free tier. Optional field only.
- [ ] Saudi e-commerce law order disclosures: seller identity, total including fees, cancellation terms. Check against the legal notes.

## Requirements

### Must

- **Tables with RLS:** `addresses`, `orders`, `order_items` (snapshot of name, unit price, options and attributes; `qty_estimated`, `qty_confirmed`), `order_events`, `deliveries` (`provider = vendor_staff`).
- **`place_order` RPC:** validates the vendor is live, the items belong to it, the address is within radius (for pickup & delivery), the slot has capacity (atomic booking), and the minimum order. It computes subtotal, delivery fee and estimated total in halalas, and writes the order, items and first event.
- **`transition_order(order, to, payload)`:** the only status changer. It checks the transitions table and the caller's role (customer may cancel before pickup; approve recount), locks the row, writes the event and queues the outbox.
- **Customer UI:** basket with counters and options (sticky basket bar), checkout (method, slot, address pin and optional short code, payment intent `cash`/`card_on_delivery`, notes), order confirmation, order list, and order detail with a live timeline.
- The checkout shows the vendor's legal name and that the vendor is the seller, the estimated total and "final total confirmed after counting", and the cancellation rule.

### Must not

- Collect card or payment data, or show any online payment option.
- Let a customer read another customer's orders or addresses.

## Deliverables

- Migrations, RPCs and pgTAP tests; state machine in `packages/market-domain`; `apps/market` basket, checkout and orders screens; research note

## Acceptance criteria

1. An E2E customer places a pickup & delivery order and a drop-off order in EN and AR, at 360 and 1280 px.
2. An address outside the radius, a full slot, a non-live vendor and a below-minimum basket each give a clear EN/AR error and create no order.
3. A customer can cancel before pickup but not after (RPC rejects it, and the UI hides the option).
4. Status changes appear on the order detail without a reload (Realtime).
5. pgTAP: order RLS for customer, vendor member and anon; transition role checks; totals are computed by the server, not trusted from the client.

## Tests to write

- Unit: pricing, fee bands and the state machine transitions table.
- Database (pgTAP): `place_order` validation cases; `transition_order` permissions; RLS.
- E2E (EN + AR, 360 + 1280): order and cancel flows.

## Out of scope

- The vendor board (M1-09), WhatsApp/SMS delivery (M1-10), reviews (M2), online payment (M4).

## Stop and ask if

- Legal research shows checkout disclosures that conflict with ADR-0023.

## Handoff

- Update `docs/prompts/README.md`; research note; update plan §7 if the state machine changed
