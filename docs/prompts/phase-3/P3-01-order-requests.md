# P3-01 · Order Requests (cart)

| Field           | Value                                               |
| --------------- | --------------------------------------------------- |
| Phase           | 3                                                   |
| Depends on      | P2-02, P2-03                                        |
| Suggested model | Opus                                                |
| Size            | L                                                   |
| Plan references | §4, §17, §20.1–20.4                                 |
| ADRs            | ADR-0003, ADR-0006                                  |
| Reviewers       | security-reviewer, rtl-i18n-reviewer, code-reviewer |

## Goal

Visitors add products to a cart, choose delivery or collection, enter contact and address details, and submit an **order request**. Owners confirm manually. There's **no online payment**. Statuses: Received → Confirmed → Preparing → Ready/Dispatched → Completed, or Rejected/Cancelled.

## Research first

- [ ] A client-side cart on static sites: storage (localStorage) with versioning; price display from the release's price list; what happens when the release changes (prices updated): re-validate and show the changes to the visitor.
- [ ] UAE address formats: emirate, area, building, street, makani number (optional), delivery notes. Map pin (optional; privacy).
- [ ] Delivery zones and fees: keep them informational in v1 (text per site), and avoid building a pricing engine.

## Requirements

### Must

- A module `orders` (`requires: catalog`): schema, statuses and transitions, notifications, messages.
- A migration: `order_details`, `order_items` (snapshot of name `{en, ar}`, SKU, unit price, currency, quantity), RLS, tests. `submit_request` gains orders: **prices are validated against the live release's price list**, and mismatches are rejected with a bilingual "prices changed" error.
- Sections: `AddToCart` on the product pages, `CartDrawer` (RTL side), `CheckoutForm` (delivery or collection, address, notes, consent, Turnstile).
- Portal: an Orders view with item lists, totals (informational), status actions, notes, and WhatsApp to the customer with an order summary in the owner's language.
- Emails: owner "New order request" and customer "Order request received, the business will confirm". Clear "no payment taken" wording in both languages.

### Must not

- No card data, payment links or online payment. No live stock.

## Acceptance criteria

1. E2E (EN and AR): add 3 products, submit an order. The owner sees the correct items and prices, confirms, and opens WhatsApp with the summary.
2. A price tampering attempt (a modified request) is rejected (test). Order items keep their snapshot after a product price change (test).
3. RLS tests for the new tables. Reviewers: "Ready" / "Safe to merge".
