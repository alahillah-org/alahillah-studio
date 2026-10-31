# Service Marketplace — Technical Plan (v0.1)

**Date:** 31 October 2026
**Product:** a multi-vendor local-services marketplace for Saudi Arabia, starting with laundry in Jubail. Placeholder brand **Khidmah** (`khidmah.sa`); the final name is open.
**Based on:** [research report](../research/2026-10-31-marketplace-jubail/report.md), [UX mockup](../research/2026-10-31-marketplace-jubail/ux-mockup.html), ADR-0021 to ADR-0027.
**Relationship to the studio:** a separate product in the same monorepo (ADR-0021). `docs/plan/technical-plan.md` still governs the studio.

---

## 1. Vision and scope

Customers in Jubail find a nearby laundry, order pickup and delivery (or drop off and collect), and track the order. Laundries use the platform as their own ordering tool: price list, slots, order board, staff. More service categories follow on the same core (carpet and sofa cleaning first), then more cities, then native apps.

**Phase 1 is supply-first:** every Jubail laundry is listed, owners claim and set up their shop, and live shops take real orders from their own customers through shop pages and in-shop QR codes.

## 2. Product surfaces and domains

| Surface               | Domain (placeholder)           | App             | Users                                   |
| --------------------- | ------------------------------ | --------------- | --------------------------------------- |
| Customer web app      | `khidmah.sa`                   | `apps/market`   | Customers, visitors                     |
| Partner app           | `partners.khidmah.sa`          | `apps/partners` | Vendor owners, managers, staff, drivers |
| Admin area            | `partners.khidmah.sa/admin`    | `apps/partners` | Platform admins (aal2, ADR-0027)        |
| SEO landing pages     | `khidmah.sa/jubail/laundry`, … | `apps/market`   | Search engines, visitors                |
| Optional vendor sites | the vendor's own domain        | studio pipeline | Upsell; "Order" links into the market   |
| Company site          | `alahillah.com`                | studio (as-is)  | "Built by Al Ahillah"                   |

One brand, one customer account and one app for every category. No per-vendor or per-category apps (App Store 4.2.6 / 4.3).

## 3. Architecture

- **Database:** a separate Supabase project (`supabase-market/`; ADR-0022) with Postgres, PostGIS, pg_trgm, pg_cron and RLS on every table. Business logic lives in `security definer` RPCs with pgTAP tests.
- **Edge:** the existing `apps/api` Hono Worker gains marketplace routes: Send SMS Hook, notification sending, and later payment webhooks and delivery-partner adapters. Secrets stay in the Worker.
- **Web apps:** `apps/market` and `apps/partners` use only the publishable key. Live data comes from Supabase (Realtime for order status). SEO pages may be pre-rendered.
- **Shared packages:** `@alahillah/i18n` (with a locale profile; ADR-0025), `@alahillah/data` patterns, `@alahillah/modules` (state machines), `@alahillah/notifications` (outbox). New `packages/market-domain` holds marketplace types, Zod schemas, pricing and status logic, and is shared later with the Expo apps.
- **Portability:** plain Postgres features only, auth hooks behind our own HTTPS endpoints, and a documented export/restore runbook (ADR-0022).

## 4. Data model (Phase 1)

| Table                                           | Purpose                                                                                                                                                                        |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `cities`, `districts`                           | Jubail and its districts (name `{en, ar}`, geometry)                                                                                                                           |
| `categories`                                    | `slug`, bilingual name, icon, `pricing_model`, `attribute_schema`, `form_blocks`, `status_flow`                                                                                |
| `vendors`                                       | Name `{en, ar}`, `location geography(point)`, district, `status`, `source`, `source_ref`, business phone, CR/licence numbers, `claimed_by`, service radius, delivery fee bands |
| `vendor_members`                                | `vendor_id`, `user_id`, `role` (`owner`, `manager`, `staff`, `driver`)                                                                                                         |
| `vendor_documents`                              | CR and licence files (private storage), review state                                                                                                                           |
| `vendor_claims`, `claim_codes`                  | Claim route, evidence, decision; single-use expiring codes                                                                                                                     |
| `join_requests`                                 | "Ask this laundry to join" (phone, vendor, time; one per phone per vendor)                                                                                                     |
| `vendor_services`, `service_options`            | Price list: `price_halalas`, unit, turnaround, `attributes jsonb`; express/starch/fold options                                                                                 |
| `vendor_hours`, `vendor_closures`, `time_slots` | Opening hours, closures (Ramadan), slot capacity and bookings                                                                                                                  |
| `customer_profiles`, `addresses`                | Name, preferred language; map pin, optional National Address short code, notes                                                                                                 |
| `orders`, `order_items`, `order_events`         | Orders with snapshots, `qty_estimated` / `qty_confirmed`, append-only events                                                                                                   |
| `order_photos`                                  | Pickup/delivery photos (private storage, per-order RLS)                                                                                                                        |
| `deliveries`                                    | `provider` (`vendor_staff` now; `platform_fleet` or `external:<name>` later), assignee, times                                                                                  |
| `qr_codes`, `qr_scans`                          | Per-vendor customer QR and claim QR; scans and resulting order ids                                                                                                             |
| `notification_outbox`                           | Same pattern as the studio (leases, retries, dead letters), new channels                                                                                                       |
| `platform_admins`, `admin_audit`                | Admin membership and audit trail                                                                                                                                               |

Money is integer **halalas**. Times are `timestamptz`, shown in `Asia/Riyadh`. Filterable attributes are promoted to real or generated columns; no EAV tables.

## 5. Category model

A category is **configuration in git**, synced to the database by CI, like templates in the studio:

```
categories/laundry/
  category.json      # slug, name {en, ar}, icon, pricing_model, fulfilment types
  attributes.json    # JSON Schema for vendor_services.attributes (service, item_type, …)
  price-template.json # default item list a new vendor starts from (thobe, shemagh, abaya, …)
  form-blocks.json   # which customer form blocks the order screen uses (item counters, options)
  status-flow.ts     # state machine, defined with @alahillah/modules
```

Adding a category means a new folder, a reviewed pull request and possibly a new form block. It needs no fork and no app release.

## 6. Listing lifecycle and claims (ADR-0026)

```
imported ──► claim_pending ──► verified ──► live
owner adds ──► pending_review ──┘
any ──► removed (owner request) | suspended (admin)
```

- Unclaimed listings are visible but not orderable: name, district, pin, badge, "ask to join", "claim it".
- Claim routes: in-person code, shop phone code, or documents. Admin CR and licence check before `live`.
- Duplicate check on add: within about 100 m and a similar name.

## 7. Order lifecycle (laundry)

```
placed → accepted → pickup_scheduled → picked_up → counted
  → (awaiting_customer_approval →) processing → ready
  → out_for_delivery → delivered            (pickup & delivery)
  → awaiting_collection → collected         (customer collects)
placed → rejected | cancelled (customer, before pickup)
after pickup → disputed → resolved
```

Drop-off orders skip the pickup steps. `transition_order()` is the only way to change status: it checks the transition and the caller's role, locks the row, writes `order_events` and queues notifications (the studio's `set_request_status` pattern, ADR-0014).

## 8. Auth and roles (ADR-0024, ADR-0027)

- Phone one-time codes for everyone, sent by WhatsApp first and SMS as fallback, through the Send SMS Hook in `apps/api`.
- Roles: customer (default), vendor members by `vendor_members.role`, platform admins by `platform_admins` plus aal2.
- Anonymous visitors read only curated public views and RPCs.

## 9. Notifications

The outbox gains WhatsApp utility templates and SMS. Every message has an English and an Arabic template; the language is the recipient's preference. Vendors get a new-order alert (WhatsApp plus an in-app sound). Customers get accepted, picked up, recount approval needed, ready and delivered messages.

## 10. Locale and bilingual (ADR-0025)

`market-sa` profile: `ar-SA-u-nu-latn-ca-gregory` / `en-001`, SAR, `Asia/Riyadh` (`en-001`, not `en-SA`, which engines treat as US English; ADR-0025 note 2026-10-31). Money is integer halalas, shown with two decimals; phones are E.164 Saudi mobiles. Helpers live in `@alahillah/market-domain`. Arabic is the default language. Every user-facing string has EN and AR; missing Arabic hides the item. Studio rule 4's logical RTL classes apply.

## 11. Security and privacy

- RLS on every table, deny by default. pgTAP tests prove that customers see only their own orders, vendor members only their vendor's, and anon only public views.
- No secret key outside `apps/api` and CI. Storage buckets are private, with signed URLs.
- Rate limits and Turnstile on code requests, ask-to-join and claim attempts.
- PDPL: privacy notice (Arabic first), consent records, account deletion, records of processing, breach runbook. Region per ADR-0022.

## 12. Money (ADR-0023)

At launch the customer pays the vendor (cash or card on delivery). The platform bills vendors a subscription outside the app and stores no payment data. A per-vendor monthly summary supports invoicing.

## 13. Roadmap

| Phase                                     | Content                                                                                       | Exit milestone                                                   |
| ----------------------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| **M0. Decide and validate**               | Lawyer (founder structure, CR), accountant (VAT), laundry list, 20–30 shop visits             | Structure and VAT model chosen; list ready; ≥8 letters of intent |
| **M1. Laundries onboard and take orders** | Prompts M1-01 … M1-12 (`docs/prompts/marketplace-1/`)                                         | ≥10 live laundries; ≥300 orders/month; ask-to-join tracked       |
| M2. Customer marketplace                  | Home with category tiles, search, reviews, Web Push, vendor billing summaries, B2B pilots     | 1,500–3,000 orders/month                                         |
| M3. Native apps                           | Expo customer and driver apps (background location, push, QR garment tags)                    | Both apps live; ≥40% of orders in-app                            |
| M4. Payments and logistics                | Licensed PSP split payments, e-invoicing if VAT-registered, licensed delivery partner adapter | ≥30% paid online without the platform holding funds              |
| M5. Expand                                | Carpet and sofa category; next city                                                           | Second category or city live with no forked code                 |

## 14. Phase 1 completion criteria

- At least 10 laundries `live`, each verified (CR and licence checked by an admin).
- Real orders flow end to end: shop page or QR → order → board → delivered or collected, with notifications in EN and AR.
- Every Jubail laundry on the list appears as a listing; ask-to-join counts are visible to admins and owners.
- `pnpm verify` and E2E (EN/AR × 360/1280) pass; security and RTL reviews done; production region ADR written; privacy policy and terms published.

## 15. Open decisions

- Final brand name and domain (placeholder: Khidmah).
- Production data region (follow-up ADR after the SDAIA consultation).
- Subscription price and trial length (field validation in M0).
- Who holds the CR (lawyer).
