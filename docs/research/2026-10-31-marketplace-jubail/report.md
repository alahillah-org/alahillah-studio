# Win Jubail laundries first, then expand

A Jubail laundry marketplace is realistic for a two-developer team, but the first product to build is a cheap tool for the laundries, not a consumer app. In Jubail, the real competition is the laundries themselves: they already take WhatsApp orders and deliver with their own staff. The only multi-vendor rival with a Jubail presence (Justclean) shows no confirmed local vendors. Four Saudi rules shape the business model before any code is written. **First, tasattur (commercial concealment):** an expat on a work visa cannot own the business behind a Saudi name. **Second, VAT:** since **1 Jan 2026** a platform that controls prices, payment or complaints can become the "deemed supplier" and owe 15% VAT on the whole order. **Third, payments:** with no SAMA licence, the platform cannot hold customer money and pass it on to vendors. **Fourth, delivery:** TGA rules restrict who may deliver, so platform-dispatched couriers wait. Together these point to a launch where vendors set their own prices, deliver with their own licensed staff and collect payment themselves, while the platform earns a subscription or small commission. The existing studio contributes its database discipline (RLS (row-level security) patterns, the request/event/status machinery, the outbox, i18n, the portal) far more than its Puck/static-release pipeline. It needs about nine new decisions (ADRs), from consumer sign-up to Saudi data residency. The biggest technical unknown is SDAIA's draft amendment requiring personal data to be stored inside the Kingdom, open for consultation until **5 Nov 2026**. Supabase has no Middle East region, so every design choice should keep a move to a Saudi-hosted Postgres cheap. For mobile, the recommended path is PWA (installable web app) for customers and vendors at launch, then separate Expo customer and driver apps that share TypeScript packages with the monorepo.

> **How to read this report.** Facts carry an inline source. Statements marked **[Estimate]** are this author's judgment or arithmetic and are not sourced. Items marked **[Lawyer]** or **[Accountant]** must be confirmed by a Saudi-licensed lawyer or a ZATCA-registered accountant before you act. Repo facts cite paths in this repository. This is not legal or tax advice.

## Jubail is a supply-side tool business before it is a consumer marketplace

### A mid-sized, expat-heavy city with three different laundry customers

Jubail governorate had **505,162 residents in the 2022 census**, 9.9% of the Eastern Province ([Saudipedia](https://saudipedia.com/en/article/1190/geography/provinces-and-cities/jubail-governorate)). The Royal Commission's industrial city alone counts about **254,000 residents at night and 380,000 by day**, with about 125,000 commuters. The quote is undated, probably 2016–2019 ([OGN News](https://ognnews.com/ArticleOGN/459821/Bringing_life_to_the_industrial_cities)). The Eastern Region is **about 42% non-Saudi** ([GLMM / Census 2022](https://gulfmigration.grc.net/saudi-arabia-population-by-nationality-saudi-non-saudi-and-administrative-region-governorate-of-residence-2022/?print=pdf)). No Jubail-only nationality split could be verified.

**[Estimate]** That mix produces three demand pockets with different needs:

- **Saudi families** in Jubail Al Balad and the industrial-city housing districts. Their orders are thobes, abayas, blankets and carpets, with high value per item and Arabic-first UI.
- **Professional expats** in compounds and RCJY housing. They are app-native, want English, and use dry cleaning and shirt services.
- **Bachelor and camp workers.** They are price-sensitive, often served under contractor B2B contracts, and buy per-kg wash-and-fold.

The commuter inflow means drop-off near workplaces matters as much as home pickup.

### The market is small, prices are low, and a basket is about SAR 45–90

Published KSA "laundry services" market sizes cluster around **USD 118–120M** ([BlueWeave, USD 118.21M for 2024](https://www.blueweaveconsulting.com/press-release/saudi-arabia-dry-cleaning-and-laundry-services-market-reach-usd-211-55-million-by-2031); [Grand View, USD 118.9M for 2022](https://www.grandviewresearch.com/horizon/outlook/laundry-services-market/saudi-arabia)). That is implausibly low for 32 million people, so read it as a narrow definition. An "online laundry" figure of USD 746M–999M from another firm is internally inconsistent; ignore it. **[Estimate]** A pro-rata Jubail share of the low figure is about SAR 7–8M a year. Treat that as a floor, not a forecast.

Item prices are small:

- Kleen charges **SAR 5.75 to wash and iron a thobe** and **SAR 14.95 for an abaya** ([Kleen](https://kleen.sa/pricelist.html)).
- App operators price by bag: Ghaseel's small and large bags cost **SAR 65 / 95** ([Ghaseel](https://goghaseel.com/ghaseel-services.html)). Laundryheap charges **SAR 65 per 6 kg** with free pickup, in Riyadh and Jeddah only ([Laundryheap](https://www.laundryheap.com/en-sa/prices)).

**[Estimate]** A typical neighbourhood basket comes to about SAR 45, and an app order to about SAR 60–90. That low order value against fixed pickup effort is the core economic tension.

### Competition: Justclean on paper, WhatsApp in practice

**Justclean** is the only confirmed multi-vendor laundry aggregator in KSA. It started as an on-demand laundry marketplace and added SaaS and logistics ([Wamda 2022](https://www.wamda.com/index.php/2022/03/laundry-app-justclean-raises-6-million-investment)), and reported total funding is roughly USD 21–30M ([Forbes ME](https://www.forbesmiddleeast.com/lists/50-most-funded-startups-2022/justclean/); [Craft](https://craft.co/justclean)). It has an **"Al Jubail" area page, but the fetched page listed no vendors** ([Justclean Jubail](https://justclean.com/sa/services/laundry?area=al-jubail&lang=en)). Install the app and check whether Jubail laundries are live. That is the single most useful competitive check you can do this week.

Other players:

- **Soapss** runs a vendor app for laundries registered on its platform (developer in Riyadh) ([Google Play](https://play.google.com/store/apps/details?id=com.sabonahvendor&hl=en_GB)).
- **Clean.cloud** sells laundry SaaS in Saudi cities ([Clean.cloud](https://clean.cloud/sa/)), so laundries already have white-label options to compare against.
- **CleanLine, Laundryheap, Washlee, Washer and SPIC** are single-operator brands in other cities.
- Offline, **Aljabr Laundry has five Jubail branches**, and Al Rahden operates in Jubail Al Balad ([ich.ma](https://ich.ma/ar5/cat/%D9%85%D8%BA%D8%B3%D9%84%D8%A9-%D8%A7%D9%84%D8%AC%D8%A8%D9%8A%D9%84/); [Al Rahden](https://www.alrahdenlaundry.com/Branch.php?id=Eastern)). Aljabr advertises its own delivery "up to Al-Ahsa and Jubail" ([Aljabr](https://aljabrlaundry.shop/shipping-and-payment)).
- The super-apps (HungerStation, Mrsool, ToYou) showed no laundry vertical ([ksaexpats](https://ksaexpats.com/?p=37388)).

**[Estimate]** The status quo is the competitor: a customer messages the laundry on WhatsApp, or asks a Mrsool courier to fetch the bag. Chains with their own fleets will resist commission. Independent single-shop laundries are the likely first partners.

### Business model: subscription-led, with a low or zero commission

Saudi food-delivery commissions are reported at roughly **12% (Jahez, per a business podcast summary) to 20–30% (HungerStation, per blogs)**. These sources are weak and conflict ([Sawalif summary](https://videohighlight.com/v/l42RJD1xAf0); [Deonde](https://deonde.co/blog/hungerstation-business-model/)). Saudis do pay for subscriptions: **HungerStation Plus passed 10 million subscribers** ([Sharikat Mubasher](https://sharikatmubasher.com/media-hub/news/21489246/hungerstation-plus-surpasses-10mn-subscribers-100mn-orders?lang=en)). No laundry-specific commission benchmark exists in KSA.

**[Estimate] Illustrative unit economics** (none of this is sourced):

| Item                                          | Amount                |
| --------------------------------------------- | --------------------- |
| Average order value (AOV)                     | SAR 70                |
| Commission at 12%                             | SAR 8.40              |
| Customer service fee                          | SAR 3–5               |
| Card/mada processing (if online)              | about –SAR 1.50       |
| Contribution per order                        | about SAR 10          |
| Orders/month to cover about SAR 30k team cost | about 3,000 (100/day) |

At 100 orders a day, Jubail yields roughly SAR 30–40k a month in revenue. That covers a small team but is not a venture outcome. Scale needs Dammam/Khobar/Qatif, more categories, or B2B volume.

The model that best fits the legal constraints in the next section is **"SaaS-first"**. Each laundry pays about SAR 199–399 a month **[Estimate]** for a storefront, WhatsApp order link, order board and customer notifications, with a 0–5% commission on marketplace-sourced orders. The first 60–90 days are free. This lowers the incentive to bypass the platform, and vendors bring their existing customers, which solves the chicken-and-egg problem. Pure commission is simpler to explain but invites bypass in a city where vendor and customer already have each other's WhatsApp numbers.

**Go-to-market.** WhatsApp, Snapchat and TikTok dominate. One 2024 count puts WhatsApp at 83.1%, TikTok at 71.8% and Snapchat at 70.5% of users ([GMI 2024](https://www.globalmediainsight.com/blog/saudi-arabia-social-media-statistics/)), and Eastern Province laundries already advertise through paid city TikTok accounts ([TikTok @alkhobar_city](https://www.tiktok.com/@alkhobar_city/video/7519246786561576210)). **[Estimate]** Sign 8–15 laundries door to door across Al Balad, Al Urayfi, Al Dakhal Al Mahdud and the industrial-city districts. Then buy local Snapchat and TikTok influencer posts, and pursue contractor camps, hotels and company housing as the year-one revenue anchor.

**Category expansion.** Saudi home-services marketplaces have raised only modest rounds: Ajeer about USD 533k ([MENAbytes](https://www.menabytes.com/ajeer-533k/)), B8ak in Khobar USD 2M seed ([MENAbytes](https://www.menabytes.com/b8ak-seed/)), Matic USD 3M ([MENAbytes](https://www.menabytes.com/matic-series-a/)). Urban Company entered via a 2025 JV with SMASCO ([Inc42](https://inc42.com/?p=482429)). Depth in one category and one city beats breadth. **[Estimate]** The natural add-on order is:

1. carpet and sofa cleaning (same vendors);
2. tailoring and alterations;
3. car wash, where mobile car-wash apps already exist ([Al Muraba](https://www.almuraba.net/?p=511805));
4. home cleaning;
5. AC maintenance.

## Four Saudi rules decide the business model before any code

### Who holds the CR is the highest legal risk in the project

A Saudi national can form a company and get a Commercial Registration (CR) through the Saudi Business Center. Under the new Investment Law, a foreign founder now needs a **MISA "Investment Registration"**, which replaced the MISA licence in Feb 2025 ([Clyde & Co, Sept 2025](https://www.clydeco.com/en/insights/2025/09/ksa-investment-law-implementing-regulations); [Baker McKenzie](https://insightplus.bakermckenzie.com/bm/banking-finance_1/saudi-arabia-publication-of-the-saudi-investment-laws-implementing-regulations)). Minimum-capital rules for some activities were not explicitly removed.

The **Anti-Concealment Law** bars non-Saudis from activities they are not licensed for. Running a business under a Saudi citizen's name is concealment, with **fines up to SAR 5M, closure and deportation** ([MISA-hosted law text](https://misa.gov.sa/app/uploads/2025/07/Anti-Concealment-Law.pdf); [BSA Law](https://bsalaw.com/insight/the-new-anti-concealment-law-in-saudi-arabia/)). A work-visa expat's side business is the classic pattern.

The lawful routes are:

- a Saudi co-founder who genuinely owns and controls the company;
- Premium Residency (reportedly eligible for Investment Registration) **[Lawyer]**;
- a foreign-owned company with MISA registration, which likely means leaving your current sponsor **[Lawyer]**.

Jubail adds a location quirk. Premises inside Jubail Industrial City are licensed by RCJY through its Shamel portal, while premises in Jubail town use Balady. That source is weak **[Lawyer]** ([Rukn Services](https://rukn-services.com/مكتب-خدمات-الكترونية-الجبيل/)). The exact 6-digit activity codes for an "electronic platform" are unverified. Online retail commonly sits under ISIC 4791 ([Noblecore](https://noblecoreksa.com/isic-activity-code-saudi/)) **[Lawyer]**.

### The VAT deemed-supplier rule turns pricing control into a tax decision

VAT is 15%. Registration is mandatory above **SAR 375,000** of taxable supplies in 12 months and voluntary from SAR 187,500 ([Wafeq](https://www.wafeq.com/en-sa/tax-and-reporting/vat-registration-in-saudi-arabia-zatca-step-by-step-guide-for-businesses)).

The amended VAT Implementing Regulations, Art. 47(3), apply from **1 Jan 2026**. A marketplace facilitating supplies from **VAT-unregistered resident vendors** is the deemed supplier: it charges, invoices and reports VAT on the full order. "Personal and on-demand services platforms" are named as electronic marketplaces. The exit is to not control pricing, terms, payment, complaints or discounts, and "the degree of control exercised by the platform is a decisive factor" ([Grant Thornton KSA](https://www.grantthornton.sa/insights/articles-and-publications/vat_and_electronic_marketplace_in_saudi_arabia/); [ZATCA guideline, Dec 2025](https://zatca.gov.sa/en/HelpCenter/guidelines/Documents/Guideline-for-Persons-Liable-to-Pay-Tax-in-Special-Cases-Deemed-Suppliers.pdf)).

Most Jubail laundries are small, so many will be unregistered. This makes the classic marketplace (platform sets prices, collects money, owns complaints) also a VAT-registration and e-invoicing project from day one. A listing model (vendor sets prices, customer pays vendor, platform bills vendors a fee) limits VAT exposure to the platform's own fee revenue. **[Accountant]** Model both before you set prices.

E-invoicing is also arriving for small taxpayers. **FATOORA Wave 25 covers VAT-registered taxpayers with revenue over SAR 187,500 in any year 2022–2025, with integration due 1 Feb 2027** ([EY, Aug 2026](https://taxnews.ey.com/news/2026-1705-saudi-arabia-announces-25th-wave-of-phase-2-e-invoicing-integration)). Choose Phase-2-ready invoicing software from the start. Zakat (commonly cited at 2.5%) and the 20% income tax on foreign-owned shares were not sourced in this research **[Accountant]**.

### Payments and delivery both push the launch toward the vendor doing the work

No Saudi equivalent of the EU/UK "commercial agent" exemption was found. A platform that receives customer funds and later pays vendors risks performing an unlicensed payment service. SAMA's carve-out for Payment Technical Service Providers explicitly excludes contracting with and onboarding merchants ([SAMA Rulebook](https://www.rulebook.sama.gov.sa/en/node/4793)) **[Lawyer, fintech]**.

The safe pattern later is a licensed PSP's split-payment product, where funds settle directly to vendors:

- **Tap Marketplace** gives each vendor a `destination_id`, sets the platform fee per transaction, and handles payouts ([Tap](https://developers.tap.company/docs/marketplace-overview)).
- **Moyasar** markets per-merchant settlement and a Payouts API ([Moyasar](https://moyasar.com/en/solutions/platforms-and-marketplaces/)).

At launch, have customers pay cash or card on delivery **directly to the vendor**.

Delivery is equally constrained. Since **April 2024**, TGA rules limit non-Saudi couriers to employees of licensed light-transport companies working through licensed apps, and freelance delivery is reserved for Saudis ([Gulf News](https://gulfnews.com/world/gulf/saudi/saudi-aabia-new-rules-for-delivery-services-sector-take-effect-1.101979587)). TGA has warned it may penalise apps that rely on manual dispatch or unlicensed carriers ([Zawya](https://www.zawya.com/en/world/middle-east/saudi-tga-warns-of-penalizing-delivery-apps-that-ship-their-products-through-unlicensed-carriers-i8eo2zsq)).

Your launch model, where each laundry's own sponsored employees pick up and deliver in vehicles registered to its CR, is the least exposed option. Whether TGA's delivery-app rules still apply when a laundry delivers its own work ordered through your platform is unconfirmed **[Lawyer]**. Put driver and vehicle compliance attestations into the vendor terms. Defer an own fleet until it can run through a TGA-licensed arrangement.

### PDPL localisation is the architecture risk; e-commerce and SMS rules are checklists

The PDPL has been enforceable since Sept 2024 ([Clyde & Co](https://www.clydeco.com/en/insights/2024/09/saudi-arabia-s-personal-data-protection-law-become)). Under the **current** rules, hosting in Frankfurt is allowed with transfer safeguards. In practice that means SDAIA standard contractual clauses (SCCs) plus a transfer risk assessment, because no adequacy list had been issued as of March 2025 ([Clyde & Co, Mar 2025](https://www.clydeco.com/en/insights/2025/03/update-on-saudi-arabia-risk-assessment-guidelines)).

SDAIA's **draft amendments, in consultation 6 Oct – 5 Nov 2026**, would add these requirements ([Clyde & Co, Oct 2026](https://www.clydeco.com/en/insights/2026/10/sdaia-publishes-draft-amendments-to-the-pdpl); [Al Tamimi](https://www.tamimi.com/news/sdaia-opens-public-consultation-on-proposed-amendments-to-the-pdpl-implementing-regulation/)):

- **controllers must store personal data inside the Kingdom**, while PDPL-compliant transfers abroad stay allowed;
- **registration with SDAIA's National Register becomes mandatory** for any controller transferring data abroad;
- breaches must be reported to SDAIA within 72 hours regardless of how likely harm is;
- privacy policies must use plain, customary language, which Clyde & Co reads as likely meaning Arabic.

The rules would take effect 60 days after publication in the official Gazette. **[Estimate]** That plausibly means early-to-mid 2027.

Supabase's official region list has **no Middle East region**; Frankfurt and Mumbai are nearest ([Supabase regions](https://supabase.com/docs/guides/platform/regions)). Saudi cloud capacity is growing: AWS targets a Saudi region for **Dec 2026** ([DatacenterDynamics](https://datacenterdynamics.com/en/news/aws-plans-to-launch-saudi-arabian-cloud-region-in-2026-promises-53bn-investment)), and Google Cloud runs a Dammam region. Whether Supabase will follow is unknown.

One more point matters for the repo. The studio's privacy design casts Al Ahillah as a **processor** under UAE law ([docs/plan/technical-plan.md §23](../../../docs/plan/technical-plan.md)). In a marketplace you collect consumer accounts, addresses and locations yourself, so you are the **controller**.

The remaining rules are checklists:

- **E-Commerce Law** ([MISA-hosted text](https://misa.gov.sa/app/uploads/2025/07/E-Commerce-Law.pdf)):
  - Disclose your name, contact details and CR (Art. 6).
  - Show total prices including VAT and delivery (Art. 7) and issue itemised invoices (Art. 8).
  - Display vendor licence details (Art. 9).
  - Honour **7-day rescission before the service is received** (Art. 13) and a refund right if delivery is **more than 15 days late** (Art. 14).
  - Penalties reach **SAR 1M** and blocking.
  - **[Estimate, Lawyer]** Rescission likely ends at pickup. Write a separate damaged/lost-garment policy with a liability cap and photo evidence.
- **Vendor KYC:** collect each laundry's CR, Balady or RCJY licence, and Civil Defense (Salama) certificate. Monshaat's laundry operating manual covers collection and delivery ([Monshaat](https://monshaat.gov.sa/en/guide/6520/7280/7289)).
- **SMS sender names:** register through a local aggregator under CST rules. This needs a CR and a NOC letter, and takes up to about a month ([Unifonic](https://docs.unifonic.com/articles/products-documentation/ksa-sender-id-registration-requirmnets); [Messente](https://support.messente.com/saudi-arabia-sms-regulation)).

## The studio donates its database discipline, not its publishing pipeline

### What exists today, and what maps onto a marketplace

The repo is a young, disciplined single-company-per-site studio. About **22 of 39 prompts are done**, and no paying customer is live yet, since P1-16 launch is still ⬜ ([docs/prompts/README.md](../../../docs/prompts/README.md)). It has 17 migrations and 29 database test files ([supabase/migrations/](../../../supabase/migrations), [supabase/tests/database/](../../../supabase/tests/database)). Nothing marketplace-shaped exists:

- **No consumer accounts.** `enable_signup = false` ([supabase/config.toml](../../../supabase/config.toml)).
- **No public data access.** The companies table policy says "anon reaches nothing" ([tenancy migration](../../../supabase/migrations/20260930192620_tenancy.sql)).
- **No geodata or PostGIS.**
- **No numeric prices.** `services.price_label` is localised free text ([catalog migration](../../../supabase/migrations/20261005073655_p1_04_catalog.sql)).
- **UAE hard-coded.** The formatter uses AED and `Asia/Dubai` ([packages/i18n/src/index.ts](../../../packages/i18n/src/index.ts)).

The mapping onto a marketplace is clean, though every row needs extension:

| Studio concept                                       | Marketplace role                                                    | Reuse                                                                                  | Must add                                                                                           |
| ---------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `companies` + `memberships(owner\|staff)`            | Vendors and vendor staff                                            | RLS helpers `private.member_company_ids()`, agency-staff aal2 pattern                  | Geo point, service radius/area, CR/licence/VAT fields, onboarding status, `driver`/`manager` roles |
| `services` / `service_categories`                    | Vendor price lists                                                  | Bilingual text checks, soft delete, shared catalog editor in `packages/ui/src/catalog` | Integer halala price, unit (item/kg/hour), turnaround, options/modifiers, category attributes      |
| `requests` + `request_events` + `set_request_status` | Order core and audit trail                                          | Append-only events, single status-change function, per-company counters, test mode     | Customer `user_id`, addresses, slots, totals, quantity reconciliation, a laundry state machine     |
| Module registry (`packages/modules`)                 | Category/fulfilment state machines                                  | `defineModule` transition validation, bilingual statuses                               | A `laundry` (pickup-delivery) module; orders module is planned only (P3-01)                        |
| `notification_outbox` + `packages/notifications`     | Customer/vendor notifications                                       | Leases, retries, dead-lettering, EN/AR templates                                       | WhatsApp, push, SMS channels; new templates                                                        |
| `apps/portal` PWA                                    | Vendor dashboard                                                    | Auth (OTP), requests list/detail, catalog tabs, `whatsapp-message.ts`, PWA shell       | Live order board, slot capacity, payouts statement                                                 |
| `apps/api` Hono Worker                               | Webhooks, notifications, Send SMS Hook, later PSP/dispatch adapters | Origin/Turnstile/Zod/rate-limit pattern, crons                                         | Public API surface beyond forms; new routes                                                        |
| Templates + static sites + router                    | Optional vendor SEO websites (upsell)                               | Entire pipeline as-is                                                                  | Nothing for the marketplace; it must read Supabase live, not via 20-builds/day static rebuilds     |

Sources for the table: [packages/modules/src/index.ts](../../../packages/modules/src/index.ts), [apps/portal/src/app/route.ts](../../../apps/portal/src/app/route.ts), [apps/api/src/app.ts](../../../apps/api/src/app.ts), [docs/plan/technical-plan.md §20](../../../docs/plan/technical-plan.md).

The least reusable part is exactly what makes the studio distinctive: Puck, static releases and the catalog-rebuild loop. They remain valuable as a paid upsell, a website for each laundry built from a template. The studio's business model (setup fee plus monthly fee per site, [plan §9](../../../docs/plan/technical-plan.md)) is in fact the same shape as the recommended SaaS-first marketplace model.

### Nine decisions collide with existing rules and ADRs

CLAUDE.md says to stop and ask when work conflicts with the plan, an ADR or the rules. The marketplace conflicts in at least nine places. Each one needs a new ADR (the next number is 0021), or a separate plan document.

**1. Product boundary.** Is the marketplace a second product in this monorepo, or a separate repo? Either way it shares `packages/*`.

**2. Consumer self-sign-up.** This reverses `enable_signup = false` and the "agency creates every account" stance. Use phone OTP through Supabase's **Send SMS Hook**, which can deliver over a local aggregator or WhatsApp ([Supabase Send SMS Hook](https://supabase.com/docs/guides/auth/auth-hooks/send-sms-hook)).

**3. Public read model.** This reverses "anon reaches nothing" and plan §20.1's "static sites never talk to Supabase". It means curated views and RPCs (database functions) for vendor discovery, each with RLS tests.

**4. Payments and commission.** Rule 8 ("No payments") must be scoped to the studio, or amended for the marketplace. A COD-only launch can defer this, but the ledger should exist from day one.

**5. Data residency and Saudi PDPL.** Al Ahillah becomes controller rather than processor, needs a Frankfurt-versus-KSA region decision, and needs a migration path. The repo's own research notes that a Supabase project's region is fixed at creation ([docs/research/2026-09-29-p0-00-supabase-resend-deepl.md](../../../docs/research/2026-09-29-p0-00-supabase-resend-deepl.md)).

**6. Multi-country locale.** Rule 4 hard-codes `ar-AE-u-nu-latn`, and the plan bans `ar-SA`. The marketplace needs SAR, `Asia/Riyadh` (UTC+3 against Dubai's UTC+4) and a per-tenant formatter. One candidate is `ar-SA-u-nu-latn-ca-gregory`, which pins Latin digits and the Gregorian calendar (the plan's reason for the ban); test it on devices first.

**7. Native mobile apps.** These reverse the plan §30 deferral.

**8. Live reads.** Marketplace screens read Supabase live and do not go through static catalog builds. This does not affect rule 9 for customer websites.

**9. A hosted admin console.** ADR-0005 keeps the studio on laptops, so vendor approval, disputes and payouts need a gated admin area in the portal or a separate admin app ([docs/adr/0005-local-studio-designs-in-git.md](../../../docs/adr/0005-local-studio-designs-in-git.md)).

Two rules carry over unchanged and help. Rule 1 ("copy data, not code") is the marketplace's natural shape: one codebase, many vendors. Rule 5 already supports apps that use only the publishable key and RLS.

Rule 3 ("missing Arabic hides the item") also carries over and is probably right for Saudi customers. Combined with ADR-0015 (no machine translation), though, it means a vendor must write Arabic names for every service. **[Estimate]** Most Jubail laundries already think in Arabic, so the friction falls on English, not Arabic.

## Build one category-agnostic core on Postgres and Workers

### Data model: core columns, JSONB attributes, snapshots

Use the pattern production marketplaces use: one generic listing entity with typed core columns plus per-category "extended data" ([Sharetribe](https://www.sharetribe.com/docs/how-to/listings/extend-listing-data-in-template/)). Only top-level, schema-declared attributes are filterable ([Sharetribe reference](https://sharetribe.com/docs/references/extended-data)).

**[Estimate]** Concretely, the design is:

- **`categories`** with `slug`, bilingual `name`, an `attribute_schema` JSON Schema and a `pricing_model` (`per_item | per_kg | per_hour | per_vehicle | fixed`).
- **`vendor_services`** carrying `base_price_halalas`, `unit`, `turnaround` and `attributes jsonb`. A laundry row looks like `{service: wash_iron, item_type: thobe}`; a car-wash row like `{vehicle_type: suv}`.
- **`service_options`** for express, starch or folding, which avoids an explosion of SKUs.
- **`orders`** with `fulfilment_type` (`pickup_delivery | drop_off | customer_collect`), address and slot references, and integer subtotal, fees, VAT and total.
- **`order_items`** snapshotting name, unit price, options and attributes, with **`qty_estimated` and `qty_confirmed`**. Laundry is the rare category where the vendor recounts at pickup and the customer must approve the change.
- **`vendor_hours`, `vendor_closures`** (Ramadan hours matter) and **`time_slots`** with capacity, booked atomically with `UPDATE … WHERE booked < capacity` inside the order RPC.
- **`deliveries`** with a `provider` column (`vendor_staff | platform_fleet | external:<name>`). This one table makes "vendor drivers now, partners or own fleet later" a configuration change rather than a rewrite.
- **`reviews`**, allowed only on completed orders owned by `auth.uid()`.
- **`ledger_entries`** (double-entry, append-only) and **`payouts`**.

Avoid EAV tables. Promote any attribute you filter on to a real or generated column. Store money as integer halalas.

### Geo, addresses and maps

Enable PostGIS in the `extensions` schema. Store vendor locations as `geography(POINT)` with a GIST index, and remember that `st_point` takes **longitude first**. Expose nearest-vendor search as an RPC using the `<->` operator ([Supabase PostGIS](https://supabase.com/docs/guides/database/extensions/postgis)). **[Estimate]** For Jubail, start with a radius per vendor and add drawn polygons later. Compute delivery fees from straight-line distance bands, not from paid routing APIs.

Saudi addresses work best as a pin-drop. Add an optional National Address **short code** (4 letters + 4 digits), resolvable through the official API or commercial geocoders such as HERE and Hudhud ([HERE](https://www.here.com/learn/blog/geocoding-short-address-sau); [Hudhud](https://docs.hudhud.sa/api-reference/geocoding/shortcode-lookup.md)). Since **1 March 2025**, Google Maps gives **10,000 free monthly events per Essentials SKU** ([Google](https://developers.google.com/maps/billing-and-pricing/march-2025)), which is likely enough for a Jubail launch. Driver navigation can use a free Google Maps deep link.

### Order lifecycle, auth and notifications

Change status only through one `security definer` `transition_order()` function. It validates the move against a transitions table and the caller's role, locks the row, and writes an append-only event plus an outbox message. That is exactly the studio's `set_request_status` pattern, generalised ([ADR-0014](../../../docs/adr/0014-request-statuses-from-module-registry.md)).

**[Estimate]** The laundry flow is `placed → accepted → pickup_scheduled → picked_up → counted (→ awaiting_customer_approval) → processing → ready → out_for_delivery → delivered`, or `ready → awaiting_collection → collected` for walk-in customers. Cancellation by the customer is allowed only before pickup. Disputes are a side state with photo evidence. Proof-of-pickup photos go to Storage under per-order RLS.

**Auth.** Inject vendor roles with the **Custom Access Token Hook** for cheap policy checks ([Supabase](https://supabase.com/docs/guides/auth/auth-hooks/custom-access-token-hook)), but use table lookups for authority-critical checks, because claims stay stale until the token refreshes. RLS then has two axes: the customer sees their own orders, and vendor members see their vendor's.

**Notifications.** WhatsApp has used per-message pricing since **1 July 2025**. From **1 October 2026**, utility templates inside the 24-hour window are charged, and only 1,000 service messages per number per month are free ([Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)). Third-party resellers put KSA utility messages at about **USD 0.0107** ([zernio](https://zernio.com/blog/whatsapp-business-api-pricing)). Compare Twilio's official **USD 0.1949 per SMS segment** to Saudi Arabia ([Twilio](https://www.twilio.com/en-us/sms/pricing/sa)). **[Estimate]** Five customer-facing WhatsApp messages per order costs about USD 0.05, so 3,000 orders a month is roughly USD 160. Use WhatsApp for OTP and status, push where installed, and SMS only as fallback.

### Infrastructure: stay on Supabase and Workers, but keep the exit door open

Keep business logic in Postgres functions plus the existing Hono Worker. Use pg_cron and pgmq for database jobs ([Supabase Queues](https://supabase.com/docs/guides/queues)) and Workers for third-party HTTP. Cloudflare runs in-country PoPs: Riyadh is confirmed by Cloudflare ([Cloudflare](https://blog.cloudflare.com/riyadh)), and third-party directories list Jeddah and Dammam.

**[Estimate]** Database round trips from the Eastern Province to Frankfurt are probably 80–120 ms. Measure with a test project before committing.

Given the localisation draft, treat portability as a requirement:

- use plain Postgres features (PostGIS, pg_trgm, plpgsql);
- keep auth hooks behind HTTPS endpoints you control;
- avoid Supabase-only features where a standard one exists.

If localisation becomes law, the fallback is self-hosted Supabase or Postgres on a Saudi region (AWS Saudi once live, Google Dammam or others) **[Estimate]**. Search at Jubail scale needs only category plus geo plus pg_trgm over normalised Arabic text (strip tashkeel, unify alef forms).

## Ship PWAs first, then separate Expo apps for customers and drivers

**Expo** is the strongest native path for a TypeScript/React team. **SDK 58 shipped 15 Oct 2026** on React Native 0.88 and React 19.2 ([Expo changelog](https://expo.dev/changelog); [SDK 58 reference](https://docs.expo.dev/versions/v58.0.0)). Expo configures Metro for pnpm monorepos automatically. Some libraries break under pnpm's isolated installs; the documented fix is `nodeLinker: hoisted`. **Duplicate React or React Native versions in one monorepo are not supported** ([Expo monorepos](https://docs.expo.dev/guides/monorepos/)).

That last point is a concrete repo issue. The pnpm catalog pins **`react: 19.3.0`** ([pnpm-workspace.yaml](../../../pnpm-workspace.yaml)), ahead of SDK 58's React 19.2. Plan a version-alignment spike before adding `apps/mobile`. **[Estimate]** Either wait for an SDK on React 19.3, or isolate the mobile app's React version, testing that path carefully.

Shared code is straightforward. `@alahillah/modules` (no dependencies), `@alahillah/i18n` (use-intl only) and `@alahillah/data` (supabase-js + zod) are platform-neutral. `ui`, `sections` and `engine` are DOM-, Radix- or Puck-bound and cannot run on native (see each package's `package.json`). The data client needs a storage adapter: Supabase's official Expo tutorial keeps an AES key in SecureStore and the encrypted session in AsyncStorage, because SecureStore caps values at 2048 bytes ([Supabase Expo tutorial](https://supabase.com/docs/guides/getting-started/tutorials/with-expo-react-native)).

**RTL.** RTL is on by default in SDK 58. An in-app language switch needs `I18nManager.forceRTL` plus a reload. `textAlign` has no `start`/`end`, so wrap `Text` in a shared component ([Expo localization](https://docs.expo.dev/guides/localization/)). Add a lint rule that bans `marginLeft`/`paddingRight` in native styles, mirroring Rule 4.

**Why drivers need native.** Background location works with `expo-location` and `TaskManager`, but only in a development build, not Expo Go. It stops if the user terminates the app ([expo-location](https://docs.expo.dev/versions/latest/sdk/location/)). Google Play requires a declaration, a ≤30-second video and a prominent disclosure, and it lists delivery tracking _for users_ as foreground-capable ([Google Play](https://support.google.com/googleplay/android-developer/answer/9799150)). Keeping that permission in a **separate driver app** keeps the customer app's review clean. HungerStation also publishes a separate rider app ([App Store SA](https://apps.apple.com/sa/app/id1417971080)).

**Why customers need native soon.** iOS Web Push works only after the user adds the PWA to the Home Screen ([MagicBell](https://www.magicbell.com/blog/pwa-ios-limitations-safari-support-complete-guide)). **[Estimate]** That is too much friction for retention-driven Saudi consumers.

**Why not wrap the portal.** Apple's Guideline 4.2 rejects apps that are not "beyond a repackaged website" ([App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)). Capacitor is therefore only a stop-gap for the vendor app.

**Store rules that matter:**

- Phone-OTP-only login avoids the Sign in with Apple requirement (4.8).
- Laundry is a physical service, so Apple _requires_ a non-IAP payment such as Apple Pay or cards (3.1.3(e)).
- Both stores require in-app account deletion, and Google also requires a web deletion link ([Google](https://support.google.com/googleplay/android-developer/answer/13327111)).
- **Do not ship one app per laundry.** Apple rejects template apps not submitted by the content provider (4.2.6) and multiple Bundle IDs of the same app (4.3(a)).
- Apple organisation enrolment needs a **D-U-N-S number** for the legal entity (about 7 business days) ([Apple](https://developer.apple.com/support/D-U-N-S/)).
- New _personal_ Google accounts face a 12-tester, 14-day closed-test gate, which an organisation account avoids ([Google](https://support.google.com/googleplay/android-developer/answer/14151465)).

**Cost.** EAS Free covers 15 iOS + 15 Android builds a month and 1,000 update MAUs. Starter is $19/month ([Expo pricing](https://expo.dev/pricing)).

## Supply first: import every laundry, let owners claim, use QR codes in the shops

_Added 2026-10-31 after the founder's decision to pre-load Jubail laundries and let owners claim them. Everything in this section is **[Estimate]** (design proposal), except where linked._

### The model

Load every Jubail laundry into the platform as an **unclaimed listing**. Owners then **claim** an existing listing, or **add** their shop if it is missing, and finish setup themselves. Field visits put **QR codes** in the shops. This is the "claim your business" pattern used by Google Business Profile, Yelp and Justclean's vendor pages. It solves the small-city chicken-and-egg problem: customers see a complete directory from day one, and every unclaimed listing collects demand that becomes a sales argument.

### Listing lifecycle

```
imported ──► claim_pending ──► verified ──► live
                                  ▲           (price list + slots set; takes orders)
owner adds a new shop ──► pending_review ──┘
any state ──► removed (owner asked) | suspended (admin)
```

Each vendor row stores `status`, `source` (`import | owner | admin`) and `source_ref`, so unverified data is always identifiable.

### What an unclaimed listing shows

| Shown                                                                                           | Not shown                                                              |
| ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Name, district, map pin, category                                                               | Prices, slots or an order button (nothing the owner has not confirmed) |
| "Not on the platform yet" badge                                                                 | Google reviews, ratings or photos (third-party content)                |
| **"Ask this laundry to join"**: the customer leaves a phone number to be told when it goes live | The owner's personal mobile number                                     |
| "Is this your shop? Claim it"                                                                   |                                                                        |

The "ask to join" count per shop ("43 people in Al Fanateer asked for you") is the strongest line in a sales visit. It also builds a customer waitlist before launch.

### Claim verification: hard to fake

The main risk is a competitor or stranger claiming someone else's shop. Offer three routes, strongest first:

1. **In person**: a one-time claim code or QR on the flyer handed to the owner during a visit.
2. **Shop phone**: a code sent by SMS or voice call to the listing's business number.
3. **Documents**: upload the Commercial Registration and municipal licence (Balady or RCJY); an admin approves.

Whatever the route, **a listing goes live only after an admin has checked the CR and licence.** That check doubles as the e-commerce law's know-your-merchant duty. Add an ownership-dispute path and an honoured "remove my listing" link.

**Duplicate check when an owner adds a shop:** a listing within about 100 m with a similar name (PostGIS distance plus `pg_trgm` similarity) triggers "Is this your shop?" before a new row is created.

### Two QR codes with different jobs

| QR           | Placed on                                          | Opens                                       | Job                                                                           |
| ------------ | -------------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------- |
| **Claim**    | The flyer handed to the owner                      | `partners.<brand>.sa/claim/<one-time code>` | Owner claims and sets up in about 10 minutes                                  |
| **Customer** | Counter standee, window sticker, card in every bag | `<brand>.sa/l/<shop>?src=qr-<id>`           | The shop's own walk-in customers order pickup and delivery **from that shop** |

The customer QR is pitched as the shop's own online ordering, not a competitor taking its customers, which addresses the WhatsApp-bypass risk. Log every scan and the orders it leads to, and show them on the shop dashboard ("this month: 120 scans, 31 orders"). Before a shop is live, its QR opens a "coming soon, leave your number" page.

**Field kit:** an Arabic and English flyer (consider Urdu or Malayalam for counter staff), a counter standee, window and bag stickers, and a one-page "accept your first order" guide.

### Building the list

Collect only business facts: name, location, category and business phone. Scraping Google Maps with a third-party tool is, as far as I know, against Google's Maps Platform terms, which also restrict storing Places API data beyond place IDs. **Confirm the current terms before relying on either.** OpenStreetMap (ODbL, attribution required) and manual compilation are clean alternatives at Jubail's scale (about 100–200 shops).

- Do not import reviews or photos.
- Do not bulk-message the imported numbers: under PDPL and the CST anti-spam rules, call or visit instead. **[Lawyer]**

### Additions to the data model

- **Vendors:** `vendors.status`, `source`, `source_ref`, `claimed_by`, `claimed_at`.
- **Claiming:** `vendor_claims` (route, evidence, decision), plus single-use, expiring `claim_codes`.
- **Demand:** `join_requests` ("ask to join", rate-limited, one per phone per vendor).
- **QR codes:** `qr_codes` (vendor, placement, label) and `qr_scans` (code, time, then the resulting order id).
- **RPCs:** `find_duplicate_vendors(point, name)` and an admin-only `import_vendors(jsonb)`.

## Phased roadmap with milestones

All durations below are **[Estimate]**, assuming two developers part-time alongside the UAE studio's Phase 1. Halve the calendar time if one developer works full-time on the marketplace. Legal and setup tasks run in parallel with engineering.

| Phase                                    | Calendar    | Engineering                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Business / legal                                                                                                                                                                                                                                                                     | Exit milestone                                                                                                        |
| ---------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| **0. Decide and validate**               | Weeks 0–4   | Write the marketplace ADRs. Spike a Frankfurt test project and measure latency from Jubail. Prototype the `vendors_near()` PostGIS RPC and the duplicate check                                                                                                                                                                                                                                                                                                                         | Lawyer consult on founder structure and CR. Accountant consult on deemed-supplier and pricing. Check Justclean's Jubail vendors. Build the Jubail laundry list (about 100–200 shops). Walk 20–30 laundries and record price lists, WhatsApp usage and willingness to pay SAR 199–399 | **Founder structure chosen; VAT model chosen; laundry list ready; ≥8 laundries signed letters of intent**             |
| **1. Laundries onboard and take orders** | Weeks 4–14  | Marketplace schema with RLS tests. Saudi locale (SAR, `Asia/Riyadh`). Phone OTP via the Send SMS Hook. Import unclaimed listings; claim and add-shop flows with duplicate check; admin verification queue. Partner app: price list, hours, slots, staff, order board, recount approval, pickup photos. Public directory and shop pages with "ask to join". Customer ordering on a shop page (COD). Customer and claim QR codes with scan attribution. WhatsApp/SMS order notifications | CR issued; e-commerce activity. Arabic privacy policy, terms and garment-damage policy. Data-residency decision after the SDAIA consultation. Sender-ID application. Print the field kit; visit shops and place QR codes                                                             | **≥10 laundries live and taking real orders; ≥300 orders/month; ask-to-join demand tracked for every unclaimed shop** |
| **2. Consumer marketplace (web/PWA)**    | Months 3–6  | Customer PWA: phone OTP sign-up, pin-drop address, geo search, cart with modifiers, slot booking, quantity re-count approval, order tracking via Realtime, reviews. WhatsApp utility notifications; Web Push. Admin area (vendor KYC approval, disputes, statements) gated by `platform_admins` + aal2. COD only; commission ledger and weekly vendor statements                                                                                                                       | Commission/subscription billing to vendors (platform's own invoice). VAT registration when approaching SAR 375k. Snapchat/TikTok city campaigns; B2B pilots with 1–2 camps or hotels                                                                                                 | **1,500–3,000 orders/month; repeat rate measured; vendor churn < 20%**                                                |
| **3. Native apps**                       | Months 6–9  | `apps/customer` and `apps/driver` in Expo sharing `data`/`i18n`/`modules` + new `packages/domain`. Driver app: shift-scoped foreground-service location, proof photos, QR garment tags, offline queue. Push via `expo-notifications` from the Worker                                                                                                                                                                                                                                   | Store reviews incl. Google background-location declaration. Data-residency migration executed if localisation was adopted                                                                                                                                                            | **Both apps live in SA stores; ≥40% of orders in-app**                                                                |
| **4. Payments and logistics**            | Months 9–12 | PSP marketplace split (Tap or Moyasar, chosen on quotes) with vendors as sub-merchants; FATOORA Phase-2 e-invoicing if VAT-registered. `DispatchProvider` adapter for a TGA-licensed delivery partner                                                                                                                                                                                                                                                                                  | Fintech lawyer sign-off on fund flows. TGA-compliant partner contract                                                                                                                                                                                                                | **≥30% of orders paid online without the platform holding funds**                                                     |
| **5. Expand**                            | Year 2      | Second category via a new `categories` row + attribute schema + module (carpet/sofa first). Multi-city `cities`/service areas. Optional template websites for vendors as an upsell from the studio                                                                                                                                                                                                                                                                                     | Dammam/Khobar entry decision; own fleet only via licensed light-transport company                                                                                                                                                                                                    | **Second category or city live with no forked code**                                                                  |

## The risks that matter, ranked

| Risk                                                                | Likelihood / impact **[Estimate]**               | Mitigation                                                                                     |
| ------------------------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| Tasattur exposure from the founder structure                        | Low if structured correctly; catastrophic if not | Resolve before CR; no "front" arrangements; lawyer sign-off                                    |
| Deemed-supplier VAT on unregistered vendors' full orders            | High if the platform controls price/payment      | Listing model at launch, or register and price VAT in; accountant model                        |
| PDPL localisation adopted in 2027                                   | Medium-high; forces a migration                  | Portable Postgres; decide region after the 5 Nov consultation closes; budget a migration spike |
| Disintermediation via WhatsApp                                      | High in a small city                             | SaaS pricing, low commission, customer-facing value (tracking, history, loyalty)               |
| Low AOV vs vendor pickup effort                                     | High                                             | Minimum order, bag pricing, delivery fee bands, B2B volume                                     |
| Garment loss/damage disputes                                        | Medium                                           | Pickup photos, re-count approval, liability cap, claim window                                  |
| Justclean or a super-app activates Jubail                           | Medium                                           | Lock in vendors early with tooling they use daily; local B2B relationships                     |
| TGA enforcement against vendor-staff delivery via a third-party app | Unknown                                          | Vendor attestations; lawyer opinion; licensed partner path in Phase 4                          |
| Diverting focus from the UAE studio before it has paying customers  | High                                             | Explicit capacity split; reuse packages rather than fork; separate prompt track                |
| Expo/React version drift in a shared monorepo                       | Medium                                           | Phase 0 spike; pin per catalog; one SDK upgrade every 4–6 months                               |

## Decisions only you can make

| #   | Decision                                                            | Options                                                                                                                                      | Recommendation **[Estimate]**                                                                                                               | Needs                                   |
| --- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| 1   | **Who holds the CR and owns the company**                           | Saudi co-founder with real control; Premium Residency; MISA-registered foreign company; partner with existing Saudi entity                   | Settle before any public launch; no informal arrangement                                                                                    | **[Lawyer]**                            |
| 2   | **Payment collection model vs VAT deemed-supplier rule**            | (a) Vendor sets price, customer pays vendor, platform bills fees; (b) platform sets price and collects, registers for VAT, issues e-invoices | (a) at launch; move to PSP split payments only after accountant modelling                                                                   | **[Accountant]**, **[Lawyer, fintech]** |
| 3   | **Data residency / Supabase region**                                | Stay Frankfurt with SCCs + risk assessment; Mumbai; self-host in KSA now; wait for Supabase/AWS Saudi                                        | Build portable; keep Frankfurt for development; decide production host after the SDAIA consultation outcome (closes 5 Nov 2026)             | **[Lawyer]**                            |
| 4   | **Same monorepo / Supabase project as the UAE studio, or separate** | Same repo + same project; same repo + separate Saudi project; separate repo                                                                  | Same monorepo (share packages, rules, CI), **separate Supabase project** (different controller role, jurisdiction, region and blast radius) | Your call; ADR                          |
| 5   | **Pricing: commission vs subscription**                             | Pure commission (10–15%); subscription SAR 199–399 + 0–5%; free tier + paid features                                                         | Subscription-led hybrid with 60–90 days free                                                                                                | Field validation in Phase 0             |
| 6   | **Brand and domain**                                                | Al Ahillah sub-brand vs new Saudi brand (`.sa`)                                                                                              | New Arabic-first brand; Al Ahillah as the technology company                                                                                | Your call; trademark check **[Lawyer]** |
| 7   | **Customer fees**                                                   | Free delivery (vendor-priced); flat service fee; distance bands                                                                              | Vendor sets delivery fee; platform service fee only once value is proven                                                                    | Your call                               |
| 8   | **Whether the UAE studio's Phase 1 launch finishes first**          | Finish P1-16 first; run in parallel; pause UAE                                                                                               | Finish P1-16; the studio's paying customers de-risk shared packages                                                                         | Your call with your co-developer        |
| 9   | **Rule 8 and Rule 4 scope**                                         | Amend CLAUDE.md globally; scope rules per product                                                                                            | Scope per product via ADRs; keep studio rules untouched                                                                                     | ADR                                     |
| 10  | **Own fleet ever?**                                                 | Vendor staff only; licensed partner; own licensed light-transport company                                                                    | Partner first; own fleet only with volume and TGA licensing                                                                                 | **[Lawyer]**                            |

## Conclusion

Today's legal climate rewards the marketplace that controls less. Saudi VAT, SAMA and TGA rules all treat a platform that sets prices, holds money and dispatches drivers as the regulated party. In a small city, the same posture also earns vendor trust and blunts WhatsApp bypass. The winning Jubail product is therefore less "Uber for laundry" and more "Shopify plus a shared storefront for laundries", which happens to match the studio's own subscription DNA and its most mature code: RLS-guarded multi-tenancy, an event-sourced request core, a notification outbox and a bilingual portal. Control, online payments and fleets become features you unlock with licences and volume, not launch requirements.

The second insight is about timing. Two external clocks bracket the build: SDAIA's localisation consultation closes on 5 Nov 2026, and FATOORA Wave 25 integration falls due on 1 Feb 2027. Engineering decisions made in the next four weeks (region, project separation, data-model portability, invoicing readiness) are cheap now and expensive after the first thousand customers. Spend Phase 0 on the lawyer, the accountant and twenty laundry visits before writing the first migration. The category-agnostic schema then lets the second category arrive as a new database row rather than a new codebase.
