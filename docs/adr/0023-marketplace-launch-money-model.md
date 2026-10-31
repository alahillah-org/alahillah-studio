# ADR-0023: At launch, customers pay the laundry directly; the platform charges vendors a subscription and holds no money

- **Status:** Accepted (to be confirmed by a Saudi accountant and lawyer before launch)
- **Date:** 2026-10-31
- **Deciders:** Muhammad Basith
- **Evidence:** [`docs/research/2026-10-31-marketplace-jubail/report.md`](../research/2026-10-31-marketplace-jubail/report.md) (sections "VAT deemed-supplier rule", "Payments and delivery", "Business model"), [legal notes Q5–Q6](../research/2026-10-31-marketplace-jubail/notes/ksa-legal-regulatory.md), [market notes](../research/2026-10-31-marketplace-jubail/notes/market-competition-business-model.md)

## Context

Studio rule 8 says "no payments". A marketplace eventually needs online payment, but three Saudi rules favour a platform that controls less at launch: since 1 Jan 2026 a platform that controls price, payment or terms can be treated as the supplier for VAT on non-registered vendors' full orders; no exemption was found that lets an unlicensed platform collect customer money and pay vendors (SAMA); and TGA rules restrict platform-dispatched non-Saudi couriers. In a small city, a low-commission model also reduces vendors' incentive to move customers to WhatsApp.

## Options considered

1. **Listing/tool model:** vendor sets prices, delivers with own staff and collects payment (cash or card on delivery); platform invoices vendors a subscription (plus optional low commission).
2. **Full marketplace:** platform sets or controls prices, collects online, pays out; needs PSP split payments, VAT registration and e-invoicing from day one.

## Decision

Option 1 for marketplace Phase 1.

- **The vendor sets every price and fee** shown on its page. Order totals are computed from the vendor's own price list.
- **The customer pays the vendor** on delivery or collection (cash, or the vendor's own card terminal). The platform never receives, holds or routes customer money.
- **The platform bills vendors** a monthly subscription (with a free trial), invoiced outside the app at first. Commission, if any, is computed from order records and invoiced the same way.
- **No card or payment data** is collected or stored (rule 8 still holds in spirit).
- Online payment arrives later only through a SAMA-licensed provider's split-payment product, under a new ADR.

## Consequences

- Orders store vendor-set prices and the payment method the customer intends (`cash`, `card_on_delivery`), and the vendor marks the order paid.
- Pricing and terms copy must make clear the vendor is the seller. Exact wording, the VAT position and whether the platform must register for VAT are **[Accountant]/[Lawyer]** items in M1-12.
- A double-entry ledger is not needed in Phase 1; a per-vendor monthly order summary is.
