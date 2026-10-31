# Website Studio — Technical Project Plan (v2.1)

**Date:** 29 September 2026
**Replaces:** _Custom Website Platform — Technical Project Plan_ (v1) and earlier v2 drafts
**Based on:** research report _Template website studio options_ (29 September 2026) and the decisions recorded in §5

---

## 1. Project Vision

Build an internal **website studio** that works like Canva for business websites, and a simple **"My Business" portal** for the businesses we serve.

**For our team.** We keep a **Template Library**: one Base template plus templates made from past customer projects, such as Clinic, Restaurant and Cleaning Services.

- For a new customer, a developer picks the closest template and clicks **Use template**. That creates an independent copy of the design, content and enabled features.
- The developer changes the branding, adds or removes sections, turns feature modules on or off, and delivers the site.
- Any finished site can be **saved as a new template**, so the library grows with every project.

**For business owners.** Each business gets a portal where it can:

- manage the **requests** its website receives (enquiries, bookings, orders);
- **add, update or remove its own services and products** without calling us.

Owners manage their **data**; our team manages the **design**.

**How it runs.**

- The studio runs on each developer's laptop.
- Designs and templates live in **GitHub**.
- All business data lives in **Supabase**.
- Websites are served by **Cloudflare**.
- Customers receive a temporary demo before committing. After approval and payment, the site is connected to their domain and published.

## 2. What Changed from v1

| Topic                     | v1 (multi-tenant SaaS portal)              | v2.1 (website studio)                                              |
| ------------------------- | ------------------------------------------ | ------------------------------------------------------------------ |
| Unit of reuse             | Fixed themes shared live by every customer | **Templates**: whole sites saved as copyable designs               |
| Starting a customer       | Choose type, theme and variants            | **Use template** copies a template into a new site                 |
| Growth of the library     | Developers build new themes                | Any finished site can be **saved as template**                     |
| Template changes          | A theme change affects every site          | **Frozen**: template edits never touch existing sites              |
| Design editing            | Hosted form-based portal                   | **Local section-based visual editor**, used by our developers      |
| Where designs live        | PostgreSQL database                        | **Git repository**, versioned by commits                           |
| Where business data lives | PostgreSQL database                        | **Supabase** (managed PostgreSQL)                                  |
| Customer sites            | Rendered live by one shared app            | **Static builds per published version**, served from Cloudflare    |
| Business owner access     | Portal login                               | **My Business portal**: requests + their own services and products |
| Rollback                  | Planned                                    | Built in: switch back to any earlier build in seconds              |

Principles carried over from v1: English and Arabic from day one, structured content instead of raw HTML, controlled components instead of free-form layout, modules independent from pricing, one codebase, and no online payments.

**We copy data, not code.** Every customer site is a design file set rendered by one shared set of section components. We never fork the codebase per customer. With two developers and frequent framework security releases, patching dozens of code copies is not possible.

## 3. Primary Objectives

- Win the first paying customers quickly, then grow the platform from real projects.
- Create a customer demo in hours by cloning the closest template.
- Grow a library of reusable templates from real customer projects.
- Let business owners manage their own services, products and requests.
- Support English, Arabic and right-to-left layouts everywhere, and make Arabic quality a selling point.
- Publish approved sites to customer domains with automatic SSL.
- Guarantee that a delivered site's design never changes unless we republish it.
- Keep every published version and allow rollback in seconds.
- Keep sites fast, secure and SEO-friendly, with no servers to manage and low running cost.

## 4. Website Types as Module Bundles

A website type is a preset list of modules. Developers can still add or remove individual modules per site.

| Website type     | Modules                                                | Available from |
| ---------------- | ------------------------------------------------------ | -------------- |
| Business Display | Business Display                                       | Phase 1        |
| Services         | Business Display + Services + Quote Requests           | Phase 1        |
| Booking Request  | Business Display + Services + Booking Requests         | Phase 2        |
| Product Catalog  | Business Display + Product Catalog + Product Enquiries | Phase 2        |
| Order Request    | Business Display + Product Catalog + Order Requests    | Phase 3        |

What each module contains:

| Module                           | Contents                                                                                                                                       |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Business Display** (always on) | Business profile, contact details, hours, WhatsApp and call buttons, map and location, social links, contact form, gallery, testimonials, FAQs |
| **Services**                     | Service categories, service pages, images, price labels                                                                                        |
| **Quote Requests**               | Quote form linked to services                                                                                                                  |
| **Booking Requests**             | Service selection, preferred date and time, contact details, notes. Manual confirmation; no real-time availability                             |
| **Product Catalog**              | Categories, listings, product pages, displayed prices, search and filters                                                                      |
| **Product Enquiries**            | Enquiry form linked to products                                                                                                                |
| **Order Requests**               | Cart, quantities, delivery or collection, address, order submission. Manual confirmation; **no online payment**                                |

## 5. Decision Log

| Area                  | Decision                                                                                                                                                                            |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Architecture          | Own studio built on an embeddable editor; site designs are JSON documents                                                                                                           |
| Where the studio runs | **Locally on each developer's laptop**; not hosted                                                                                                                                  |
| Designs and templates | **GitHub repository**, together with the code                                                                                                                                       |
| Business data         | **Supabase Pro, Frankfurt (eu-central-1)**: companies, services, products, categories, requests, logins, photos                                                                     |
| Websites and domains  | **Cloudflare**: Workers, KV, R2, Cloudflare for SaaS, Turnstile                                                                                                                     |
| Build and publish     | **GitHub Actions**: validate, demo, publish, rollback, catalog update, rebuild                                                                                                      |
| Visual editor         | Puck (`@puckeditor/core`, MIT), exact version pinned (0.23.x)                                                                                                                       |
| Publishing            | Static build for every demo or production version; rollback by switching pointers                                                                                                   |
| Login                 | **Supabase Auth**: owners use email one-time codes; staff use password + authenticator-app 2FA                                                                                      |
| Owner access          | **My Business portal**: requests inbox + services, products and categories editing (data only, not design)                                                                          |
| Owner changes         | Saved to Supabase, then the site **rebuilds automatically** with the same design version (live in minutes)                                                                          |
| Forms                 | Cloudflare Worker (spam checks) → one Supabase database function (single transaction)                                                                                               |
| Template model        | Folder copy in git + catalog seed copied into Supabase; template history = git history                                                                                              |
| Component versioning  | Version number per section, upgrade functions, side-by-side redesigns, explicit per-site upgrade                                                                                    |
| Regression gate       | Playwright screenshots of live sites × EN/AR × mobile/desktop                                                                                                                       |
| Modules               | Code registry + per-site module list (no feature-flag service)                                                                                                                      |
| Notifications         | Email first; Web Push in Phase 2; WhatsApp click-to-chat (`wa.me`) buttons throughout                                                                                               |
| Arabic                | Logical Tailwind classes, next-intl, shared layout with `{en, ar}` text, missing Arabic hides the item or page; Arabic written by people in Phase 1 (ADR-0015)                      |
| Marketplace           | The Jubail service marketplace is a **separate product** with its own plan, `docs/plan/marketplace-plan.md` (ADR-0021 to ADR-0027); this plan and its rules still govern the studio |
| Roadmap               | **Sell first**: Phase 1 targets the first 3–5 paying customers; later modules are built when customers pay for them                                                                 |

## 6. System Architecture

```mermaid
flowchart LR
    Dev(["Developer laptop<br/>local studio"]) -->|git push| Repo
    Dev -->|staff login| DB

    subgraph GitHub["GitHub"]
        Repo[("Repository<br/>code + templates + site designs")]
        Actions["Actions<br/>demo · publish · rollback · catalog update"]
    end

    subgraph Supabase["Supabase · Frankfurt"]
        DB[("PostgreSQL<br/>companies, services, products, requests")]
        Store[("Storage<br/>photos")]
    end

    subgraph Cloudflare["Cloudflare"]
        Router["Site router Worker"]
        KV[("KV<br/>hostname to live build")]
        Sites[("R2<br/>site builds")]
        Api["API Worker<br/>forms · cron jobs · rebuild trigger"]
        Portal["My Business portal"]
    end

    Repo --> Actions
    DB -->|catalog data| Actions
    Store -->|photos| Actions
    Actions -->|upload build| Sites
    Actions -->|switch live version| KV

    Visitor(["Website visitor"]) --> Router
    Router --> KV
    Router --> Sites
    Visitor -->|form submit| Api
    Api --> DB
    Api -->|owner changed data| Actions
    Api -->|email| Email["Resend"]

    Owner(["Business owner"]) --> Portal
    Portal --> DB
    Portal --> Store
```

The system has six parts:

1. **Local studio** (each developer's laptop): templates, site designs in the visual editor, catalog data, photos. Designs are saved as files in the repository; catalog data and photos go to Supabase.
2. **GitHub repository and Actions**: code, templates and designs. Branches get demo builds, and publishing, rollback and catalog updates are automated workflows.
3. **Supabase**: all business data, logins and photos.
4. **Site router** (Cloudflare Worker): maps each hostname to that site's live build in R2 and serves the files.
5. **API Worker** (Cloudflare): receives form submissions, runs scheduled jobs, and triggers site rebuilds after owner changes. Machine translation is deferred (ADR-0015).
6. **My Business portal** (Cloudflare static app): owners manage requests, services and products. It talks to Supabase directly, protected by row-level security.

**There is no application server for us to maintain.** Customer sites are static files. The only public code is two small Workers and a static portal app. The studio never runs on the internet.

## 7. Technology Stack

Versions are as of 29 September 2026.

| Area                 | Technology                                                                         | Notes                                                                      |
| -------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Language             | TypeScript                                                                         | Whole codebase                                                             |
| Monorepo             | pnpm + Turborepo                                                                   | Apps and shared packages                                                   |
| Local studio         | Next.js 16.3.x, React 19.2, Node 24 LTS                                            | Runs only on `localhost`; never deployed                                   |
| Visual editor        | Puck 0.23.x                                                                        | Pin exact version; upgrade quarterly behind the regression gate            |
| Site renderer        | Next.js 16.3.x static export (`output: 'export'`)                                  | Built in GitHub Actions; produces plain HTML/CSS/JS                        |
| Styling              | Tailwind CSS 4.3                                                                   | Logical utilities (`ms-`, `pe-`, `text-start`, `inset-s-`)                 |
| Portal and studio UI | shadcn/ui with `rtl: true`                                                         | Radix wrapped in `DirectionProvider`                                       |
| My Business portal   | React + Vite single-page app (installable PWA)                                     | Hosted on Cloudflare; talks to Supabase with `supabase-js`                 |
| Database             | **Supabase Pro** (PostgreSQL), Frankfurt                                           | Row-level security on every exposed table                                  |
| Migrations and types | Supabase CLI (SQL migrations, including RLS policies) + generated TypeScript types | Migrations live in the repo and run from CI                                |
| Login                | **Supabase Auth**                                                                  | Owners: email one-time code. Staff: password + TOTP 2FA, enforced in RLS   |
| Photos               | **Supabase Storage**                                                               | Per-company folders with storage policies                                  |
| Validation           | Zod 4                                                                              | Shared by studio, CI, renderer, API Worker and portal                      |
| i18n                 | next-intl 4 (studio, renderer); `use-intl` (portal)                                | `/en` and `/ar` routes                                                     |
| API Worker           | Hono on Cloudflare Workers                                                         | Forms, cron jobs, rebuild trigger                                          |
| Edge                 | Cloudflare Workers + KV + R2 + Cloudflare for SaaS                                 | Hostname routing, SSL, headers, demo protection                            |
| CI/CD                | GitHub Actions + Wrangler + Supabase CLI                                           | Validation, builds, publishing, migrations, backups                        |
| Email                | Resend + React Email                                                               | EN/AR templates                                                            |
| Machine translation  | None in Phase 1 (ADR-0015): people write the Arabic                                | A translate helper later, provider chosen then (DeepL, Workers AI, Claude) |
| Spam protection      | Cloudflare Turnstile + honeypot + rate limiting                                    | Server-side verification always                                            |
| Testing              | Vitest + Playwright + RLS policy tests                                             | Unit, integration, E2E, screenshot comparison                              |
| Git hooks            | lefthook                                                                           | Format JSON, validate files, block secrets before commit                   |
| Monitoring           | Sentry + an uptime checker + Cloudflare analytics + Supabase logs                  | Errors, uptime per live hostname                                           |

Keep it a modular monolith inside one monorepo. Do not introduce microservices.

## 8. Hosting and Monthly Cost

| Service                 | Used for                                                | Approx. cost                                                                              |
| ----------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Supabase Pro            | Database, logins, photo storage, daily backups (7 days) | **$25**                                                                                   |
| Cloudflare Workers Paid | Site router, API Worker, portal hosting, KV             | **$5**                                                                                    |
| Cloudflare R2           | Site builds, backups                                    | ~$0–2 (10 GB free each month)                                                             |
| Cloudflare for SaaS     | Custom hostnames + SSL                                  | $0 for the first 100 hostnames, then $0.10 each                                           |
| Cloudflare Turnstile    | Spam protection                                         | $0                                                                                        |
| Resend                  | Transactional email                                     | $0 up to 100 emails/day; $20 Pro when needed                                              |
| GitHub                  | Repository + Actions                                    | $0 on Free until launch (ADR-0011); then Team ($4/user), or extra Actions minutes         |
| Domains                 | Agency domain + separate preview domain                 | ~$15–40 per year each                                                                     |
| **Total**               |                                                         | **About $38/month at launch; about $58–68/month** with Resend Pro and extra build minutes |

**During development** use the free plans:

- **Supabase Free:** pauses after a week of inactivity and has no daily backups, so never use it for live customers.
- **Cloudflare's free Workers plan:** enough for building and testing.

Switch both to paid plans before the first site goes live.

**Machine translation (ADR-0015).** None in Phase 1: people write the Arabic. If a translate helper comes later: DeepL's "API Free" can no longer be purchased; "API Developer" has 1,000,000 characters **in total** (never reset), no personal data allowed, and DeepL may store the text; "API Growth" is about €29.75/month (€285.60/year, EUR list price) and deletes texts immediately (P1-05 research note section 5). Never send form submissions or personal data to a translation service.

**GitHub.** Branch protection on a private repository needs GitHub Team, and required reviewers on environments need Enterprise Cloud (for a private repository). We stay on Free until launch and apply the ruleset at the launch gate (ADR-0011). Team adds about $8/month from the gate.

**Launch total.** With GitHub Team the launch total is about $38/month. The second Cloudflare account (ADR-0012) is free.

**Region and data.** Supabase has no Middle East region, so business data is stored in Frankfurt (see §20). Visitors are not affected: sites are served from Cloudflare's Dubai and Fujairah locations.

**Portability.** Designs are plain JSON in git, builds are static files, and Supabase is standard PostgreSQL. Moving hosts later is a migration, not a rewrite.

## 9. Business Model (recommended)

- **Setup fee** per website, for design, content, Arabic and launch.
- **Monthly fee** per website for hosting, the My Business portal, security, backups and small updates. It covers the platform costs many times over and builds recurring revenue.
- **Add-ons** priced separately: extra modules (booking, catalog, orders), large catalog imports, WhatsApp notifications (Phase 3), extra languages or pages.
- **Arabic quality is the selling point.** Proper right-to-left design and reviewed Arabic text set us apart from cheap builders.

Exact prices are a business decision and were not researched.

## 10. Where Data Lives

| Data                                             | Where                        | Who edits it                                      |
| ------------------------------------------------ | ---------------------------- | ------------------------------------------------- |
| Code, section components, templates              | GitHub                       | Developers                                        |
| Site designs: pages, sections, theme, texts, SEO | GitHub (JSON files per site) | Developers                                        |
| Services, products, categories, prices           | Supabase                     | Developers **and** the business owner             |
| Photos                                           | Supabase Storage             | Developers **and** the business owner             |
| Enquiries, quotes, bookings, orders              | Supabase                     | Created by website visitors; managed by the owner |
| Logins and roles                                 | Supabase Auth                | Developers invite owners                          |
| Built websites (every release)                   | Cloudflare R2                | Written by GitHub Actions only                    |
| Which release is live per domain                 | Cloudflare KV                | Written by GitHub Actions only                    |

**Rule of thumb:** GitHub holds what the site **looks like**; Supabase holds what the business **owns**.

## 11. Repository Structure

```text
apps/
  studio/          Local-only studio: library, Puck editor, site settings,
                   catalog editors, photo upload                      (localhost)
  site-renderer/   Next.js static-export app that renders ONE site from a
                   frozen snapshot                                     (GitHub Actions)
  router/          Cloudflare Worker: hostname routing, headers, redirects,
                   demo protection                                     (Cloudflare)
  api/             Cloudflare Worker: forms, cron jobs,
                   rebuild trigger                                     (Cloudflare)
  portal/          React + Vite PWA: My Business portal for owners
                   and staff                                           (Cloudflare)

packages/
  sections/        Section components (React + Tailwind), Puck field configs,
                   version numbers, upgrade functions
  engine/          Design file formats (Zod), loader and upgrade pipeline,
                   snapshot builder, theme tokens
  modules/         Module registry: display, services, quotes, booking,
                   catalog, enquiries, orders
  data/            Supabase client, generated types, data-access helpers
  i18n/            Messages, locale utilities, number/date formatters
  ui/              shadcn/ui components (RTL-ready)
  notifications/   Email templates (React Email), push, outbox dispatcher
  config/          tsconfig, ESLint (incl. physical-class lint), Tailwind preset

supabase/
  migrations/      SQL migrations: tables, RLS policies, database functions
  tests/           RLS policy tests

templates/         Template library (one folder per template)
sites/             Customer site designs (one folder per site)
.github/workflows/ validate, demo, publish, rollback, catalog-update, rebuild,
                   regression, migrate, backup
```

### Site and template folder layout

```text
sites/bright-clean/
  site.json              company id, profile, theme, modules, locales, domains, status, provenance
  pages/
    home.json            one file per page: Puck section tree + SEO per language
    services.json
    contact.json

templates/cleaning/
  site.json              with placeholder business details
  pages/…
  catalog-seed.json      sample services/products copied into Supabase on "Use template"
```

Catalog data for live sites is **not** in git. It lives in Supabase so owners can edit it.

## 12. Team Workflow

**Day to day**

1. Pull `main` and create a branch: `site/<slug>` for customer work, `template/<name>` for templates, `engine/<change>` for code.
2. Run the studio locally with `pnpm studio`, sign in with your staff account, and edit.
3. Commit and push. Every push that changes `sites/<slug>/` builds a **demo** automatically, and the link is posted on the pull request.
4. Open a pull request. The other developer reviews it; this is the internal quality check.
5. Send the demo link to the customer. Apply changes on the same branch; each push refreshes the demo.
6. When the customer approves and pays, merge to `main` and run **Publish**. Invite the owner to the portal.

**Rules**

- `main` is protected. Merges go through pull requests, and CI must pass. GitHub enforces this from launch; until then it is a convention, and the Claude Code hooks only catch accidental pushes (ADR-0011).
- **One developer works on a given customer site at a time.** Assign the pull request to show who owns it.
- **Engine changes** (`packages/*`) and **database migrations** (`supabase/*`) always need the other developer's review.
- A pre-commit hook formats JSON with stable key order and validates changed files.
- **Never commit secrets or personal data.** Staff sign in to Supabase with their own accounts, so laptops hold no secret keys. A secret scanner runs in CI.

**Moving to a hosted studio later.** If you hire non-developers or offer design self-service, host the studio and move design files into Supabase. The file format stays the same.

## 13. Site Designs and Section Components

### 13.1 Design files

`site.json` holds everything except pages:

```json
{
  "schemaVersion": 1,
  "slug": "bright-clean",
  "companyId": "0b6f…",
  "status": "demo",
  "provenance": { "template": "cleaning", "commit": "a1b2c3d" },
  "profile": {
    "name": { "en": "Bright Clean", "ar": "برايت كلين" },
    "phone": "+9715…",
    "whatsapp": "+9715…",
    "hours": [],
    "location": {},
    "social": {}
  },
  "theme": {
    "tokenSchemaVersion": 1,
    "preset": "fresh-blue",
    "values": {
      "primary": "#173B57",
      "accent": "#D5A021",
      "fontPair": "alexandria-noto-kufi",
      "radius": "rounded"
    }
  },
  "modules": { "services": { "enabled": true }, "quotes": { "enabled": true } },
  "locales": {
    "default": "en",
    "en": { "status": "ready" },
    "ar": { "status": "ready", "reviewed": true }
  },
  "domains": {
    "production": ["brightclean.ae", "www.brightclean.ae"],
    "canonical": "www.brightclean.ae"
  },
  "pages": ["home", "services", "contact"]
}
```

`pages` lists the page ids in navigation order; each is `pages/<id>.json`. `companyId` may be `null` only while the site is a `draft`. `domains.canonical` must be one of `domains.production`. The Zod schemas in `@alahillah/engine` are the source of truth; `pnpm designs:validate` checks every site and template.

Each page file holds its navigation label, the Puck tree and SEO:

```json
{
  "id": "home",
  "slug": { "en": "", "ar": "" },
  "nav": { "en": "Home", "ar": "الرئيسية" },
  "seo": { "en": { "title": "…", "description": "…" }, "ar": { "title": "…", "description": "…" } },
  "puck": {
    "root": {},
    "content": [
      {
        "type": "Hero",
        "props": { "id": "…", "_v": 2, "variant": "split", "title": { "en": "…", "ar": "…" } }
      },
      {
        "type": "ServicesGrid",
        "props": { "id": "…", "_v": 1, "variant": "cards", "source": "featured" }
      }
    ]
  }
}
```

Page slugs may use Arabic letters (`"من-نحن"`); a page without a slug, SEO or text in a locale is left out of that locale's snapshot (never shown in the other language). A locale marked ready (Arabic: ready and reviewed) must have the site name and a home page, or the build fails. The snapshot builder (`buildSnapshot`, snapshot format 3) resolves text per published locale, catalog selections (services with their description, price label, photo and URL slug), theme CSS variables and a `section@_v` manifest into canonical JSON (sorted keys), so the same inputs give the same bytes. The renderer validates a snapshot with the engine's `parseSnapshot` before building (P1-10). Until Arabic slugs are tested end to end, the renderer publishes ASCII page slugs only.

`profile.businessType` (optional) names the schema.org `LocalBusiness` subtype for structured data (a fixed list in `@alahillah/engine`, `BUSINESS_TYPES`); without it a site is a plain `LocalBusiness` (P1-10).

**Service pages.** A page holding a `ServiceDetail` section is the site's service template: it is not published at its own slug, but once per service published in a language, at `/<locale>/services/<service slug>/` (the slug is the service id until services get a slug column, P1-08). Page slugs `404` and `services/…` are reserved (P1-10).

Catalog sections (such as `ServicesGrid`) don't store services themselves. They say **which** services to show (featured, a category, all), and the data comes from Supabase at build time.

Site status values: `draft`, `demo`, `changes_requested`, `approved`, `live`, `suspended`, `archived`.

### 13.2 Section contract

Each section in `packages/sections` exports:

- a React component (plain React + Tailwind; no Puck imports inside the render code);
- its Puck field configuration, with variants as `select` or `radio` fields;
- a Zod schema for its props;
- its current version number `_v` and upgrade functions from older versions;
- `requiresModules` (for example, `BookingForm` requires `booking`);
- default props that reproduce its standard look.

### 13.3 Versioning policy

This is what keeps delivered sites frozen while the engine keeps improving.

| Change                                         | Rule                                                                                     | Effect on delivered sites                                                               |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **Patch**: bug or security fix                 | Edit the render code in place                                                            | Regression screenshots must show no difference, or an approved one                      |
| **Minor**: new optional prop, variant or token | New props default to the old look                                                        | None                                                                                    |
| **Major, structural**: rename or reshape props | Bump `_v`; add a pure upgrade function N → N+1                                           | Same look, proven by regression screenshots; stored files never rewritten automatically |
| **Major, visual**: redesign                    | Register `HeroV2` next to `Hero`; hide v1 from the section palette but keep rendering it | Old sites keep v1 until a developer runs **Upgrade section** and republishes            |

**Load pipeline** (studio, CI, renderer and tests all use it):

1. Puck `migrate()`
2. file-format upgrades
3. per-section upgrades (including nested slots)
4. Zod validation
5. render

Merging engine code into `main` never republishes live sites.

## 14. Template Library and Cloning

### 14.1 Use template

A studio button (also a CLI command, `pnpm site:new --from cleaning --slug bright-clean`):

1. Creates the company in Supabase.
2. Copies `templates/cleaning/` to `sites/bright-clean/`, generating new section IDs.
3. Inserts the template's `catalog-seed.json` into Supabase as that company's starting services and products.
4. Records provenance: template name and current commit.
5. Replaces placeholder business details with the customer's profile.
6. Sets the module list from the chosen website type.

### 14.2 Save as template

1. Copies a **published** site's design folder to `templates/<name>/`.
2. Exports its catalog from Supabase into `catalog-seed.json`, with prices and business-specific text replaced by placeholders.
3. Replaces the business profile and contact details with placeholders.
4. Removes customer-specific items: domains, company ID, requests.
5. Records the source site and commit.

The studio refuses "Save as template" while any customer detail (email, phone number, the company name, domains or company id) remains in the page text or catalog, and shows each one (P1-07).

### 14.3 Editing a template

Edit the template folder on a `template/<name>` branch and merge it. Git history is the template's version history. Existing sites are separate folders and separate catalog rows, so they never change.

### 14.4 Copy or reference

| Item                           | On clone                                                             | Why                                                     |
| ------------------------------ | -------------------------------------------------------------------- | ------------------------------------------------------- |
| Pages and section tree         | Copied, new IDs                                                      | Independent sites                                       |
| Theme values                   | Copied                                                               | A site's look must not follow template edits            |
| Section code                   | Referenced by `type` + `_v`                                          | One shared engine; the version number freezes behaviour |
| Business profile               | Placeholders, then replaced                                          | Content Library pattern (Duda)                          |
| Services, products, categories | Copied into the company's own rows                                   | Each business owns and edits its own data               |
| Template sample photos         | Referenced from a shared `templates/` storage folder, never modified | No wasted storage                                       |
| Owner-uploaded photos          | Stored in the company's own storage folder                           | Isolation between companies                             |

## 15. Local Studio and Editor

### 15.1 Studio screens

- **Library:** templates and sites with status, website type and last commit; buttons for **Use template** and **Save as template**.
- **Editor:** Puck with the section palette on the left, live canvas in the centre, settings on the right.
- **Catalog:** the same service and product editors the owner portal uses, for initial setup.
- **Import:** load services or products from an Excel/CSV sheet plus a folder of photos, for large catalogs.
- **Site settings:** profile, theme, modules, languages, domains, notification emails.
- **Checks:** validation errors, missing Arabic, SEO gaps and module requirements, shown before you push.

Git operations stay in the developer's normal git tools.

### 15.2 Editor features (Puck)

- Canvas in an iframe with preview widths of 360, 768 and 1280 px.
- Drag-to-reorder outline with duplicate and delete.
- Inline text editing on the canvas; rich text only where needed.
- Theme panel with approved presets for colors, font pair, button style and spacing density. No free CSS.
- Puck's permissions API locks sections such as header and footer where needed.
- The palette hides sections whose module is off.
- The canvas shows live catalog data from Supabase.

### 15.3 Section library by phase

| Phase 1 (Business Display + Services) | Variants           |
| ------------------------------------- | ------------------ |
| Header                                | 3                  |
| Hero                                  | 3                  |
| About / intro                         | 2                  |
| Services grid                         | 2                  |
| Service detail page                   | 1                  |
| Gallery                               | 2                  |
| Testimonials                          | 1                  |
| FAQ                                   | 1                  |
| Hours, contact and map                | 2                  |
| Contact / quote form                  | 1                  |
| Call-to-action band (WhatsApp, call)  | 2                  |
| Footer                                | 2                  |
| Floating WhatsApp/call button         | Site-level setting |

Contact and quote forms are two section types (`ContactForm` in Business Display, `QuoteForm` in the Quotes module) sharing one component. Maps load only on the visitor's click (no third-party request before consent), with "open in maps" links always shown (P1-06).

Phase 2 adds booking, product grid, product detail, category and search sections. Phase 3 adds cart and order sections.

### 15.4 Bilingual editing

- The canvas renders the **active language** with the correct `lang` and `dir` on the iframe.
- A language switch in the toolbar changes between EN and AR.
- Arabic inputs show an **"EN: …" reference line** underneath. There is no Translate button in Phase 1 (ADR-0015): our team writes the Arabic.
- Each page shows a completeness badge per language.
- The studio interface itself stays in English.
- Two ways to store bilingual text are prototyped in Phase 0; pick the better one:
  - a custom `{en, ar}` field;
  - a single-language "projection" of the page that merges edits back.

## 16. My Business Portal

One installable web app at `portal.<agency>.ae`, in English and Arabic, for phones and desktop.

| Tab               | What owners can do                                                                                                              | Phase |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----- |
| **Requests**      | See new enquiries and quote requests (later bookings and orders), change status, add notes, reply with one-tap WhatsApp or Call | 1     |
| **Services**      | Add, edit, remove and reorder services; price label; photo; mark as featured                                                    | 1     |
| **Categories**    | Organise services (later products) into categories                                                                              | 1     |
| **Products**      | Add, edit, remove; price, photos, category; show or hide (out of stock)                                                         | 2     |
| **Business info** | Update opening hours, phone and WhatsApp number                                                                                 | 2     |
| **Export**        | Download requests to Excel/CSV                                                                                                  | 3     |

**Rules**

- **Owners edit data, not design.** Layout, colors and sections stay with our team.
- Every item has **English and Arabic** fields. Owners write the Arabic themselves or ask us (no machine translation in Phase 1, ADR-0015). An item without an Arabic name is hidden on the Arabic site until it's filled.
- **Photos:** checked for type and size, stored in the company's own folder, and resized automatically at build time.
- **Removal:** removed items are hidden first and permanently deleted after 30 days, so mistakes can be undone.
- Every change is recorded in an **activity log** (who, what, when).
- **Saving updates the website automatically**; see §18.4.

**Access**

- Owners sign in with an **email one-time code**. Magic links are not used, because corporate email scanners click them and use them up.
- Each company has members with roles `owner` and `staff`. Our team invites the first owner at go-live.
- Agency staff can open any company's portal for support.
- Row-level security guarantees that **an owner can only read and change their own company's data**, even if the portal code had a bug.

## 17. Module System

Each module is defined once in code:

```ts
export const bookingModule = defineModule({
  key: "booking",
  requires: ["services"],
  sections: [BookingForm, BookingCta],
  forms: { booking: bookingRequestSchema },          // Zod
  statuses: ["new", "contacted", "confirmed", "completed", "cancelled"],
  transitions: { new: ["contacted", "cancelled"], contacted: ["confirmed", "cancelled"], confirmed: ["completed", "cancelled"] },
  portalTabs: ["requests"],
  notifications: { onCreate: ["owner.email"] },
  messages: { en: {...}, ar: {...} },
});
```

- The studio, the site renderer, the API Worker and the portal all read the same registry.
- Per-site enablement is the `modules` object in `site.json`, mirrored to Supabase at publish so the portal shows only relevant tabs.
- **Disabling is not uninstalling.** Turning a module off hides its sections, forms and portal tabs but keeps its data.
- No feature-flag service is used. A module is a permanent entitlement, not a rollout experiment.

## 18. Publishing Pipeline (GitHub Actions)

### 18.1 Workflows

| Workflow           | Trigger                                                                    | What it does                                                                                                                                             |
| ------------------ | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **validate**       | Every push and pull request                                                | Type check, lint, unit tests, Zod validation of every design file, RLS policy tests                                                                      |
| **demo**           | Push to a branch that changes `sites/<slug>/**`                            | Builds a demo and publishes it to `<slug>.<preview-domain>` with an expiry; posts the link on the pull request                                           |
| **publish**        | Manual, from `main` (inputs: site, approval note)                          | Builds production, compares screenshots with the approved demo, checks domains, uploads, switches the live pointer, records the release, tags the commit |
| **catalog-update** | Automatic, when an owner or staff member changes catalog data              | Rebuilds the site with its **live design version** and the latest catalog; switches the live pointer                                                     |
| **rollback**       | Manual (inputs: site, release)                                             | Switches the live pointer to an earlier release in seconds                                                                                               |
| **rebuild**        | Manual (inputs: sites or "all live")                                       | Security rebuild with the current engine; promotes only if screenshots match or are approved                                                             |
| **regression**     | Pull requests that change `packages/**`                                    | Renders live sites with the new engine and compares them with their live screenshots                                                                     |
| **migrate**        | `db-tests` passes on `main` (dev: whatever is pending); production by hand | Applies database migrations to Supabase                                                                                                                  |
| **backup**         | Nightly schedule                                                           | `pg_dump` of Supabase to R2, on top of Supabase's daily backups                                                                                          |

All site workflows share one concurrency group per site (`site-<slug>`, queued with `queue: max`), so two builds of the same site never overlap and a catalog update never replaces a pending publish. Until the launch gate, `publish`, `rollback` and `catalog-update` run with `target: dev` (the development account and project; a dev publish is served at `live-<slug>.<preview-domain>`, and for `sites/alahillah` only also on its own domains, ADR-0020). Their `production` target fails closed until then and gains `environment: production` at the gate (ADR-0016). Procedures: `docs/runbooks/publishing.md`.

### 18.2 How a version is built

1. **Freeze.** Load the design files at the chosen commit and read the company's catalog from Supabase. Resolve both into one snapshot:
   - all pages in both languages;
   - theme values and module settings;
   - services and products;
   - the engine version;
   - the list of `section@_v` used.
2. **Photos.** Download the referenced photos from Supabase Storage and resize them into several widths: AVIF, with a JPEG fallback (WebP for photos with transparency), plus a 1200×630 JPEG link preview cropped around the focal point (decision 2026-10-06: AVIF is 13–19% smaller than JPEG and WebP no smaller than JPEG). Resized files are cached in R2 by content hash, so each photo is only processed once (`apps/site-renderer/lib/images`, P1-10).
3. **Build.** Run `next build` of `apps/site-renderer`:
   - `generateStaticParams` lists every page, service page and product page × published language;
   - catalog search uses a per-site JSON index filtered in the browser.
4. **Upload.** Write the build, photos and `_snapshot.json` to R2 at `sites/<slug>/<release>/`. That folder is write-once, so every release is self-contained. The completion marker (`sites/<slug>/.releases/<release>.json`) lists every file with its SHA-256, so a rollback proves the router serves the release byte for byte.

Steps 1–2 (reading Supabase and the photos), step 3 (the build, which decodes uploaded photos) and steps 4–6 run in **three separate jobs**, so no secret reaches a runner that runs build code (ADR-0016). Each account's bucket keeps its own image-variant cache (`image-cache/<spec>/<sha256>/`), so a branch's demo build can never change what a production build reads. 5. **Record.** Insert a `site_releases` row in Supabase and update the site's config (hostnames, mode, live release, price list). 6. **Go live.** Write `hostname → { slug, release, mode, defaultLocale }` to KV. Cache keys include the release, so no cache purge is needed.

**Rollback** is the same KV switch pointing at an earlier release, and serves exactly the old files. It takes about a second where the switch is made and up to about a minute everywhere else, because each Cloudflare location keeps the pointer for up to 30 seconds (measured in P0-03: 5–18 seconds at a remote location).

### 18.3 Rules

- Validation must pass before any build.
- Arabic pages cannot be published until required fields are complete and `reviewed` is true.
- The publish workflow records who ran it and the approval note, numbers the release and tags the commit `site/<slug>/v<N>`. Publish, rollback and catalog updates run from `main` only, and only for the two developers (catalog updates also for the dispatch App's bot, ADR-0013).
- The design's `companyId` must be the site's company in the database, and production sites with forms need `domains.turnstileGroup` in `site.json` (mirrored to `sites.turnstile_group` with mode, hostnames and modules in one update).
- Release folders are never overwritten or deleted while a `site_releases` row names them; an Age bucket lock on `sites/` (90 days in production, 7 in dev) backs this up (ADR-0016).
- Production forms are active only on production hostnames.
- Engine updates reach live sites **only** through the rebuild workflow and its screenshot check.

### 18.4 Owner changes → website

1. The owner saves a change in the portal. Supabase marks the site as **changes pending**.
2. Every minute, a scheduled job in the API Worker looks for sites whose last change was more than 2 minutes ago. The wait groups several quick edits into one rebuild. A site gets at most 20 rebuilds in 24 hours; later edits wait for the next window (P1-05).
3. It triggers the **catalog-update** workflow for those sites.
4. The site rebuilds with the **same design version** that is live, so only services and products change. Design work in progress on a branch is never published by accident.
5. The portal shows "Website updated" when it's live, typically within **3–4 minutes of the last edit** (P0-05: median 3 min 29 s, max 4 min 8 s over 5 runs; about 2.4 minutes of it is the debounce and the cron tick). Each rebuild costs 1–2 Actions minutes: about 510 a month for 30 sites at typical use, about 800 of the 2,000 free minutes with the developers' `validate` runs.
6. The workflow is started by the organization's GitHub App, never a personal token (ADR-0013). Owners sign in with an email code once custom SMTP (Resend) is set up: without it, hosted Supabase sends only its default sign-in link (P0-05).

## 19. Domains, SSL and Demo Links

### 19.1 Customer domains

There are two supported paths. Choose per customer.

| Path                                                                                       | When                              | Setup                                                                                                        | Apex (`example.ae`)                                                                   |
| ------------------------------------------------------------------------------------------ | --------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| **A. Domain DNS on our Cloudflare account** (recommended when we buy or manage the domain) | Most small businesses             | Nameservers point to Cloudflare; the router Worker gets a Custom Domain for apex and `www`                   | Works directly                                                                        |
| **B. Customer keeps their DNS**                                                            | Customer or their IT controls DNS | Cloudflare for SaaS custom hostname: customer adds `www CNAME sites.<agency>.ae` + a TXT verification record | Apex redirect to `www` at the customer's registrar (apex proxying is Enterprise-only) |

SSL certificates are issued and renewed automatically by Cloudflare. The publish workflow checks that the domains are set up and verified. If not, it stops and prints the DNS records the customer must add.

From P0-04 (research only; the live proofs are due before P1-12):

- **Path A** needs the customer's zone in the same Cloudflare account as the router; apex and `www` are two Custom Domains.
- **Path B** works with the router as the Cloudflare for SaaS origin on non-Enterprise plans. Customers may need **two TXT records** (ownership and certificate) besides the `www` CNAME; recommend **delegated DCV** so renewals need nothing from them. Real-time CNAME validation can briefly interrupt a site that is already live. Enabling Cloudflare for SaaS needs a payment method on the account.
- **Registrar apex forwarding over HTTPS is unproven** for UAE registrars, so prefer path A; otherwise publish the `www` address only.
- The procedure and the EN/AR customer instructions are in `docs/runbooks/domain-onboarding.md`.

### 19.2 Site router Worker

For each request, the router:

1. Looks up the hostname in KV → `{ slug, release, mode, defaultLocale }`.
2. Serves the file from R2 `sites/<slug>/<release>/…`, with caching.
3. Adds security headers, canonical-host redirects and `/` → `/<default-language>/`. The non-canonical host has its own KV entry `{ redirect: "<canonical host>" }`, answered with a 301 (P0-04).
4. Serves a neutral "site unavailable" page for suspended sites (`mode: "suspended"`: 503 with `Retry-After`, on every path).

On the Cloudflare for SaaS zone the router runs on a `*/*` route, so our own hostnames on that zone (agency site, `api`) need more specific routes that exclude them (P0-04). How (script-less routes, or a separate zone for customer CNAMEs) is decided with the path B live proof (P1-12).

From P1-12 ([research note](../research/2026-10-11-P1-12-router-worker.md)):

- **Pointer:** `{ slug, release, mode: "live" | "demo" | "suspended", defaultLocale, previous?, expiresAt?, passwordHash? }`. `previous` is the release this one replaced, written by `pointer.ts` on every switch: browsers still showing a page of it get its content-hashed `_next/static/` files from there (version skew). Pages, payloads and images always come from the live release. The canonical host stays a separate redirect pointer (P0-04), not a `canonicalHost` field.
- **Headers:** a CSP that allows Turnstile, the OpenStreetMap embed and the deployment's forms api (`'unsafe-inline'` scripts remain: Next.js static export has no nonces); a strict CSP on the router's own pages; HSTS one year (no `includeSubDomains` or `preload` on customer domains), one day on demos; `X-Release` kept.
- **Domains** are never listed in `wrangler.jsonc` (a deploy replaces the Worker's routes); `scripts/domains/{add,status,remove}.mjs` manage them, dry run by default.
- **Operations:** invocation logs off, structured logs without visitor data, an hourly error-rate check (`router-health`), and the demo unlock limited to 5 attempts a minute per host and address.

### 19.3 Demo links

- Demos live on a **separate preview domain**, for example `bright-clean.agency-preview.com`, covered by Cloudflare's wildcard certificate. Keep demo hostnames one level deep: the free certificate does not cover `a.b.agency-preview.com`.
- The preview zone, the demo KV and the demo R2 bucket live in the **development Cloudflare account** (ADR-0012), served by a second deployment of the same router code, so a branch-triggered demo build can never touch a live customer pointer.
- Every demo response sends `X-Robots-Tag: noindex, nofollow`. Do **not** block demos in robots.txt, or search engines never see the noindex.
- Expiry is checked by the router from the pointer's `expiresAt` (410 page, EN/AR); the KV time-to-live only cleans up later. An optional password is checked by the router: a bilingual form, PBKDF2, and a signed cookie for that one demo host (P0-04; measured within the Workers Free CPU limit). Rate-limit the unlock before real customer demos.
- A visible "Preview" notice appears on every demo page.
- Forms on demos run in **test mode**: submissions are stored with `is_test = true`, and notifications go to our test inbox. They are switched on (repository variable `DEMO_FORMS_ENABLED`) only once the dev secrets precondition in `docs/runbooks/workers.md` §3.1 step 0 is met; until then demo forms render disabled.
- Demos read the **dev** Supabase project's catalog (ADR-0016). Demo hosts are `<slug>.<preview-domain>` with a 14-day expiry (KV keeps the pointer 30 days longer, then deletes it); `live-<slug>.<preview-domain>` is reserved for dev publish rehearsals, so site slugs never start with `live-`.

## 20. Requests and Data Model (Supabase)

### 20.1 Forms API

Static sites post to `https://api.<agency>.ae/v1/forms/{type}`. The API Worker:

1. Checks the `Origin` header against the site's registered hostnames, and that the form's module is on. Demo hostnames are forced into test mode. A per-IP rate limit runs first, so made-up origins never reach the database (P1-05).
2. Checks the honeypot field and a minimum fill time (a duration the page measures, so the visitor's clock doesn't matter).
3. Validates with the module's Zod schema, before Turnstile, so a typo doesn't spend the visitor's single-use token (P1-05).
4. Verifies the Cloudflare Turnstile token on the server, with the secret of the site's widget group (`sites.turnstile_group`). The answer's hostname must be exactly the form's host, so a token from another customer's site in the same widget is refused. Tokens are single-use and valid for 300 seconds.
5. Applies the per-site rate limit (Cloudflare's Rate Limiting binding: per location, approximate).
6. Calls the database function `submit_request(...)`, which in **one transaction**:
   - checks order prices against the live release's price list;
   - assigns the per-site number;
   - inserts the request, its details and the first status event;
   - queues notifications.
7. Returns the request's reference (`QT-0042`, `TEST-EQ-0003` for a test) and a bilingual thank-you. The site shows it with a WhatsApp follow-up link. Every submission to the development Worker is a test (P1-05).

The static sites never talk to Supabase directly. Only the Worker holds the server key, stored as a Cloudflare secret.

Turnstile's free plan allows 20 widgets with 10 hostnames each, so group about 5 sites per widget.

### 20.2 Main tables

```sql
-- Companies and access
companies(id, name, slug, status, default_locale, created_at)
memberships(user_id, company_id, role)            -- owner | staff
staff_profiles(user_id, role)                     -- agency admin | developer

-- Catalog (owner-editable), localized text as jsonb {en, ar}
service_categories(id, company_id, name jsonb, sort, deleted_at)   -- slugs: P1-10
services(id, company_id, category_id, name jsonb, short_desc jsonb, body jsonb,
         photo_id, price_label jsonb, featured, sort, visible, deleted_at, updated_at)
product_categories(id, company_id, name jsonb, slug jsonb, parent_id, sort, deleted_at)
products(id, company_id, category_id, sku, name jsonb, description jsonb,
         price, currency, photo_ids uuid[], visible, sort, deleted_at, updated_at)
photos(id, company_id, storage_path, sha256, alt jsonb, width, height,
       focal_x, focal_y, deleted_at, created_at)

-- Sites and releases
sites(id, company_id, slug, mode, hostnames jsonb, modules jsonb,
      live_release_id, price_list jsonb, changes_pending_since, updated_at,  -- price_list: Phase 3
      live_commit_sha, catalog_version, last_build_status, …)  -- catalog-update state (P0-05)
site_releases(id, site_id, kind,                  -- demo | production | catalog_update | security_rebuild
              commit_sha, catalog_version, run_id, metrics jsonb, engine_version,
              component_manifest jsonb, approval_note, published_by, created_at)
              -- id names the release (its R2 folder sites/<slug>/<id>/); created_at is when it was built

-- Requests
requests(id, company_id, site_id, release_id, type,   -- enquiry | quote | booking | order
         number, status, is_test, locale,
         customer_name, phone, email, message, marketing_opt_in,
         consent_at, consent_text_version, created_at)
request_counters(company_id, type, is_test, next_value)   -- test requests have their own numbers
quote_details(request_id, company_id, service_id, service_name jsonb, created_at)   -- P1-10: the chosen
                                                   -- service, its name copied as the visitor saw it
booking_details(request_id, service_ref jsonb, preferred_date, preferred_time, notes)
order_details(request_id, fulfilment, address jsonb, notes)
order_items(request_id, product_ref, sku, name jsonb, unit_price, currency, quantity)
request_events(id, request_id, company_id, actor_id, from_status, to_status, note, at)   -- append-only
request_status_transitions(type, from_status, to_status)  -- mirrors the module registry (ADR-0014)

-- Operations
activity_log(id, company_id, actor_id, actor_kind, action, entity_type, entity_id, data jsonb, at)
                                                   -- actor_kind: member | agency | system
notification_outbox(id, company_id, request_id, channel, recipient, template, locale, payload jsonb,
                    is_test, status, attempts, next_attempt_at, last_error, sent_at, created_at)
                                                   -- no recipient when is_test
photo_file_deletions(storage_path, queued_at)      -- deleted photos' Storage keys, until the api Worker
                                                   -- confirms the files are gone
push_subscriptions(id, user_id, endpoint, keys jsonb, created_at)          -- Phase 2
```

### 20.3 Rules

- **Row-level security is on for every table**, and access is denied unless a policy allows it:
  - owners and company staff can read and change rows of **their** companies only;
  - agency staff need a 2FA session (`aal2`) to access all companies.
- Operational tables (`site_releases`, `notification_outbox`, counters) are written only by database functions or CI, never directly by the portal.
- Order items **copy** name, SKU, price and quantity. Later product edits never change past orders.
- Request numbers per company and type come from `request_counters`, inside `submit_request`. Everyone quotes a request by its **reference**: the type's two-letter code and at least four digits (`EQ-0042` enquiry, `QT-0042` quote, `BK-0042` booking from P2-01), with `TEST-` in front for a test submission. It is the same string in both languages, shown in a left-to-right isolate inside Arabic text (`requestReference` in `@alahillah/data`, P1-05). Sequences leave gaps. Test submissions have their own numbers, so a company's first real request is number 1 (ADR-0014).
- Every status change goes through `set_request_status`, which checks the module registry's transitions and adds a `request_events` row; every catalog change adds an `activity_log` row (a trigger, in the same transaction).
- Removed catalog items (`deleted_at`, stamped by the database) are deleted by `purge_deleted_catalog_items()` after 30 days. A deleted photo's Storage key stays queued until the api Worker deletes the file and confirms it (`confirm_photo_files_deleted`).
- A site in `demo` mode takes only test submissions: `submit_request` stores them with `is_test = true` whatever the caller passes, so no demo can number a real request or alert a real owner.
- Counters, status transitions, releases, the outbox and the photo deletion queue live in the `private` schema, which the Data API doesn't serve. Runbook: `docs/runbooks/database.md`.
- RLS policies are tested in CI: an owner of company A must never read or change company B.

### 20.4 Status models

```text
Booking:  New → Contacted → Confirmed → Completed
                          └→ Cancelled
Order:    Received → Confirmed → Preparing → Ready or Dispatched → Completed
                        └→ Rejected or Cancelled
Enquiry / Quote:  New → Contacted → Completed
                  └→ Cancelled (from New or Contacted)
```

The module registry (`@alahillah/modules`) is the definition; the database mirrors it (ADR-0014). Booking and order models are reconciled with the registry when their modules are built (P2-01, P3-01).

### 20.5 Scheduled jobs (API Worker cron)

- Trigger catalog-update builds for sites with pending changes (every minute), at most 20 per site in 24 hours.
- Send due notifications and retry failed ones (every 5 minutes; P1-13), besides the send right after each submission.
- Permanently delete catalog items removed more than 30 days ago, then delete the queued photo files through the Storage API and confirm them (daily).
- Delete test submissions (demos, test mode) older than 7 days, and report sites whose catalog builds failed 3 times in a row or hit the cap (daily, P1-05).
- Purge personal data past the retention period (daily; P2-06).

Each job has its own cron trigger (`* * * * *`, `*/5 * * * *`, `0 23 * * *`, which is 03:00 in Dubai). Runbook: `docs/runbooks/workers.md`.

## 21. Notifications

| Channel                                                 | Use                                                                              | Phase               |
| ------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------- |
| Email (Resend, EN/AR templates in TypeScript, ADR-0017) | New request → owner; confirmation → customer (optional per site)                 | 1                   |
| WhatsApp click-to-chat (`wa.me`)                        | Owners reply to customers from their own WhatsApp; visitors contact the business | 1                   |
| Web Push                                                | New request → owner's installed portal                                           | 2                   |
| WhatsApp Business Cloud API                             | Automated confirmations (paid per message since July 2025)                       | 3, as a paid add-on |

Rules:

- **Sender:** one agency domain, with `Reply-To` set to the business, or to the customer for owner alerts.
- **Delivery:** notifications are queued in `notification_outbox` inside the same transaction as the request, then sent by the API Worker, with retries.
- **Demo mode:** in demo and test mode every recipient is rewritten to our test inbox. No module can bypass this.
- **How it works (P1-13):**
  - The api Worker sends right after `submit_request` (`waitUntil`) and every 5 minutes. Each row is claimed with a lease, and its id is Resend's idempotency key.
  - Retries come after 1, 5, 15, 60 and 240 minutes; after the sixth attempt the row is `dead` and staff are alerted.
  - The owner's email uses the company language. The visitor's confirmation uses the visitor's page language and is sent only when `site.json` `notifications.visitorConfirmation` is on (publish mirrors it, with `profile.email` as Reply-To).
  - The recipient is decided by the dispatcher, never at insert: test rows, and every row outside production, go to the test inbox.
  - Hard bounces and spam complaints arrive on a signed Resend webhook and are recorded against the row.
  - Templates are plain TypeScript functions (HTML and plain text), previewed at the studio's `/dev/emails` (ADR-0017). Runbook: `docs/runbooks/workers.md` section 10.
- **Avoid SMS:** it needs TDRA sender-ID registration in the UAE.

## 22. English and Arabic

**Rendering**

- `<html lang dir>` is set per language. URLs follow `example.ae/en/...` and `example.ae/ar/...`.
- Tailwind **logical classes only** (`ms-`, `me-`, `ps-`, `pe-`, `inset-s-`, `rounded-s-`, `border-e-`, `text-start`). A lint rule rejects physical classes such as `ml-` and `text-left`.
- `rtl:` variants only for icons, transforms, gradients and background positions. Directional icons flip with `rtl:rotate-180`.
- Carousels get an explicit direction (Embla `direction: 'rtl'`).
- Phone numbers, prices, brand names and mixed-direction text are wrapped in `<bdi>` or `dir="ltr"`.
- Numbers and dates use `ar-AE-u-nu-latn` for Western digits and Gregorian dates. Never use bare `ar` or `ar-SA`, which can switch to Arabic-Indic digits and the Hijri calendar. Lint enforces this (`alahillah/pinned-intl-locale`); the marketplace's `market-sa` profile is the only exception (ADR-0025).
- Currency displays as "AED" or "د.إ". The new Dirham sign (U+20C3, Unicode 18.0) waits until fonts support it.

**Content**

- One shared section tree per page, with `{en, ar}` text fields. Layout is built once.
- Each language has its own status, slugs and SEO fields.
- **Missing Arabic hides the Arabic page or item. It never falls back to English.** Within a section, a missing optional element (a subtitle, an image, a button) hides only that element; missing required text (a heading) hides the section; a list item (an FAQ question, a gallery photo) hides only that item (P1-06, engine `localizeSection`).
- **People write the Arabic** in Phase 1 (ADR-0015): our team for site texts, owners (or our team, on request) for services and products. Our team marks site texts `reviewed` before Arabic publishes; a fluent person reads them first. Template default copy and demo sites may be AI-reviewed instead (ADR-0018), and so may Al Ahillah's own site, including its go-live (ADR-0019). Owners are responsible for the Arabic of their own services and products. Keep a glossary per customer.

**Typography** (curated pairs; no free font choice)

- Default: Alexandria (Arabic headings) + Noto Kufi Arabic (Arabic body) with Inter (Latin), following the UAE Design System 2.0 (which uses Inter for English headings and Roboto for English body text; we keep Inter for both).
- Alternatives: IBM Plex Sans Arabic on its own (its Latin glyphs are IBM Plex Sans); Cairo or Readex Pro as single variable families.
- The registry is `FONT_PAIRS` in `@alahillah/engine` (ids `alexandria-noto-kufi`, `ibm-plex`, `cairo`, `readex-pro`); `@alahillah/ui/fonts/<id>.css` self-hosts each pair with Fontsource (P1-03).
- Arabic text about 10–15% larger (`arabicScale`, 1.1 to start) with line-height 1.6–1.8. Never letter-space Arabic.
- One exception to "approved pairs only": the header's language switch word "العربية" on English pages uses the system font (`system-ui`). Loading the pair's Arabic font (about 121 KB) for one word would slow every English page (P1-10, approved 2026-10-11). Arabic pages always use the pair's Arabic fonts.

**SEO**

- `hreflang="en"`, `hreflang="ar"` and `x-default`, for published languages only, reciprocal and with absolute URLs.
- English slugs shared by both languages by default; an Arabic slug is optional.
- `LocalBusiness` structured data in each language.

**Portal**

- Fully bilingual, with shadcn/ui in RTL mode for Arabic. The studio interface stays in English.

## 23. Security and Privacy

**Access**

- **Studio:** runs on `localhost` only. Staff sign in to Supabase with password + 2FA. No secret keys on laptops.
- **Publishing:** only through GitHub Actions. The Cloudflare token and Supabase server key live in GitHub's secret settings.
- **GitHub:** both developers use 2FA. `main` is protected, and publish, rollback and rebuild are restricted to maintainers. Enforcement needs GitHub Team (or a public repository), so it starts at the launch gate in ADR-0011. No production secret is stored in GitHub before then.
- **Portal:** owners sign in with email one-time codes. Row-level security is the final guard on every table.
- **API Worker:** holds the Supabase server key as a Cloudflare secret. It exposes only the form and health endpoints (translate deferred, ADR-0015).

**Supabase checklist**

- RLS enabled on every table in exposed schemas; deny by default.
- The server key only in the Worker and CI. The public (publishable) key only in the portal.
- Supabase's security advisor checked before each release.
- Storage policies: owners can write only into `companies/<their id>/`.

**Attack surface**

- Customer sites are static files with no server and no secrets.
- Public code is limited to two small Workers and a static portal app. No public Next.js server exists.

**Forms and uploads**

- Spam and abuse controls as in §20.1. No file uploads from website visitors in v1.
- Owner and staff photo uploads: type allowlist, size limits, re-encoding at build time.

**Owner-provided content**

- Customer contracts state that owners are responsible for the text and photos they publish.

**Payments**

- The platform never requests or stores card details.

**UAE PDPL (Federal Decree-Law 45/2021)**

The agency acts as **processor** and the business owner as **controller**. Implement:

- a DPA clause in customer contracts;
- a bilingual privacy notice on every form;
- `consent_at` and a consent-text version on each request;
- an unticked, separate marketing opt-in;
- a configurable personal-data purge (suggested 24 months);
- export and delete tooling for data-subject requests (Phase 2);
- a documented legal basis for storing data in the EU (Frankfurt).

Sources disagree on whether the PDPL's executive regulations have been issued. Confirm with a lawyer before promising clients anything specific.

## 24. Performance and SEO

- Static HTML from Cloudflare's UAE locations; minimal JavaScript (only forms, gallery, filters and later the cart are interactive).
- Mobile-first responsive sections.
- Photos resized at build time in several widths (AVIF with a JPEG fallback in `<picture>`), with `srcset`, lazy loading and focal-point cropping. Visitors never download from Supabase.
- Fonts self-hosted and subset, with `font-display: swap`.
- Per-page titles and descriptions per language; Open Graph metadata.
- XML sitemap with language alternates; `robots.txt`; canonical URLs.
- `LocalBusiness` structured data.
- Accessible headings, forms, focus states and colour contrast (theme presets are pre-checked).
- Lighthouse checks in CI for the section gallery and one sample site per template.

## 25. Testing Strategy

### Automated

| Type                  | Coverage                                                                                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| File validation       | Every template and site design file against Zod schemas, on every push                                                                                                          |
| Unit (Vitest)         | Section upgrade functions, clone logic, snapshot builder, status transitions, formatters                                                                                        |
| Database              | `submit_request` behaviour, numbering, price checks, and **RLS policy tests**: company A can never read or write company B                                                      |
| Integration           | Forms API pipeline, catalog-update trigger, publish and rollback pointer logic                                                                                                  |
| E2E (Playwright)      | Required workflows below                                                                                                                                                        |
| **Visual regression** | Playwright `toHaveScreenshot()` in a pinned Docker image across live sites × pages × EN/AR × mobile/desktop, plus the section gallery. Basic in Phase 1; full matrix in Phase 2 |
| RTL assertions        | `html[dir]` and `lang` correct, no horizontal overflow, directional icons flipped, physical-class lint                                                                          |

### Required workflows

- Create a site from a template; push; receive a demo link
- Edit sections in EN and AR; reorder; change theme; push; the demo updates
- Save a site as a template; create a new site from it
- Verify noindex, expiry and test-mode forms on demos
- Publish to a real domain; submit an enquiry; owner signs in and updates it
- Owner adds a service with a photo in the portal; the live site shows it within minutes
- Roll back to the previous release
- (Phase 2) Booking request; product added by owner; spreadsheet import
- (Phase 3) Order request with cart

### Manual launch checklist

- Mobile, tablet and desktop in both languages
- WhatsApp and call links; map; hours
- Forms, notifications and owner portal access
- Domain, SSL, apex/`www` redirect
- SEO metadata, sitemap, hreflang
- Photo quality and page speed
- Arabic reviewed by a fluent speaker

## 26. Operations

| Area            | Practice                                                                                                                                                                                                                                      |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backups         | Supabase Pro daily backups (7 days) **plus** a nightly `pg_dump` to R2 via GitHub Actions. GitHub holds all designs with full history; keep a periodic mirror. Site releases in R2 are never deleted while referenced. Test a restore monthly |
| Patching        | Watch advisories for Supabase client libraries, Hono, Next.js and Puck. Patch Workers and the portal promptly; Renovate or Dependabot for routine updates. Next.js updates affect live sites only through the rebuild workflow                |
| Engine upgrades | Puck: quarterly, behind the regression gate. Next.js: one major upgrade per year                                                                                                                                                              |
| Monitoring      | Sentry for Workers and portal; uptime checks per live hostname; Cloudflare analytics; Supabase logs; GitHub notifications for failed workflows                                                                                                |
| Limits to watch | GitHub Actions minutes (owner edits trigger builds), Resend daily cap, Turnstile hostnames per widget, Cloudflare for SaaS 100 free hostnames, Supabase storage and egress                                                                    |

## 27. Phased Roadmap

**All durations are estimates for two developers.** No source benchmarks this scope. The guiding rule is **sell first**: each phase ends with paying customers, and later modules are built when customers ask and pay for them.

### Phase 0: De-risking spikes (first 1–2 weeks)

1. **Puck + Arabic:** RTL drag-and-drop, inline Arabic editing, and the bilingual field approach.
2. **Static pipeline:** one sample site built in GitHub Actions from its design folder plus Supabase catalog data, uploaded to R2, served by the router Worker. Measure build time and Actions minutes.
3. **Owner change loop:** portal edit → pending flag → cron → catalog-update build → live. Measure end-to-end time.
4. **Supabase security:**
   - RLS policies with owner and staff roles;
   - email-code login for owners;
   - 2FA enforcement for staff;
   - storage folder policies;
   - `submit_request` in one transaction.
5. **Domains:**
   - a Worker Custom Domain on a customer zone (path A);
   - a Cloudflare for SaaS hostname with the Worker as origin (path B);
   - a wildcard preview domain;
   - `.ae` registrar support for nameserver changes and apex forwarding.

### Phase 1: First paying customers — about 10–14 weeks

**Goal:** launch 3–5 paying customers with Business Display and Services websites.

| Workstream    | Scope                                                                                      |
| ------------- | ------------------------------------------------------------------------------------------ |
| Foundation    | Monorepo, CI, design file formats, Supabase schema + RLS, staff login with 2FA             |
| Studio        | Library, Puck editor, ~13 sections, theme presets, bilingual editing, catalog editors      |
| Templates     | Base + 2 industry templates; Use template; Save as template                                |
| Publishing    | Site renderer, demo/publish/rollback/catalog-update workflows, router Worker, domains      |
| Forms         | API Worker with spam protection; enquiries and quote requests                              |
| Portal        | Requests inbox + Services and Categories editing + photo upload + automatic website update |
| Notifications | Email (EN/AR) + WhatsApp/call buttons                                                      |
| Hardening     | Basic regression gate, backups, monitoring, privacy notice and consent, launch checklist   |

**Deliberately left out of Phase 1:** push notifications, bookings, products, orders, spreadsheet import, PDPL export tooling, the full screenshot matrix.

### Phase 2: Bookings and catalogs — about 6–10 weeks, when customers ask

**Goal:** 10–15 paying customers.

- Booking Requests module and portal view
- Product Catalog + Product Enquiries, portal **Products** tab, Excel/CSV import with photos
- Portal **Business info** tab (hours, phone, WhatsApp)
- Web Push notifications
- PDPL tooling: export and delete per customer request, retention purge
- Full visual regression matrix
- 3–4 more industry templates from real projects

### Phase 3: Orders and add-ons — on demand

- Order Requests (cart, delivery or collection)
- Export requests to Excel from the portal
- WhatsApp Business Cloud API notifications (paid add-on; 1.5–3 weeks plus Meta approval)
- Search service for very large catalogs (thousands of products)
- Hosted studio or design self-service, if non-developers or customers need it
- UAE-region storage for requests data, if a customer requires it

### Calendar (best case from early October 2026, excluding holidays and client work)

| Milestone                          | Estimate                                                                                                                                  |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Phase 0 done                       | **4 October 2026** (P0-04's live domain proofs pending, due before P1-12; findings: `docs/research/2026-10-04-P0-06-phase-0-findings.md`) |
| Phase 1 done, first customers live | Mid-December 2026 to mid-January 2027                                                                                                     |
| Phase 2 done                       | February to March 2027                                                                                                                    |
| Phase 3                            | As customers request it                                                                                                                   |

**Run sales in parallel with the build.** Line up the first 3–5 customers during Phase 1, so demos can go out as soon as the studio works. Their projects become your first industry templates.

## 28. Completion Criteria for Phase 1

Phase 1 is complete when:

1. A developer can create a site by cloning a template in the local studio.
2. Sections, theme and content can be edited in English and Arabic, with previews at mobile, tablet and desktop widths.
3. A finished site can be saved as a new template and reused.
4. Pushing a branch produces a protected, non-indexed, expiring demo with test-mode forms.
5. After approval, a versioned static site is published to a verified customer domain with automatic SSL.
6. Website visitors can send enquiries and quote requests; the owner is notified by email and manages them in the portal.
7. The owner can add, edit and remove services and photos in the portal, and the live site updates within minutes.
8. Any release can be rolled back in seconds.
9. RLS tests prove that no company can see another company's data.
10. At least three paying customers are live.

## 29. Risks and Mitigations

| Risk                                           | Mitigation                                                                                                                                                            |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Building too much before selling               | Phase 1 scope is fixed and small; later modules only when a customer pays                                                                                             |
| Puck is pre-1.0 with one lead maintainer       | Pin exact versions; keep sections plain React; own the file format; upgrade quarterly behind the regression gate                                                      |
| Bilingual editing and RTL in Puck unproven     | Phase 0 spike; fall back to custom `{en, ar}` fields                                                                                                                  |
| RLS mistakes leak data between companies       | Deny by default; RLS tests in CI; security advisor checks; server key never in browsers or laptops                                                                    |
| Owners publish poor content or weak Arabic     | Owners edit data only, not design; we write Arabic for owners who need it (ADR-0015); missing Arabic hides items; contract makes owners responsible for their content |
| Many owner edits use many build minutes        | Two-minute grouping of edits; monitor minutes; budget for GitHub Team or extra minutes                                                                                |
| Merge conflicts on design files                | One developer per site; one file per page; stable JSON formatting                                                                                                     |
| An engine change silently alters a frozen site | Versioning policy, upgrade functions, regression gate; catalog updates use the live design version; previous release one click away                                   |
| Supabase or Cloudflare dependence              | Standard Postgres (nightly dump to R2), JSON designs in git, static builds; documented move path                                                                      |
| Domain setup friction (apex, `.ae` registrars) | Prefer path A; verify DNS before going live; apex → `www` fallback                                                                                                    |
| Data stored outside the UAE (PDPL)             | DPA clause, privacy notices, retention and export/delete tooling; legal review; UAE option in Phase 3                                                                 |
| Orders scope creep (delivery zones, stock)     | Orders in Phase 3; request-based with manual confirmation                                                                                                             |

**Phase 0 results (2026-10-04):** every risk above that a spike covered has a result, evidence and decision in `docs/research/2026-10-04-P0-06-phase-0-findings.md` section 1, together with the risks found during Phase 0. No no-go; domain setup friction stays ⚠️ until the P0-04 live proofs.

## 30. Deferred Beyond Phase 2

- Order Requests (Phase 3)
- Design self-service for customers; hosted studio
- Live-linked templates or shared libraries that auto-update sites
- Free-form (Canva-style x/y) positioning and custom CSS
- Online payment processing
- Real-time availability and guaranteed booking; calendar sync
- Real-time inventory
- WhatsApp Business Cloud API and SMS
- Native mobile app (the portal is an installable web app). The separate marketplace product plans its own apps (`docs/plan/marketplace-plan.md`)
- Advanced CRM and accounting integrations
- Email hosting
- AI chatbot and AI page generation
- Public template marketplace
- Microservices

**Not planned:** separate codebases or deployments per customer.

## 31. Key Technical Principles

- **Sell first, then build.** Every phase ends with paying customers.
- **GitHub holds the look; Supabase holds the business data.**
- **Copy data, not code.** One engine renders every site.
- **Templates are copied, never linked.** Delivered designs never change because a template changed.
- **Owners edit data, not design.**
- **Publish immutable builds.** Every release is a write-once folder, and rollback is a pointer switch.
- **Version every section.** Old sections keep rendering; upgrades are explicit.
- **No servers to maintain.** Static sites, two small Workers, a static portal and managed Supabase.
- **English and Arabic from day one.** Logical CSS, shared layout, and missing Arabic hides content rather than showing English.
- **Isolation is enforced in the database.** Row-level security on every table, tested in CI.
- **Test visually in both directions.** Screenshots guard frozen sites and RTL.
- **Expand complexity only after real customer demand.**

---

## Appendix A: Facts to re-verify during Phase 0

Results from Phase 0 (2026-10-04; details in `docs/research/2026-10-04-P0-06-phase-0-findings.md` section 1.2):

| Item                                                                          | Why                                                                 | Phase 0 result                                                           |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Puck 0.23 RTL drag-and-drop and inline Arabic editing                         | RTL is undocumented; drag-and-drop was reworked in July–August 2026 | ✅ P0-01 (ADR-0010)                                                      |
| End-to-end time from an owner edit to the live site                           | Depends on build time and Actions queueing                          | ✅ P0-05: median 3 min 29 s, max 4 min 8 s                               |
| GitHub Actions minute usage with frequent owner edits                         | Not benchmarked                                                     | ⚠️ P0-05: ~800 of 2,000 free minutes typical, ~1,650 heavy (30 sites)    |
| Supabase RLS + 2FA (`aal2`) enforcement + storage policies                    | Core of data isolation                                              | ✅ P0-02 on the local stack; hosted run of the HTTP tests still to do    |
| Worker Custom Domains on customer zones; Worker as Cloudflare for SaaS origin | Core of the domain design                                           | ⚠️ P0-04: documented and supported; not yet proven on a real domain      |
| DeepL API free-tier limits                                                    | Not confirmed                                                       | ✅ API Free is discontinued; translate deferred (ADR-0015); see §8       |
| Turnstile free-plan hostname limit (10 vs 15)                                 | Sources disagree                                                    | ✅ 10 hostnames, 20 widgets per account (Free)                           |
| `.ae` registrar support for nameserver changes and apex forwarding            | Affects domain paths A and B                                        | ⚠️ P0-04: nameservers fine on paper; apex forwarding over HTTPS unproven |
| PDPL executive regulations status                                             | Sources disagree                                                    | ⚠️ Still disputed                                                        |
| Current Supabase, Cloudflare, Resend and GitHub plan limits                   | Pricing changes often                                               | ✅ P0-00 notes (re-check at the launch gate)                             |

## Appendix B: Key sources

- Research report: _Template website studio options_ (29 September 2026), with full citations
- Puck releases: https://github.com/puckeditor/puck/releases
- Puck data migration: https://puckeditor.com/docs/integrating-puck/data-migration
- Next.js static exports: https://nextjs.org/docs/app/guides/static-exports
- Supabase pricing: https://supabase.com/pricing
- Supabase regions: https://supabase.com/docs/guides/platform/regions
- Supabase row-level security: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase MFA: https://supabase.com/docs/guides/auth/auth-mfa
- Cloudflare Workers pricing: https://developers.cloudflare.com/workers/platform/pricing/
- Cloudflare KV pricing: https://developers.cloudflare.com/kv/platform/pricing/
- Cloudflare for SaaS plans: https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/plans/
- Cloudflare Turnstile server-side validation: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
- DeepL Arabic announcement: https://www.deepl.com/en/blog/deepl-welcomes-arabic
- Tailwind CSS 4.3: https://tailwindcss.com/blog/tailwindcss-v4-3
- next-intl: https://next-intl.dev/
- Google hreflang guidance: https://developers.google.com/search/docs/specialty/international/localized-versions
- Shopify theme updates: https://shopify.dev/themes/store/success/updates
- WordPress block deprecation: https://developer.wordpress.org/block-editor/reference-guides/block-api/block-deprecation/
