# Technical Architecture for a Multi-Vendor Local Services Marketplace (Jubail Laundry First) on Supabase + Cloudflare

Research date: 2026-10-31. Stack assumed: Supabase (Postgres + RLS + Auth + Storage), Cloudflare Workers (Hono) / KV / R2, Next.js, React + Vite PWA, TypeScript, two developers.

Method note: about 18 tool calls (web search plus fetches of official Supabase and Meta pages). Findings marked "official" come from first-party pages fetched in this session. Third-party figures are labelled as such. Items not verified in this session are listed under Gaps or Inferences and are not cited as fact.

---

## 1. Category-agnostic data model (categories, attributes, orders, service areas, hours, slots)

### Takeaway

Use the Sharetribe-style pattern: one generic `listings`/`vendor_services` table with typed core columns (price, currency, vendor, category), plus a JSONB `attributes` column validated against a per-category JSON schema stored in a `categories`/`category_attribute_schemas` table. Promote any attribute you must filter or sort on to a real column or a generated column with an index. Snapshot prices and attributes into `order_items` at order time.

### Cited Findings

- Sharetribe (a production marketplace SaaS) models category differences as "extended data" on one generic listing entity. Fields are configured with `key`, `scope` and `schemaType`, and can be restricted to listing types (`limitToListingTypeIds`, called `listingTypeConfig` in some doc versions). Without that setting a field applies to all listing types — [Sharetribe: extend listing data](https://www.sharetribe.com/docs/how-to/listings/extend-listing-data-in-template/)
- Sharetribe extended data values can be any valid JSON, including objects. The serialized object must stay under 50 KB. Only top-level attributes covered by "search schemas" are filterable, so complex nested JSON cannot be used for filtering — [Sharetribe: extended data reference](https://sharetribe.com/docs/references/extended-data); [Sharetribe: customizable data schema](https://www.sharetribe.com/features/customizable-data-schema.md)
- In Sharetribe, existing listings do not get new fields automatically, so code must handle undefined attribute values (schema evolution concern) — [Sharetribe: extend listing data in FTW](https://www.sharetribe.com/docs/guides/how-to-extend-listing-data-in-ftw/)

### Inferences

- **Recommended schema (sketch):**
  - `categories(id, slug, name jsonb {en,ar}, attribute_schema jsonb, pricing_model enum('per_item','per_kg','per_hour','per_vehicle','fixed'), active)`.
  - `vendors(id, legal_name, name jsonb, cr_number, vat_number, status, commission_bps, ...)`.
  - `vendor_categories(vendor_id, category_id)`.
  - `vendor_services(id, vendor_id, category_id, name jsonb, base_price_halalas int, unit, attributes jsonb, active)`. Laundry example: `{service:'wash_iron'|'iron'|'dry_clean', item_type:'thobe', express_multiplier:1.5}`. Car wash: `{vehicle_type:'sedan'|'suv'}`. Cleaning: `{min_hours:2}`.
  - `service_options`/`modifiers(vendor_service_id, code, name jsonb, price_delta)` for express, starch, folding and similar options. These work like menu modifiers in food-delivery platforms and avoid exploding item SKUs.
- **Validate JSONB at the database edge.** Options are a CHECK constraint, a trigger calling a JSON-schema validator (the `pg_jsonschema` extension, which Supabase offers but which was not verified this session), or Zod in the Worker/Edge Function. Store the schema in `categories.attribute_schema` and also generate TS types from it for the portal forms.
- **EAV is not worth it** for a two-person team. It makes RLS, queries and typing painful. Per-category tables suit only a few categories with radically different lifecycles (for example a future "booking by hours" vertical). Hybrid "core columns + JSONB + promoted generated columns" is the usual sweet spot.
- **Money:** store integer halalas (SAR × 100) plus a `currency` column. Snapshot VAT (15% in KSA) per line.
- **Orders:**
  - `orders(id, code, customer_id, vendor_id, category_id, status, fulfilment_type enum('pickup_delivery','drop_off','customer_collect'), pickup_address_id, delivery_address_id, pickup_slot_id, subtotal, delivery_fee, service_fee, discount, vat, total, payment_method enum('cod','card',...), payment_status, created_at)`.
  - `order_items(order_id, vendor_service_id, name_snapshot jsonb, unit_price_snapshot, qty, options_snapshot jsonb, attributes_snapshot jsonb, line_total)`.
  - Laundry needs **quantity reconciliation**: the customer estimates at booking and the vendor counts at pickup. Model this as `order_items.qty_estimated` and `qty_confirmed`, or as an order "revision" record that the customer approves.
- **Operating hours and capacity:**
  - `vendor_hours(vendor_id, weekday, opens, closes)` plus `vendor_closures(date range)`. Ramadan hours are a real need in KSA.
  - `time_slots(vendor_id, kind 'pickup'|'delivery', starts_at, ends_at, capacity, booked)`, generated by a cron job N days ahead.
  - Book with `UPDATE ... SET booked = booked + 1 WHERE booked < capacity` inside the order-creation RPC. This gives an atomic capacity check.
  - `tstzrange` columns with exclusion constraints suit per-driver bookings later.

### Gaps

- Medusa/Saleor marketplace module internals and Careem/Uber "verticals" architecture write-ups were not retrieved this session.
- `pg_jsonschema` availability on current Supabase was not re-verified.

---

## 2. Geo-search with Supabase PostGIS; service areas; distance-based fees

### Takeaway

Enable PostGIS in the `extensions` schema. Store vendor locations as `geography(POINT)` and service areas as `geography(POLYGON/MULTIPOLYGON)` with GIST indexes. Expose search through `security invoker` RPC functions called with `supabase.rpc()`. For Jubail (a small city), start with a radius per vendor and move to drawn polygons when vendors ask for them. Compute delivery fees from straight-line distance banded into tiers, not from paid routing APIs.

### Cited Findings

- Official Supabase: enable with `create extension postgis with schema "extensions";`. Supabase cautions to install PostGIS into a dedicated schema, not `public`, and the Security Advisor flags `spatial_ref_sys` if PostGIS sits in `public` — [Supabase PostGIS docs](https://supabase.com/docs/guides/database/extensions/postgis)
- Official: store points as `extensions.geography(POINT)` and create a GIST index (`create index ... using GIST (location)`). `st_point(long, lat)` takes **longitude first**. From supabase-js, insert WKT such as `'POINT(lng lat)'` — [Supabase PostGIS docs](https://supabase.com/docs/guides/database/extensions/postgis)
- Official: nearest-neighbour ordering uses `order by location operator(extensions.<->) extensions.st_point(long, lat)::extensions.geography`, which uses the spatial index. `st_distance` on geography returns metres. The example wraps it in a SQL function `nearby_restaurants(lat, long)` called via `supabase.rpc('nearby_restaurants', {lat, long})`. A bounding-box function using `&&` is also shown for map views — [Supabase PostGIS docs](https://supabase.com/docs/guides/database/extensions/postgis)
- The Supabase page does not document `ST_DWithin`. Use the PostGIS reference for it — [Supabase PostGIS docs](https://supabase.com/docs/guides/database/extensions/postgis)

### Inferences

- **Recommended queries:**
  - "Vendors serving this address": `where st_covers(service_area, :point)`. In radius mode: `where st_dwithin(v.location, :point, v.service_radius_m)`.
  - Then `order by location <-> :point` and `limit`.
  - Put both in one RPC: `vendors_serving(lat, lng, category_slug)`.
  - Make the RPC `security invoker` so RLS still applies, or `security definer` with an explicit `set search_path` and returning only public columns.
- **Delivery fee:** `fee = base + per_km × ceil(st_distance/1000)`, or tier bands (0–3 km, 3–7 km, ...) stored per vendor. Snapshot the fee onto the order.
- **Store customer addresses** as `geography(POINT)` plus the structured Saudi National Address fields (section 3).

### Gaps

- No Supabase-specific benchmark for PostGIS at this scale. Jubail-scale data (hundreds of vendors) is trivially small either way.

---

## 3. Saudi addresses and maps (National Address, Google 2025 pricing, alternatives)

### Takeaway

Use pin-drop (lat/lng) as the source of truth. Optionally capture the Saudi **National Address short address** (4 letters + 4 digits, for example `ABCD1234`) and resolve or verify it via the official National Address API (api.address.gov.sa, SPL) or a commercial geocoder that supports short codes (HERE, Hudhud). Accept WhatsApp location shares. Keep Google Maps usage within the per-SKU free tiers introduced 1 March 2025, or use MapLibre with an OSM tile host for display.

### Cited Findings

- The National Address API is consumed via an API key from api.address.gov.sa. Community wrappers expose reverse geocoding (lat/lng → building number, street, district, city), short-address lookup, short-address verification (true/false) and bulk search of up to 10 addresses. Output defaults to Arabic unless English is requested. A short address is 4 letters followed by 4 digits — [naif/saudiaddress (Packagist)](https://packagist.org/packages/naif/saudiaddress); [ali-alharthi/saudiaddress (Packagist)](https://packagist.org/packages/ali-alharthi/saudiaddress)
- One wrapper notes the development subscription is limited to **1,000 requests/month**, hence caching. This is a third-party claim — [naif/saudiaddress](https://packagist.org/packages/naif/saudiaddress)
- HERE added Saudi short-address support to its `/geocode` endpoint. Passing the short code in `q` returns a house-level result — [HERE blog: Saudi short addresses](https://www.here.com/learn/blog/geocoding-short-address-sau)
- Hudhud, a Saudi maps company, offers a shortcode-lookup API that resolves a National Address short code to a full address and coordinates in English and Arabic, with JWT bearer auth (404 if not found) — [Hudhud docs: shortcode lookup](https://docs.hudhud.sa/api-reference/geocoding/shortcode-lookup.md)
- Official Google: on **1 March 2025** Google replaced the USD 200 monthly credit with **free monthly usage per Core Services SKU**: 10,000 billable events for Essentials SKUs, 5,000 for Pro, 1,000 for Enterprise — [Google Maps: March 2025 changes](https://developers.google.com/maps/billing-and-pricing/march-2025); [Google Maps billing FAQ](https://developers.google.com/maps/billing-and-pricing/faq)
- Google also lists subscription plans (Starter/Essentials/Pro, reported at USD 100/275/1,200 per month with 50k/100k/250k combined calls). The parsed table was unclear, so verify on the live page — [Google Maps pricing overview](https://developers.google.com/maps/billing/overview/)

### Inferences

- **Address capture UX:**
  1. Map pin-drop with "use my location".
  2. Reverse-geocode to fill district/street (National Address API or Google Geocoding at 10k free/month).
  3. An optional short-address field, verified via the API.
  4. Free-text building, floor and flat number, plus landmark notes.
  5. Drivers navigate with a deep link `https://www.google.com/maps/dir/?api=1&destination=lat,lng`. This is free and needs no API call.
- **WhatsApp location:** if you run a WhatsApp ordering bot, incoming `location` messages carry lat/lng you can store directly.
- **Map display:** MapLibre GL JS (BSD) with a hosted OSM vector-tile provider avoids Google per-load charges. The Google Maps JS SDK under the Essentials free tier (10k dynamic map loads/month) is also likely enough at launch.
- **Geocoding quality:** OSM/Nominatim coverage in smaller Saudi cities like Jubail is variable. Google and the National Address API are the stronger options. This is an inference and was not benchmarked.

### Gaps

- The official api.address.gov.sa documentation, current subscription tiers and pricing were not retrievable this session. SPL now brands the service "National Address", and commercial plans need to be confirmed directly with SPL.
- Mapbox and HERE 2026 price lists were not fetched.
- No published geocoding-accuracy study for Jubail was found.

---

## 4. Order lifecycle, state machine, dispatch, proof of pickup, live tracking

### Takeaway

Model status as a Postgres enum plus an `order_status_transitions` table (from, to, allowed actor role). All status changes go through one `security definer` function `transition_order(order_id, to_status, reason, metadata)`. It checks the allowed transition and the caller's role and writes an append-only `order_events` audit row. Clients subscribe with Supabase Realtime. Separate "who performs the leg" from the order via a `deliveries`/`tasks` table with a `provider` column. This lets in-house vendor drivers be swapped for third-party couriers later.

### Cited Findings

- The building blocks are documented. Supabase supports Postgres functions callable via `rpc()` ([Supabase PostGIS docs, rpc usage](https://supabase.com/docs/guides/database/extensions/postgis)), and background processing via Supabase Queues (pgmq) and Cron (pg_cron) ([Supabase Queues](https://supabase.com/docs/guides/queues); [pg_cron](https://supabase.com/docs/guides/database/extensions/pg_cron)).
- No engineering-blog source (Careem/Uber/Swiggy) was retrieved this session. The state machine below is a design recommendation, not a cited industry standard.

### Inferences

- **Laundry states:**
  - `placed → accepted | rejected`
  - `accepted → pickup_scheduled → driver_assigned → picked_up`
  - `picked_up → at_facility → counted`, with a customer approval step if the count differs (`awaiting_customer_approval`)
  - `counted → processing → ready → out_for_delivery → delivered`, or `ready → awaiting_collection → collected`
  - Terminal states: `cancelled_by_customer` (allowed only before `picked_up`), `cancelled_by_vendor`, `cancelled_by_admin`, `failed_pickup`, `failed_delivery` (retry or reschedule)
  - Side state: `disputed` (opened after delivery, within N days), linked to `disputes(order_id, items, photos, resolution)`
- **Implementation:**
  - Make `orders.status` not directly updatable by clients: grant UPDATE only on non-status columns, or use RLS plus a trigger that rejects status changes unless they come from the function, for example via a `set_config('app.via_transition','on',true)` flag.
  - `transition_order` uses `select ... for update` on the order row to avoid races.
  - Each transition inserts into `order_events` and `pgmq.send('notifications', ...)`.
- **Realtime:** Postgres Changes on `orders` filtered by `id=eq.X`, or Broadcast from a trigger for lower load. Both respect RLS (Postgres Changes) or channel authorization (Broadcast). The current Realtime docs were not fetched this session, so verify that.
- **Proof of pickup/delivery:**
  - Upload photos to Supabase Storage at `orders/{order_id}/pickup/*.jpg`, with a Storage RLS policy that lets the assigned driver insert and the customer and vendor read.
  - Record `photo_paths`, lat/lng, timestamp and an optional customer OTP/handover code in `order_events.metadata`.
- **Dispatch abstraction:**
  - `deliveries(id, order_id, leg 'pickup'|'dropoff', provider 'vendor_staff'|'platform_fleet'|'external:<name>', assignee_id, external_ref, status, eta, fee)`.
  - A TypeScript `DispatchProvider` interface in the `api` Worker (`quote`, `create`, `cancel`, `webhook`). The vendor-staff provider simply assigns a membership user.
  - Later couriers (local KSA last-mile apps) plug in as adapters whose webhooks map to delivery statuses.
- **Live location (cheap option):**
  - The driver's PWA sends `navigator.geolocation.watchPosition` updates every 10–20 s while a delivery is active, through Realtime **Broadcast** on channel `delivery:{id}`, without writing every point to the DB.
  - Persist the last point only (`deliveries.last_location`).
  - Cost is Realtime messages, which are included in Supabase plan quotas (exact quota not verified this session).
  - Caveat: background geolocation in iOS PWAs stops when the app is backgrounded. For reliable tracking, a native wrapper (Capacitor/Expo) is required later.

### Gaps

- Primary-source dispatch/state-machine write-ups from Careem, Uber, Swiggy or Instacart were not retrieved.
- Current Supabase Realtime pricing and quotas were not verified.

---

## 5. Auth and roles (phone OTP in KSA, SMS providers, multi-tenant RLS, custom claims)

### Takeaway

Use Supabase phone OTP with the **Send SMS Hook**, routing OTPs to a Saudi-registered sender via a local aggregator (Unifonic/Taqnyat/Msegat) or Twilio as fallback. Optionally send OTP over WhatsApp authentication templates. Model tenancy with `vendor_memberships(user_id, vendor_id, role 'owner'|'manager'|'driver'|'staff')` and a `platform_admins` table. Inject roles and vendor IDs into the JWT via the **Custom Access Token Hook** for cheap RLS checks, but use table lookups (via `security definer` helper functions) for authority-critical checks because JWT claims are stale until refresh.

### Cited Findings

- Official: the Send SMS Hook replaces Supabase's built-in SMS sending. Supabase cites regional providers, WhatsApp delivery and fallbacks as uses. The payload contains `user` (including `user.phone`) and `sms.otp` (a 6-digit string) — [Supabase Send SMS Hook](https://supabase.com/docs/guides/auth/auth-hooks/send-sms-hook)
- Official: there are two implementations. An HTTP hook (an Edge Function or any HTTPS endpoint, so a Cloudflare Worker also works) verified with `standardwebhooks` using the `v1,whsec_` secret. Or a Postgres hook that enqueues into a job table drained by pg_cron. Supabase's examples include a variant that routes WhatsApp vs SMS by country code — [Supabase Send SMS Hook](https://supabase.com/docs/guides/auth/auth-hooks/send-sms-hook)
- Official: the Custom Access Token Hook runs before token issuance and must return the required claims (`iss, aud, exp, iat, sub, role, aal, session_id, email, phone, is_anonymous`). The pattern is a `public.custom_access_token_hook(event jsonb) returns jsonb` function that reads a roles table. Grant `execute` and `select` to `supabase_auth_admin` and revoke table access from `authenticated, anon, public` — [Supabase Custom Access Token Hook](https://supabase.com/docs/guides/auth/auth-hooks/custom-access-token-hook)
- Twilio's official Saudi Arabia SMS price page lists **USD 0.1949 per outbound segment**, for both international numbers and alphanumeric sender IDs. A third-party guide cites USD 0.1422 (late 2025). Sources conflict, so check live — [Twilio SMS pricing SA](https://www.twilio.com/en-us/sms/pricing/sa); [sent.dm SA pricing](https://www.sent.dm/resources/saudi-arabia-sms-pricing)
- KSA regulator: the **CST** (Communications, Space & Technology Commission, formerly CITC) requires **registered alphanumeric sender IDs**. Third-party sources report about 20 business days for registration, and need a CR certificate, an Arabic delegation letter and the signatory's national ID. Fees are disputed: one source says USD 65/year, another says none. Marketing SMS is not allowed 8pm–8am and does not reach DND numbers. Mobily stopped promotional sender-ID registration in April 2024 but still supports transactional — [d7networks: Saudi SMS regulations](https://d7networks.com/blog/send-sms-in-saudi-arabia-regulations-best-practices/); [CST regulation page](https://www.cst.gov.sa/en/regulations-and-licenses/decisions/Regulation-456); [sent.dm SA compliance](https://sent.dm/en/resources/sms-compliance/sa-sms-guidance)
- Plivo's coverage page states sender IDs cannot be registered for local clients in Saudi Arabia. That makes some international providers unsuitable for a Saudi-registered business brand — [Plivo SA coverage](https://www.plivo.com/sms/coverage/sa/)

### Inferences

- **OTP cost:** at about USD 0.15–0.20 per SMS via international providers, 1,000 logins/month costs USD 150–200. Local aggregators are commonly cheaper, but their prices were not verified (see Gaps). WhatsApp authentication templates are about USD 0.0107 in KSA per third-party sources (section 6), roughly 10–20× cheaper. Recommended order: **WhatsApp OTP first, SMS fallback.**
- **RLS pattern:**
  - Helper `is_vendor_member(vendor_id, roles text[])`, a `security definer` SQL function with `set search_path = ''` that queries `vendor_memberships where user_id = auth.uid()`.
  - Policies: `orders` readable by `customer_id = auth.uid()`, by members of `vendor_id`, by assigned drivers (via `deliveries.assignee_id`) and by admins.
  - Wrap `auth.uid()` in `(select auth.uid())` in policies for per-statement caching (Supabase RLS performance guidance; not re-fetched this session).
- **Driver accounts:** vendor owners invite staff by phone number. An Edge Function or Worker using the service key creates the membership, keeping the service key server-side per project rules.

### Gaps

- Unifonic, Taqnyat and Msegat per-SMS prices and API docs were not retrieved. Their pricing typically requires sales contact or account login.
- Supabase's built-in SMS provider list (Twilio, MessageBird, Vonage, Textlocal as of earlier docs) was not re-confirmed on the fetched page.

---

## 6. Notifications (WhatsApp Cloud API pricing for KSA, push, SMS)

### Takeaway

Use WhatsApp utility templates for order status. This is the dominant channel in KSA, and per-message pricing has applied since 1 July 2025. Budget carefully for the **1 October 2026 changes**: utility templates inside the 24-hour window are now charged, and service messages are free only up to 1,000 per number per month. Add Web Push (FCM or VAPID directly) for the installed PWA as a free channel, with SMS only as a fallback.

### Cited Findings

- Official Meta: per-message pricing has applied since **1 July 2025**. Businesses pay per delivered template message. Categories are marketing, utility, authentication (templates) and service (non-template, inside the 24 h window) — [Meta WhatsApp pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)
- Official Meta: utility templates sent inside an open customer-service window were free from 1 July 2025 but **are charged from 1 October 2026**. Also from **1 October 2026**, service messages are charged beyond **1,000 free per business phone number per month** — [Meta WhatsApp pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)
- Official Meta, KSA specifics:
  - Saudi Arabia is a standalone market on the rate card.
  - Utility and authentication rates were lowered on 1 Oct 2025.
  - Marketing rates rose on 1 Apr 2026 and 1 Oct 2026.
  - SAR billing has been available since 1 Apr 2026. Currency is fixed at account creation; migration APIs exist.
  - Volume tiers apply to utility and authentication only, aggregated across the business portfolio and reset monthly.
  - Source: [Meta WhatsApp pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)
- KSA rates (third-party, verify against Meta's rate-card CSV):
  - About **USD 0.0107 per utility/authentication message** and about USD 0.0576 per marketing message — [zernio](https://zernio.com/blog/whatsapp-business-api-pricing); [go4whatsup KSA](https://go4whatsup.com/saudi-arabia/whatsapp-business-api-pricing/)
  - Another reseller lists utility at SAR 0.0401, effective 1 Oct 2026 — [ChatMaxima KSA](https://chatmaxima.com/whatsapp-api-pricing/saudi-arabia/)
  - These figures conflict.

### Inferences

- **Example cost:** a laundry order with about 6 status notifications × USD 0.0107 ≈ USD 0.064 per order. At 3,000 orders/month that is about USD 190/month. Collapse states into fewer customer-facing messages (accepted, picked up, count confirmed, out for delivery, delivered) to cut cost.
- **Web Push:** iOS supports Web Push only for PWAs **added to the Home Screen** (since iOS/iPadOS 16.4). Android/desktop works in-browser. Use VAPID web-push from the `api` Worker, or FCM. Both are free. Prompt for push after the first order. (WebKit and FCM docs were not fetched this session; this is from background knowledge.)
- **Architecture:** `notifications` outbox table, then a pgmq queue or Cloudflare Queue consumer in the `api` Worker, then channel adapters (WhatsApp, Web Push, SMS). Fit this into the repo's existing `packages/notifications`.

### Gaps

- Meta's exact KSA rate-card numbers (CSV) were not downloaded.
- FCM/Expo/APNs docs were not fetched.

---

## 7. Payments (later phase): Moyasar, Tap, HyperPay, PayTabs, Checkout.com; COD

### Takeaway

Launch with cash/card-on-delivery and a ledger. For online payments, Moyasar and Tap are the most developer-friendly Saudi options. Both support mada, Apple Pay and STC Pay. Tap documents a **marketplace split-payment** product (per-vendor `destination_id`, per-transaction platform fee, payouts). Moyasar markets platform features (per-merchant settlement, revenue split) and a Payouts API. Fees are negotiated, so get quotes.

### Cited Findings

- Moyasar supports mada, Visa/Mastercard/Amex, STC Pay, Apple Pay and Samsung Pay. STC Pay does not work with test keys. Pricing is "contact sales". A third-party site cites "from 2.5%", unverified — [Moyasar FAQ](https://www.moyasar.com/en/resources/faqs); [Moyasar WooCommerce methods](https://docs.moyasar.com/ecommerce/woocommerce/methods); [paymentproviders.io](https://paymentproviders.io/compare/moyasar-vs-alipay?focus=fees)
- Moyasar's platform/marketplace page advertises flexible per-merchant fees and per-merchant settlements with statements. Its SaaS page describes splitting a charge between platform fee and partner shares. Moyasar Payouts transfers to banks, wallets and cards via one API — [Moyasar platforms & marketplaces](https://moyasar.com/en/solutions/platforms-and-marketplaces/); [Moyasar manage & automate](https://moyasar.com/en/products/manage-and-automate/)
- Tap Marketplace lets a platform "accept and split payments instantly" among businesses. Each vendor gets a `destination_id`, the platform sets its fee per transaction, and the product includes API onboarding of businesses and payouts to bank accounts — [Tap marketplace overview](https://developers.tap.company/docs/marketplace-overview); [Tap settlement](https://developers.tap.company/docs/settlement)
- PayTabs documents split payouts (for example "Sadad with split payout") — [PayTabs docs](https://docs.paytabs.com/PT2-API-Endpoints/Integration-Types-Manuals/Direct-Payment-Methods/Sadad%20Direct%20Payment%20Request/Sadad-With-Split-Payout)

### Inferences

- **Payment-agnostic ledger:**
  - `ledger_entries(id, order_id, vendor_id, account 'customer_receivable'|'vendor_payable'|'platform_revenue'|'cash_held_by_vendor'|'cash_held_by_driver', amount_halalas, direction, created_at)`, double-entry and append-only.
  - `payouts(vendor_id, period, amount, status, reference)`.
  - Commission = `vendor.commission_bps × subtotal` (exclude the delivery fee if the vendor delivers), snapshotted at delivery.
- **COD reconciliation:**
  - When a vendor's own driver collects cash, the vendor owes the platform its commission (negative payable). Record cash collected at the `delivered` transition (driver enters the amount).
  - Weekly statement: vendor's online receipts minus commissions, netted against commission owed on cash orders.
  - Invoice or offset the remainder.
- **Compliance:** marketplace payment flows that hold funds may engage SAMA rules. Using a provider's split/destination product, which settles directly to vendor accounts, avoids the platform holding funds. Legal confirmation is needed.
- Card data never touches the stack (hosted fields or redirect), consistent with project rule 8 for now.

### Gaps

- No verified fee schedules for any provider (mada vs international card rates, payout fees).
- HyperPay and Checkout.com marketplace features were not researched in this session.
- SAMA licensing implications were not researched.

---

## 8. Infrastructure: regions, latency, Cloudflare in KSA, backend choice, jobs, search

### Takeaway

Supabase has **no Middle East region**. The nearest options are **Frankfurt (eu-central-1)** and **Mumbai (ap-south-1)**. Keeping the existing Frankfurt project is reasonable, since round trips are probably about 80–120 ms from the Eastern Province (estimated, not measured). Cloudflare has Saudi PoPs (Riyadh confirmed by Cloudflare; Jeddah and Dammam per third-party directories), so static assets and Workers run in-country. Stay with Supabase + Workers rather than adding a dedicated backend. Use pg_cron + pgmq for DB-centric jobs and Cloudflare Cron/Queues for HTTP/third-party work.

### Cited Findings

- Official Supabase region list (fetched 2026-10-31):
  - Americas: us-west-1, us-west-2, us-east-1, us-east-2, ca-central-1, sa-east-1
  - Europe: eu-west-1, eu-west-2, eu-west-3, eu-central-1 (Frankfurt), eu-central-2 (Zurich), eu-north-1
  - Asia-Pacific: ap-south-1 (Mumbai), ap-southeast-1, ap-northeast-1, ap-northeast-2, ap-southeast-2
  - **No me-central-1 or me-south-1.** General regions map Europe to Frankfurt.
  - Source: [Supabase regions](https://supabase.com/docs/guides/platform/regions)
- Cloudflare opened a Riyadh data center (its 126th city) in March 2018, partnering with Zain — [Cloudflare blog: Riyadh](https://blog.cloudflare.com/riyadh). Directories list Cloudflare in Riyadh, Jeddah and Dammam (third-party) — [getdeploying: data centers in Saudi Arabia](https://getdeploying.com/datacenters-in-saudi-arabia)
- Supabase Queues is Postgres-native on **pgmq**, with exactly-once delivery within a visibility window and an archive option. It is SQL-only by default; expose the `pgmq_public` schema to use it via the Data API — [Supabase Queues](https://supabase.com/docs/guides/queues)
- pg_cron schedules recurring jobs inside Postgres ("Supabase Cron") — [Supabase pg_cron](https://supabase.com/docs/guides/database/extensions/pg_cron)
- A common pattern is pg_cron → pg_net HTTP call → an Edge Function reading from pgmq. Keep secrets in Vault rather than inline in `cron.schedule` (third-party) — [dev.to: Supabase background jobs](https://dev.to/hugo_rus_630dd942fcf7cc62/supabase-background-jobs-tested-locally-cron-queues-http-from-sql-and-webhooks-3jm5)

### Inferences

- **Data residency:** Saudi PDPL (enforced since Sept 2024) restricts cross-border transfer of personal data, with exceptions and SDAIA rules. Hosting customer PII in Frankfurt needs a legal check. This is a material risk, not verified in this session. If in-Kingdom residency is required, Supabase cannot meet it today. Alternatives are self-hosted Supabase or Postgres on a Saudi cloud region (e.g. Google Cloud Dammam me-central2, Oracle Jeddah/Riyadh, Alibaba/STC; not verified this session).
- **Backend choice:** a two-developer team should keep business logic in Postgres functions (transitions, booking) plus the Hono `api` Worker (webhooks, notifications, dispatch adapters, payments). Add a dedicated backend only if long-running workers or heavy integrations appear.
- **Search:**
  - Postgres FTS has no built-in Arabic stemmer in standard dictionaries (to be verified), so use the `simple` config plus **pg_trgm** trigram similarity on normalized text.
  - Normalize Arabic: strip tashkeel, unify أ/إ/آ → ا, ة → ه, ى → ي.
  - Use a generated `search_text` column over `name->>'en' || name->>'ar'`.
  - At Jubail scale, category filter + geo + trigram is sufficient.
- **Admin back-office:** don't build it in the local-only studio, which is never deployed per project rules. Options are a small admin area in the portal app, gated by `platform_admins`, or Refine (MIT, React, has a Supabase data provider) inside the existing Vite stack. Retool/Appsmith would need the service key or a DB connection held by a third party, which conflicts with the key-handling rules. Inference only; tools not researched this session.
- **Reviews:**
  - `reviews(order_id unique, customer_id, vendor_id, rating smallint check 1..5, comment, created_at, vendor_reply)`.
  - Insert allowed only if the order is `delivered`/`collected` and belongs to `auth.uid()`.
  - Maintain `vendors.rating_avg/rating_count` via a trigger.
  - Use Bayesian averaging for ranking.

### Gaps

- No measured latency figures from Jubail/Dammam to Supabase Frankfurt vs Mumbai. Measure with a test project before committing.
- Saudi PDPL cross-border transfer rules were not researched here and need legal review.
- Cloudflare's first-party confirmation of the Jeddah and Dammam PoPs was not found.
- Postgres Arabic text-search configuration support was not verified.
- Mapbox/HERE pricing, Refine/Retool/Appsmith specifics and Cloudflare Queues pricing were not fetched due to the tool-call budget.
