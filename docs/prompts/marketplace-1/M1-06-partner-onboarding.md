# M1-06 · Partner app onboarding: price list, hours, slots, delivery area, staff

| Field           | Value                                               |
| --------------- | --------------------------------------------------- |
| Phase           | Marketplace 1                                       |
| Depends on      | M1-05                                               |
| Suggested model | Opus                                                |
| Size            | L (4–5 days)                                        |
| Plan references | docs/plan/marketplace-plan.md §4, §5, §6            |
| ADRs            | ADR-0026, ADR-0023, ADR-0007                        |
| Reviewers       | code-reviewer, security-reviewer, rtl-i18n-reviewer |

## Goal

A verified laundry completes its setup checklist in about 10 minutes and goes live: shop details, price list from the laundry template, opening hours and closures, pickup slots with capacity, delivery radius and fees, and staff.

## Context

ADR-0023 says the vendor sets every price and fee. The laundry `price-template.json` (M1-04) gives a starting list. Mockup §4 shows the checklist.

## Research first (before any code)

Record answers in `docs/research/YYYY-MM-DD-M1-06-onboarding.md`.

- [ ] Reusing the studio's shared catalog editor (`packages/ui/src/catalog`) for vendor services: what fits and what must be new.
- [ ] Slot design: generate slots from hours and capacity (pg_cron) or compute them on read. Handle concurrency for booking (`UPDATE … WHERE booked < capacity`).
- [ ] A map picker for the pin (MapLibre + OSM vs Google Maps JS within the free tier): bundle size, Arabic labels, terms.

## Requirements

### Must

- **Tables with RLS:** `vendor_services` (`price_halalas`, unit, turnaround, `attributes jsonb` validated against the category schema), `service_options`, `vendor_hours`, `vendor_closures`, `time_slots`, plus delivery fee bands and radius on `vendors`.
- **Price list editor:** start from the template, then edit, hide or add items. Names are EN and AR (Arabic required; ADR-0007, rule 3). Show price previews with M1-02 formatting.
- **Hours and closures:** weekly hours, special closures and Ramadan hours. Slots have a length and capacity per slot.
- **Delivery:** radius from the shop pin; fee bands by distance; minimum order; "pickup & delivery" and/or "drop-off" enabled.
- **Staff:** invite by phone number with a role (`manager`, `staff`, `driver`). Invitees sign in with M1-03 and see only their vendor.
- **Go-live check:** a vendor can switch to `live` only when `verified` and the price list, hours, slots and fulfilment are set. Going live notifies everyone in `join_requests` for that vendor (outbox).

### Must not

- Let staff or drivers edit prices or settings (manager and owner only).
- Expose any layout or theme editing (rule 7).

## Deliverables

- Migrations and pgTAP tests; `apps/partners` setup screens and checklist; research note

## Acceptance criteria

1. A verified test vendor goes from verified to live through the checklist in EN and AR on a 360 px screen.
2. An item without an Arabic name can't be published, and the error says so in both languages.
3. Slot capacity holds under concurrency: 20 parallel bookings against capacity 5 book exactly 5 (tested via RPC).
4. A driver can't open settings; a manager can edit prices; an owner can manage staff.
5. Going live queues one notification per `join_requests` row.

## Tests to write

- Unit: attribute validation against the category schema; fee band calculation.
- Database (pgTAP): RLS by role; go-live preconditions; slot concurrency.
- E2E (EN + AR, 360 + 1280): complete onboarding; invite staff.

## Out of scope

- Orders (M1-08); QR printing (M1-11).

## Stop and ask if

- The map provider needs a paid key or terms that forbid our use.

## Handoff

- Update `docs/prompts/README.md`; research note
