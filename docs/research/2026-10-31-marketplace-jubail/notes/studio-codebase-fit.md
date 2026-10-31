# Al Ahillah studio codebase: fit for a multi-vendor local-services marketplace (Jubail laundry first)

Scope: internal study of the repository at `/home/user/alahillah-studio` (HEAD `0ffd33a`, 2026-10). All "sources" below are repo-relative file paths. "Implemented" means code/migrations exist in the repo; "planned" means it exists only in docs/prompts.

## 1. Current architecture, data model and repo maturity

### Takeaway

The repo is a single-company-per-site **website studio** (static Next.js sites per customer, a Puck editor on localhost, an owner portal PWA, two Cloudflare Workers, Supabase in Frankfurt). Phase 0 and most of Phase 1 are implemented (22 of 39 prompts done); bookings, products, orders, push, PDPL tooling and search exist only as prompts. Nothing marketplace-shaped (cross-company discovery, consumer accounts, geodata, payments) exists or is planned.

### Cited Findings

- **Vision**: "an internal website studio that works like Canva for business websites, and a simple 'My Business' portal"; owners manage requests and their own services/products; "Owners manage their data; our team manages the design." — [docs/plan/technical-plan.md §1](docs/plan/technical-plan.md)
- **Six parts**: local studio (laptop), GitHub repo + Actions, Supabase, router Worker (hostname → live build in R2 via KV), API Worker (forms, cron, rebuild trigger), static portal; "There is no application server for us to maintain." — [docs/plan/technical-plan.md §6](docs/plan/technical-plan.md)
- **Stack**: TypeScript, pnpm + Turborepo, Next.js 16.3 (studio + static-export renderer), Puck 0.23, Tailwind 4.3, shadcn/ui RTL, React + Vite PWA portal, Supabase Pro Frankfurt, Hono on Workers, Resend, Zod 4, next-intl / use-intl; "Keep it a modular monolith… Do not introduce microservices." — [docs/plan/technical-plan.md §7](docs/plan/technical-plan.md)
- **Cost target**: about $38/month at launch. — [docs/plan/technical-plan.md §8](docs/plan/technical-plan.md)
- **Business model**: setup fee + monthly fee per website + add-ons; no commission model. — [docs/plan/technical-plan.md §9](docs/plan/technical-plan.md)
- **Planned tables** (plan §20.2): `companies`, `memberships(user_id, company_id, role owner|staff)`, `staff_profiles(admin|developer)`, `service_categories`, `services`, `product_categories`, `products`, `photos`, `sites`, `site_releases`, `requests(type enquiry|quote|booking|order)`, `request_counters`, `quote_details`, `booking_details`, `order_details`, `order_items`, `request_events`, `request_status_transitions`, `activity_log`, `notification_outbox`, `push_subscriptions`. — [docs/plan/technical-plan.md §20.2](docs/plan/technical-plan.md)
- **Implemented migrations** (17 files, 2026-09-30 → 2026-10-11): `secure_defaults` (creates `private` schema), `tenancy`, `services`, `requests`, `storage_photos`, `p0_05_sites_catalog_updates`, `p1_04_*` (text rules, catalog, activity log, sites/releases, requests/outbox, review fixes), `p1_05_api_worker`, `p1_10_quote_service`, `p1_11_releases`, `p1_13_notifications`. — [supabase/migrations/](supabase/migrations)
- **Not implemented in SQL**: no `products`, `product_categories`, `booking_details`, `order_details`, `order_items` or `push_subscriptions` table exists in any migration (grep only finds "products" in a comment in `20261011073620_p1_10_quote_service.sql`). — [supabase/migrations/](supabase/migrations)
- `public.companies(id, slug, name jsonb {en,ar}, status active|suspended, default_locale en|ar, created_at, updated_at)` — no address, city, geo, category or rating columns. — [supabase/migrations/20260930192620_tenancy.sql](supabase/migrations/20260930192620_tenancy.sql)
- `public.memberships.role check (role in ('owner','staff'))`; `public.staff_profiles.role check (role in ('admin','developer'))`, written only by the secret key. — [supabase/migrations/20260930192620_tenancy.sql](supabase/migrations/20260930192620_tenancy.sql)
- `public.requests.type check (type in ('enquiry','quote'))`; statuses changed by P1-04 to `new|contacted|completed|cancelled`; fields `customer_name`, `phone`, `email`, `message`, `consent_at`, `consent_text_version`, later `site_id`, `release_id`, `marketing_opt_in`, `is_test`. No customer user id, address, schedule or amount. — [supabase/migrations/20260930192626_requests.sql](supabase/migrations/20260930192626_requests.sql), [supabase/migrations/20261005073658_p1_04_requests_and_outbox.sql](supabase/migrations/20261005073658_p1_04_requests_and_outbox.sql)
- `private.request_status_transitions` seeded only for `enquiry` and `quote`; `set_request_status` is the only way to change a status. — [supabase/migrations/20261005073658_p1_04_requests_and_outbox.sql](supabase/migrations/20261005073658_p1_04_requests_and_outbox.sql), [docs/adr/0014-request-statuses-from-module-registry.md](docs/adr/0014-request-statuses-from-module-registry.md)
- `services` columns: `company_id, category_id, name jsonb, short_desc jsonb, body jsonb, photo_id, price_label jsonb, featured, sort, visible, deleted_at` — price is a free-text localized **label**, not a number. — [supabase/migrations/20261005073655_p1_04_catalog.sql](supabase/migrations/20261005073655_p1_04_catalog.sql) (lines ~170–186)
- `private.notification_outbox.channel check (channel in ('email'))`; templates limited to `request_received_owner`, `request_received_visitor`. — [supabase/migrations/20261005073658_p1_04_requests_and_outbox.sql](supabase/migrations/20261005073658_p1_04_requests_and_outbox.sql), [supabase/migrations/20261011194336_p1_13_notifications.sql](supabase/migrations/20261011194336_p1_13_notifications.sql)
- `activity_log.entity_type check in ('service','service_category','photo')`, `actor_kind in ('member','agency','system')`. — [supabase/migrations/20261005073656_p1_04_activity_log.sql](supabase/migrations/20261005073656_p1_04_activity_log.sql)
- 29 pgTAP-style DB test files exist (`00-lockdown` … `28-notifications`), incl. RLS cross-company tests. — [supabase/tests/database/](supabase/tests/database)
- **Prompt status**: Phase 0: 6 ✅, P0-04 ⏸ (domains). Phase 1: 16 ✅ of 19; P1-12 router 🟨, P1-19 visual pass 🟨, P1-16 hardening/launch ⬜. Phase 2 (P2-01 booking, P2-02 product catalog, P2-03 portal products, P2-04 import, P2-05 web push, P2-06 PDPL tooling, P2-07, P2-08): all ⬜. Phase 3 (P3-01 orders/cart, P3-02 export, P3-03 WhatsApp Cloud API, P3-04 catalog search, P3-05 hosted studio): all ⬜. Total ≈22/39 done. — [docs/prompts/README.md](docs/prompts/README.md)
- Recent commits: portal (`f30add9`, P1-14), templates Base/Services/Cleaning (`6d8e5c6`), company site (`4cc628f`), visual pass (`ab3e4a2`). — `git log` of the repo
- Existing templates: `templates/base`, `templates/services`, `templates/cleaning`; sites: `alahillah`, `demo-base`, `demo-cleaning`, `demo-services`, `p0-05-test`. The cleaning template's catalog seed is home cleaning priced in AED ("AED 45 per hour"). — [templates/cleaning/catalog-seed.json](templates/cleaning/catalog-seed.json)
- No real paying customer is yet live (Phase 1 completion criterion 10 "At least three paying customers are live" depends on P1-16, still ⬜). — [docs/plan/technical-plan.md §28](docs/plan/technical-plan.md), [docs/prompts/README.md](docs/prompts/README.md)

### Inferences

- The codebase is young (first migration 2026-09-30) but disciplined: strong conventions (RLS tests, bilingual text checks, append-only migrations, ADRs). A marketplace would be a new product on the same foundations rather than a feature of the current one.
- The DB layer is the most reusable asset; the rendering/publishing pipeline (studio, Puck, static releases) is the least relevant to a marketplace app.

### Gaps

- Did not read every migration body line-by-line (e.g. all RLS policy text on `sites`); tables/constraints were confirmed by grep.
- Did not verify whether any Supabase prod data or live customers exist beyond docs.

## 2. Mapping existing concepts onto a marketplace (reuse as-is vs extend)

### Takeaway

`companies` → vendors (laundries), `services`/`service_categories` → vendor price lists, `requests` + `request_events` + `set_request_status` → order core, `memberships` → vendor staff, portal → vendor dashboard, `notification_outbox` → notification queue, module registry → order/booking status machines. Each needs extension (numeric prices, geodata, customer ids, addresses, schedules, new roles); none can be used unchanged for a consumer-facing order flow.

### Cited Findings

- **Module registry** (implemented): `ModuleKey = display|services|quotes|booking|catalog|enquiries|orders`, each with `requires`, `sections`, `forms`, `statuses`, `transitions`, `portalTabs`, `availableFrom`, bilingual `messages`; `defineModule` validates transitions. Booking statuses `new→contacted→confirmed→completed|cancelled`; orders `new→confirmed→ready→completed|cancelled`. — [packages/modules/src/index.ts](packages/modules/src/index.ts)
- Plan §20.4's order model is richer (Received → Confirmed → Preparing → Ready or Dispatched → Completed; Rejected/Cancelled) and "reconciled with the registry when their modules are built (P2-01, P3-01)". — [docs/plan/technical-plan.md §20.4](docs/plan/technical-plan.md)
- Website types are module presets (`business-display`, `services`, `booking-request`, `product-catalog`, `order-request`). — [packages/modules/src/index.ts](packages/modules/src/index.ts), [docs/plan/technical-plan.md §4](docs/plan/technical-plan.md)
- Booking module (planned) is "Manual confirmation; no real-time availability"; Order Requests "Manual confirmation; no online payment". — [docs/plan/technical-plan.md §4](docs/plan/technical-plan.md)
- P3-01 (planned) orders: `order_details`, `order_items` snapshot of name/SKU/unit price/quantity, prices validated against the live release's price list in `submit_request`, `CartDrawer`, `CheckoutForm` (delivery or collection, address), portal Orders view, "no payment taken" wording. — [docs/prompts/phase-3/P3-01-order-requests.md](docs/prompts/phase-3/P3-01-order-requests.md)
- **Forms path** (implemented): static sites POST to the api Worker `FORM_PATH`; Worker checks Origin against the site's hostnames, honeypot, Zod, Turnstile, rate limit, then calls `submit_request(...)` in one transaction (numbering, request + first event, outbox). — [docs/plan/technical-plan.md §20.1](docs/plan/technical-plan.md), [apps/api/src/app.ts](apps/api/src/app.ts), [apps/api/src/forms.ts](apps/api/src/forms.ts)
- api Worker routes: `GET /health`, `POST FORM_PATH`, `POST WEBHOOK_PATH` (Resend); crons `* * * * *`, `*/5 * * * *`, `0 23 * * *`. — [apps/api/src/app.ts](apps/api/src/app.ts), [apps/api/wrangler.jsonc](apps/api/wrangler.jsonc)
- Request references `QT-0042`, `EQ-0042`, `BK-0042`, `TEST-` prefix, per-company counters (`request_counters` keyed by company, type, is_test). — [docs/plan/technical-plan.md §20.3](docs/plan/technical-plan.md), [packages/data/src/reference.ts](packages/data/src/reference.ts)
- **Portal** (implemented, P1-14): routes `requests` (filters new/active/done), `request/:id`, `services`, `categories`, `staff`; company comes from memberships, "RLS decides". Files: `apps/portal/src/requests/RequestsList.tsx`, `RequestDetail.tsx`, `whatsapp-message.ts`, `catalog/CatalogTab.tsx`, `site/SiteStatusBanner.tsx`, `onboarding/Onboarding.tsx`. — [apps/portal/src/app/route.ts](apps/portal/src/app/route.ts), [apps/portal/src/app/company.ts](apps/portal/src/app/company.ts)
- Shared catalog editor UI (bilingual fields, photo picker, reorder, recently removed) lives in `packages/ui/src/catalog/*` and is used by both studio and portal. — [packages/ui/src/catalog/](packages/ui/src/catalog)
- `@alahillah/data`: typed Supabase client (`createBrowserClient` rejects secret keys), repositories for `requests`, `services`, `photos`, Zod schemas, transition check vs registry. — [packages/data/src/client.ts](packages/data/src/client.ts), [packages/data/src/repositories/](packages/data/src/repositories)
- `@alahillah/notifications`: two emails as pure TS functions (HTML + text, EN/AR snapshots); outbox with leases, retries 1/5/15/60/240 min, `dead` after 6th attempt; recipients rewritten to test inbox outside production. — [packages/notifications/src/](packages/notifications/src), [docs/adr/0017-email-templates-as-typescript-functions.md](docs/adr/0017-email-templates-as-typescript-functions.md), [docs/plan/technical-plan.md §21](docs/plan/technical-plan.md)
- **Templates/sites** → per-vendor storefronts: a site = `sites/<slug>/site.json` + pages JSON; `site.json` holds `companyId`, `domains`, `locales`, `modules`, `floatingContact`. — [sites/demo-cleaning/site.json](sites/demo-cleaning/site.json), [docs/adr/0001-copy-data-not-code.md](docs/adr/0001-copy-data-not-code.md)
- Business location is stored only as section props in the design JSON (`HoursContactMap` `location: {lat, lng}`, default Dubai 25.2048, 55.2708), not in the database. — [packages/sections/src/hours-contact-map/schema.ts](packages/sections/src/hours-contact-map/schema.ts), [packages/sections/src/hours-contact-map/index.ts](packages/sections/src/hours-contact-map/index.ts)
- Catalog data reaches visitors only through static builds: owner edit → `mark_catalog_changed` → cron `claim_due_catalog_updates` → GitHub `workflow_dispatch` catalog-update build, capped at 20 builds per site per 24 h. — [docs/plan/technical-plan.md §20.5](docs/plan/technical-plan.md), [supabase/migrations/20261002071041_p0_05_sites_catalog_updates.sql](supabase/migrations/20261002071041_p0_05_sites_catalog_updates.sql), [docs/adr/0013-catalog-update-dispatch-github-app.md](docs/adr/0013-catalog-update-dispatch-github-app.md)

### Inferences

- **Reuse as-is**: RLS helper pattern (`private.member_company_ids()`, `is_agency_staff()` with aal2), localized-text check functions (`private.is_localized_text`, `is_plain_text`), soft delete + purge, `activity_log` trigger pattern, outbox dispatcher, `request_events` append-only history, test-mode isolation, i18n package, UI kit, OTP sign-in screen logic.
- **Extend**: `companies` (city, address, geo point, service area, category, hours, rating aggregate, status `pending/active`), `services` (numeric `price` + `unit` per item/kg, turnaround), `requests` (customer `user_id`, address, pickup/delivery windows, totals, driver), new `laundry`/`pickup` module in the registry, new outbox channels (push, WhatsApp, SMS) and templates.
- **Low relevance for the marketplace app itself**: Puck studio, static release pipeline, router Worker — but they remain useful for optional per-vendor SEO storefront websites (an upsell), since a laundry could still get a template site.
- The 20-builds/day static rebuild loop is unsuitable for live marketplace availability/prices; the marketplace app must read Supabase live.

### Gaps

- Did not inspect `submit_request` latest body in full to see how easily a new request type plugs in (it has been redefined five times across migrations).

## 3. What is missing for a marketplace

### Takeaway

Every marketplace-specific capability is absent from both code and plan: no consumer accounts (sign-up is disabled), no anonymous/public read access to Supabase, no cross-company queries, no PostGIS or geodata, no pickup/delivery scheduling, no driver role, no ratings, no payments/commission, single country/currency/timezone hard-coded to UAE.

### Cited Findings

- **Consumer accounts**: `[auth] enable_signup = false` with comment "Al Ahillah: off. The agency creates every owner and staff account"; anonymous sign-ins off; `[auth.sms] enable_signup = false`; Apple provider disabled. — [supabase/config.toml](supabase/config.toml) (lines ~174–178, 264–268, 330)
- Portal OTP: sending a code to an unknown email answers `422 otp_disabled` (no account auto-creation). — [apps/portal/src/auth/otp.ts](apps/portal/src/auth/otp.ts)
- Website visitors are not users: requests store `customer_name/phone/email` as free text; `request_events.actor_id` null "for the website visitor's submission". — [supabase/migrations/20260930192626_requests.sql](supabase/migrations/20260930192626_requests.sql)
- **No public data API**: "The static sites never talk to Supabase directly. Only the Worker holds the server key"; companies table policy header "anon reaches nothing". — [docs/plan/technical-plan.md §20.1](docs/plan/technical-plan.md), [supabase/migrations/20260930192620_tenancy.sql](supabase/migrations/20260930192620_tenancy.sql)
- **Cross-company search**: only P3-04 "Search service for large catalogs" (within one site's catalog) is planned; nothing for discovery across companies. — [docs/prompts/README.md](docs/prompts/README.md)
- **Geolocation**: no `create extension postgis` (no extension created in any migration); no lat/lng columns in SQL; only Postgres extensions schema on the search path in config. — [supabase/migrations/](supabase/migrations), [supabase/config.toml](supabase/config.toml)
- **Order lifecycle / scheduling**: `booking_details(preferred_date, preferred_time)` and `order_details(fulfilment, address)` are planned only; booking is explicitly "no real-time availability"; §30 defers "Real-time availability and guaranteed booking; calendar sync" and "Real-time inventory". — [docs/plan/technical-plan.md §4, §20.2, §30](docs/plan/technical-plan.md)
- **Roles**: only `owner|staff` per company and `admin|developer` agency staff; no driver/courier, no consumer, no platform-ops role distinct from developers. — [supabase/migrations/20260930192620_tenancy.sql](supabase/migrations/20260930192620_tenancy.sql)
- **Platform admin**: agency staff access every company only with an aal2 (TOTP) session; staff rows written only via secret key. This is the nearest analogue to a marketplace admin. — [supabase/migrations/20260930192620_tenancy.sql](supabase/migrations/20260930192620_tenancy.sql)
- **Ratings/reviews**: only a static `Testimonials` section with owner/developer-entered quotes in design JSON. — [packages/modules/src/index.ts](packages/modules/src/index.ts), [packages/sections/src/testimonials/index.ts](packages/sections/src/testimonials/index.ts)
- **Payments**: "The platform never requests or stores card details"; §30 defers "Online payment processing". — [docs/plan/technical-plan.md §23, §30](docs/plan/technical-plan.md)
- **Single region/locale**: `ar: "ar-AE-u-nu-latn"`, `formatCurrency` hard-codes `currency: "AED"`, dates `timeZone: "Asia/Dubai"`; portal `TIME_ZONE = "Asia/Dubai"`; plan bans `ar-SA` ("can switch to Arabic-Indic digits and the Hijri calendar"). — [packages/i18n/src/index.ts](packages/i18n/src/index.ts), [apps/portal/src/requests/time.ts](apps/portal/src/requests/time.ts), [docs/plan/technical-plan.md §22](docs/plan/technical-plan.md)
- Phone validation is generic (`/^\+?[0-9][0-9 ()-]{5,19}$/`), not UAE-specific, so Saudi `+966` numbers pass. — [packages/data/src/schemas.ts](packages/data/src/schemas.ts)
- **Notifications**: email only now; Web Push P2-05 and WhatsApp Cloud API P3-03 planned; "Avoid SMS: it needs TDRA sender-ID registration in the UAE." — [docs/plan/technical-plan.md §21](docs/plan/technical-plan.md), [docs/prompts/README.md](docs/prompts/README.md)
- **Multi-city**: no city/region entity anywhere; Saudi Arabia, Jubail or SAR do not appear in plan/ADR docs (only a passing note on a hypothetical `/ar-sa/` variant in a research note). — [docs/research/notes/arabic_rtl_i18n.md](docs/research/notes/arabic_rtl_i18n.md)
- `push_subscriptions(id, user_id, endpoint, keys)` planned for Phase 2 (web push, not native FCM/APNs). — [docs/plan/technical-plan.md §20.2](docs/plan/technical-plan.md)

### Inferences

- Minimum new schema for laundry MVP: `customer_profiles` (auth user, phone, locale), `customer_addresses` (geo point, district, building), `cities`/`service_areas` (polygons or radius per vendor), vendor geo + coverage on `companies` (or a `vendor_profiles` table), numeric price list (`services.price`, `unit`), `orders` + `order_items` + `order_events` (or `requests` type `laundry_order` with detail tables), `pickup_slots` / time windows, `drivers`/`assignments`, `reviews`, `payments`/`payouts`/`commission` ledger, device push tokens.
- RLS must gain a second axis: rows readable by the **customer** (`customer_id = auth.uid()`) as well as the vendor (`company_id in member_company_ids()`), plus public read of vendor listings (anon/authenticated `select` on a curated view), which contradicts the current "anon reaches nothing" posture and needs explicit design + tests.
- PostGIS is available as an extension in Supabase generally, but enabling it is a new migration; this repo has never done so (external confirmation belongs to another researcher).

### Gaps

- Whether Supabase phone/SMS OTP providers would be acceptable for Saudi consumers was not researched (out of repo scope).

## 4. Conflicts with non-negotiable rules and ADRs (needing new ADRs)

### Takeaway

Several CLAUDE.md rules and ADRs are written for a "website studio for UAE businesses" and directly conflict with a consumer marketplace: no payments, static-only customer sites, sign-up disabled, owners-edit-data-only, Frankfurt data residency under UAE PDPL framing, UAE locale/currency/timezone, studio localhost-only, and "Native mobile app" deferred. A marketplace needs a set of new ADRs (or a separate product/plan) rather than a feature prompt.

### Cited Findings

- Rule 8 "**No payments.** Never collect or store card or payment details." — [CLAUDE.md](CLAUDE.md); plan §23 "The platform never requests or stores card details"; §30 defers online payments. — [docs/plan/technical-plan.md](docs/plan/technical-plan.md)
- Rule 9 "**Customer sites are static.** No server code, secrets or Supabase keys in site builds." and ADR-0003 (immutable static release per version, rollback by KV pointer). — [CLAUDE.md](CLAUDE.md), [docs/adr/0003-static-release-per-version.md](docs/adr/0003-static-release-per-version.md)
- Rule 7 / ADR-0006 "Owners never edit layout, sections or theme" — compatible with a vendor dashboard (vendors edit data), but a marketplace's vendor listing page is platform-owned design, which fits this rule. — [docs/adr/0006-owners-edit-data-not-design.md](docs/adr/0006-owners-edit-data-not-design.md)
- Rule 1 / ADR-0001 "Copy data, not code… Customer specifics live only in `sites/<slug>/` JSON and that company's Supabase rows" — a marketplace's cross-company data and consumer data fit no `sites/<slug>` folder. — [CLAUDE.md](CLAUDE.md), [docs/adr/0001-copy-data-not-code.md](docs/adr/0001-copy-data-not-code.md)
- ADR-0002 platform GitHub + Supabase + Cloudflare; plan §5 "**Supabase Pro, Frankfurt (eu-central-1)**"; research note: "No Middle East region exists in the list" and "the region is fixed at creation and moving needs a migration to a new project". — [docs/adr/0002-platform-github-supabase-cloudflare.md](docs/adr/0002-platform-github-supabase-cloudflare.md), [docs/research/2026-09-29-p0-00-supabase-resend-deepl.md](docs/research/2026-09-29-p0-00-supabase-resend-deepl.md) (lines 96, 120)
- Privacy framing is **UAE PDPL (Federal Decree-Law 45/2021)** with the agency as processor and the business as controller; "a documented legal basis for storing data in the EU (Frankfurt)"; Phase 3 option "UAE-region storage for requests data". P2-06 PDPL tooling researches only UAE law. — [docs/plan/technical-plan.md §23, §27](docs/plan/technical-plan.md), [docs/prompts/phase-2/P2-06-pdpl-data-tooling.md](docs/prompts/phase-2/P2-06-pdpl-data-tooling.md)
- In a marketplace the platform collects consumer data directly (accounts, addresses, location), making Al Ahillah a **controller**, not just a processor — the plan's processor/controller split assumes the business owns visitor data. — [docs/plan/technical-plan.md §23](docs/plan/technical-plan.md)
- Rule 4: numbers/dates "with `@alahillah/i18n` (`ar-AE-u-nu-latn`)"; plan §22 forbids bare `ar`/`ar-SA`; currency "AED"/"د.إ". Saudi use needs SAR and `Asia/Riyadh` (UTC+3 vs Dubai UTC+4). — [CLAUDE.md](CLAUDE.md), [docs/plan/technical-plan.md §22](docs/plan/technical-plan.md), [packages/i18n/src/index.ts](packages/i18n/src/index.ts)
- ADR-0005 "The studio runs only on developer laptops and never ships"; any platform-admin/ops console for vendor onboarding, disputes, payouts cannot live in the studio. — [docs/adr/0005-local-studio-designs-in-git.md](docs/adr/0005-local-studio-designs-in-git.md)
- Plan §30 defers "Native mobile app (the portal is an installable web app)", "Real-time availability", "Microservices", "Public template marketplace". — [docs/plan/technical-plan.md §30](docs/plan/technical-plan.md)
- Plan §6/§23: "Public code is limited to two small Workers and a static portal app"; api Worker "exposes only the form and health endpoints". A consumer app needs a much wider public API surface (or direct Supabase access with RLS). — [docs/plan/technical-plan.md §6, §23](docs/plan/technical-plan.md)
- Rule 5: secret key only in the api Worker and CI — compatible with a marketplace if consumer/vendor apps use the publishable key + RLS like the portal. — [CLAUDE.md](CLAUDE.md)
- Rule 3/ADR-0007: missing Arabic hides the item — would hide vendor services lacking Arabic in a Saudi marketplace (probably desirable, but vendors must write Arabic; ADR-0015 forbids machine translation in Phase 1). — [docs/adr/0007-bilingual-content-model.md](docs/adr/0007-bilingual-content-model.md), [docs/adr/0015-arabic-written-by-people-translate-deferred.md](docs/adr/0015-arabic-written-by-people-translate-deferred.md)
- Rule 6 migrations append-only and "Every schema change ships with RLS policies and tests" — compatible; marketplace tables would be new migrations. — [CLAUDE.md](CLAUDE.md)
- Roadmap principle "Sell first… later modules are built when customers pay"; Phase 1 still targets 3–5 UAE website customers, P1-16 launch not started. — [docs/plan/technical-plan.md §27, §31](docs/plan/technical-plan.md), [docs/prompts/README.md](docs/prompts/README.md)
- Domain/brand assumptions: portal at `portal.<agency>.ae`, sites on `.ae`, Cloudflare Dubai/Fujairah POPs mentioned for latency. — [docs/plan/technical-plan.md §8, §16](docs/plan/technical-plan.md)

### Inferences

- New ADRs likely needed: (1) marketplace as a second product sharing the monorepo/packages (scope decision); (2) consumer accounts and self sign-up (phone OTP); (3) public read model for vendor discovery (RLS + views); (4) payments/commission (overrides rule 8 — or keep cash-on-delivery to defer); (5) data residency and Saudi PDPL (controller role, region choice; Supabase has no ME region per the repo's own research); (6) multi-country locale/currency/timezone (`ar-SA-u-nu-latn`/`ca-gregory` or generalized formatter); (7) native mobile app (overrides §30 deferral); (8) live data reads instead of static catalog builds for the marketplace surface; (9) a hosted admin console (overrides "studio localhost-only" for ops, or a separate admin app).
- Rule 1 ("never special-case code for one customer") is actually aligned with a marketplace (one codebase, many vendors) — the conflict is only that its storage locations assume per-site design folders.
- Mixing marketplace work into this repo would collide with the current plan's Phase 1 launch priorities; CLAUDE.md "Stop and ask when the prompt conflicts with the plan, an ADR or these rules" means this needs an explicit user decision.

### Gaps

- Saudi PDPL specifics and Supabase region availability today are outside the repo; flagged for other researchers.

## 5. Portability to mobile (React Native / Expo) and PWA status

### Takeaway

The portal is already an installable bilingual PWA. For a React Native/Expo app, `@alahillah/modules` (zero deps), `@alahillah/i18n` (use-intl only), `@alahillah/data` (supabase-js + zod) and parts of `@alahillah/notifications` are platform-neutral and shareable; `@alahillah/ui`, `@alahillah/sections` and `@alahillah/engine` are DOM/Tailwind/Radix/Puck-bound and not reusable on native.

### Cited Findings

- Portal is a PWA: `apps/portal/public/manifest.webmanifest`, `manifest.ar.webmanifest`, icons, `src/pwa/register.ts`, `src/pwa/online.ts`, `shell-cache.ts`; P1-14 commit "email-code sign-in, requests, catalog tabs, website status, PWA, deploy". — [apps/portal/](apps/portal), `git log` `f30add9`, [docs/research/2026-10-12-P1-14-pwa.md](docs/research/2026-10-12-P1-14-pwa.md)
- Portal rules: "Mobile-first (owners use phones). Installable PWA." Uses only publishable key + session. — [.claude/rules/portal.md](.claude/rules/portal.md)
- Package dependencies (from each package.json):
  - `@alahillah/modules`: no dependencies.
  - `@alahillah/i18n`: `use-intl` only; exports locale tags, `formatCurrency` (AED), dates (Asia/Dubai), `pickLocalized`, message parity checks.
  - `@alahillah/data`: `@alahillah/modules`, `@supabase/supabase-js`, `zod`; `createBrowserClient` uses supabase-js default storage (would need AsyncStorage/SecureStore adapter on RN); `detectSessionInUrl: false`.
  - `@alahillah/notifications`: `@alahillah/i18n` only (server-side email HTML/text).
  - `@alahillah/ui`: `radix-ui`, `class-variance-authority`, `tailwind-merge`, `sonner`, Fontsource fonts — web DOM only.
  - `@alahillah/sections`: React + `lucide-react` + engine — web sections for static sites.
  - `@alahillah/engine`: `@puckeditor/core`, `prettier`, `react`, `zod` — design-file tooling.
    — [packages/*/package.json](packages)
- Data client guard: refuses `sb_secret_…` keys in client code — reusable safety for mobile. — [packages/data/src/client.ts](packages/data/src/client.ts)
- Portal OTP helper normalizes Arabic-Indic digits in typed codes — reusable logic. — [apps/portal/src/auth/otp.ts](apps/portal/src/auth/otp.ts)
- Web Push (P2-05) planned against `push_subscriptions(endpoint, keys)` — browser push only; no FCM/APNs/Expo push. — [docs/plan/technical-plan.md §20.2, §21](docs/plan/technical-plan.md)

### Inferences

- An Expo app could import `@alahillah/data`, `@alahillah/modules` and `@alahillah/i18n` directly if the packages publish plain TS (they're workspace packages with `src/*.ts`), after making the Supabase client accept a storage adapter and generalizing locale/currency/timezone.
- A fast path for the vendor side is extending the existing portal PWA (vendor dashboard); consumer and driver apps would be new (PWA first or Expo).
- Native push needs a new outbox channel and a device-token table distinct from the planned web `push_subscriptions`.

### Gaps

- Did not test whether `packages/*` build under Metro (exports/conditions, `.ts` extension imports like `./database.types.ts`).
