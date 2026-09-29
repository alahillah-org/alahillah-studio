# Backend / CMS / Data Layer Options for an Internal "Canva for Websites" Studio (as of 2026-09-29)

Scope: Payload CMS 3.x, Directus, Strapi 5, a custom Next.js + Postgres + Prisma/Drizzle + Zod + Better Auth build, and other options (Supabase, Keystatic/KeystoneJS, Sanity). Context: 1–2 devs, fewer than 30 customer sites, bilingual EN/AR, frozen template copies, section-based JSON editor (likely Puck), versioned publish and rollback, business owners limited to a requests inbox.

Date-quality note: most sources below are from 2025–2026. Where a fetched page gave an implausible or conflicting date, it is flagged inline.

---

## 1. License, maturity, maintenance status and latest version (2025–2026)

### Takeaway
Payload (MIT, very active, v3.90.x in Sept 2026, v4 in canary) and Strapi 5 (MIT core, v5.5x, very active) are both genuinely open source. Directus relicensed in 2026 to the source-available MSCL, which a tiny agency can use for free, but only with a registered grant, feature tiers and a license check that phones home. The custom stack's building blocks are healthy, but two of them had ownership changes in 2026 (Better Auth went to Vercel; Drizzle 1.0 is still a release candidate).

### Cited Findings
**Payload CMS**
- Figma announced on 17 June 2025 that the whole Payload team was joining Figma. There was no immediate change to the MIT-licensed repo or to self-hosting. — [Figma blog](https://www.figma.com/blog/payload-joins-figma/); [GitHub Discussion #12843](https://github.com/payloadcms/payload/discussions/12843)
- The maintainers said Payload would stay OSS ("Payload will remain OSS...This community is the lifeblood of this product") and would keep self-hosting. Figma-specific integrations will need Figma access. Community members raised concerns about features moving behind paywalls. — [GitHub Discussion #12843](https://github.com/payloadcms/payload/discussions/12843)
- Since the acquisition, new signups for Payload Cloud (managed hosting) are paused. Existing Cloud projects keep running. — [Lucky Media Payload review, Apr 2026](https://www.luckymedia.dev/insights/payload-cms); [Cosmic](https://www.cosmicjs.com/payload-alternative)
- Recent 3.x releases: v3.88.0 (11 Aug 2026), v3.89.0 (10 Sep 2026), v3.90.0/3.90.1 (18 Sep 2026), v3.90.2 (23 Sep 2026). — [Releasebot (aggregator)](https://releasebot.io/updates/payloadcms); [GitHub releases](https://github.com/payloadcms/payload/releases)
- Payload 4.0 is in pre-alpha canary (v4.0.0-canary.37 at the time of writing) and has no stable release date. Breaking changes include:
  - Local API `overrideAccess` defaults to `false`
  - Default relationship depth drops from 2 to 1
  - Versions are enabled by default for all collections
  - Admin UI redesigned; Sass dependency removed
  - Minimum Node ≥ 24.15, Next.js ≥ 16.2.6, TypeScript ≥ 6.0.3
  - Slate is no longer supported; Lexical moves to 0.50
  - Adds native folders/hierarchies/tags, DAM improvements, MCP, experimental TanStack Start support and an official codemod

  — [Build with Matija, "Payload 4.0 status"](https://www.buildwithmatija.com/blog/payload-4-0). Date caveat: the page is dated 27 May 2026 but cites v3.90.2 (a September 2026 release), so it has probably been updated since.
- Enterprise-only (paid) Payload features: Visual Editor (listed as "coming soon"), SSO, publishing/approval workflows, A/B variants, Enterprise AI and multiplayer editing. The OSS core includes access control, localization, hooks, versions and custom React components. — [Payload Enterprise page](https://payloadcms.com/enterprise)

**Directus**
- Timeline: community feedback on moving from BSL 1.1 to "MSCL" opened on 2 April 2026, and the official announcement came on 22 April 2026. v12 launched on 26 May 2026 with the new license. — [Directus blog "Evolving Our License"](https://directus.com/resources/directus-v12-license-change); [Contensu MSCL FAQ, verified 2026-08-19](https://contensu.com/directus-license)
- Date conflict: a fetch of the GitHub v12.0.0 release page returned "June 10, 2024". That is inconsistent with the 2026 license announcement and is almost certainly a parsing error. — [GitHub release v12.0.0](https://github.com/directus/directus/releases/tag/v12.0.0)
- License terms:
  - The license is "MSCL-1.0-GPL" (Monospace Sustainable Core License), derived from the Fair Core License.
  - Each version becomes GPLv3 after 4 years.
  - Organisations under $5M revenue **and** under 50 employees get the full platform free through an "Open Innovation Grant".
  - The only use restriction is building a product that directly competes with Directus.

  — [Directus announcement](https://directus.com/resources/directus-v12-license-change)
- Core-tier limits without a grant: 3 Studio seats, 50 collections, no SSO, no advanced RBAC filters, no custom LLMs, shorter revision history. — [Contensu](https://contensu.com/directus-license)
- Grant mechanics and seat rules:
  - The grant includes 5 activations and must be re-registered every year.
  - Instances check the license with a remote service every 6 hours by default.
  - Telemetry includes usage counts, DB size and API request counts.
  - Only Studio users (App or Admin access) count as seats; API-only end users do not.
  - If a client logs into Studio, the count is against the client's own revenue and headcount.

  — [Contensu](https://contensu.com/directus-license)
- Before v12, the BSL threshold was $5M revenue, with sponsorship from about $1,500/yr above it. — [DEV: Directus pricing 2026](https://dev.to/nayankyada/directus-pricing-2026-self-hosted-costs-cloud-tiers-license-thresholds-26pa)
- v12 features:
  - Native draft/publish: published items in versioned collections are locked, and changes go through draft versions
  - Item-less versions and a `version` query parameter
  - AI translations interface
  - Studio redesign
  - OAuth 2.1 for MCP
  - SSO login now requires a valid license

  — [GitHub release v12.0.0](https://github.com/directus/directus/releases/tag/v12.0.0)

**Strapi 5**
- The Community Edition is MIT, under an open-core model. — [Strapi LICENSE](https://github.com/strapi/strapi/blob/develop/LICENSE); [Strapi blog](https://strapi.io/blog/announcing-changes-to-the-strapi-enterprise-plans)
- Release pace:
  - v5.49.0–v5.52.2 shipped between 24 Jun and 26 Aug 2026; v4.26.2 was the final Strapi 4 release.
  - The redesigned Media Library went GA on 16 Sep 2026.
  - An MCP server can be extended by plugins.
  - No Strapi 6 has been announced.

  — [Strapi release roundup Jun–Aug 2026](https://strapi.io/blog/strapi-release-roundup-everything-that-changed-between-june-and-august-2026)
- Latest version: search snippets give v5.55.0, with the Media Library redesign becoming the default in 5.54.0. — [Strapi GitHub releases](https://github.com/strapi/strapi/releases) (via search snippet; not independently fetched)
- Self-hosted plans:
  - **Community (free):** i18n, RBAC, unlimited seats. No Content History, Releases, Live Preview, Review Workflows, SSO or audit logs.
  - **Growth ($45/mo, 3 seats included, +$15/seat):** adds Content History (14-day retention), Releases and Live Preview.
  - **Enterprise:** adds Review Workflows, SSO and audit logs.

  — [Strapi self-hosted pricing](https://strapi.io/pricing-self-hosted)

**Custom stack components**
- Drizzle ORM:
  - Latest stable is 0.45.3 (21 Sep 2026). v1.0 is only at release candidate (v1.0.0-rc.4, 27 Jun 2026); there is no stable 1.0.0.

    — [Drizzle GitHub releases](https://github.com/drizzle-team/drizzle-orm/releases)
  - Conflict: several blog comparisons claim "Drizzle v1 stable, mid-2025". — [PkgPulse](https://www.pkgpulse.com/guides/drizzle-orm-v1-vs-prisma-6-vs-kysely-2026)
  - Unverified: an aggregator snippet claims PlanetScale hired the Drizzle core team in March 2026; the Drizzle release notes do not mention it.
- Prisma: 7.10.0 is the latest stable, and Prisma 8 is at RC (v8.0.0-rc.13). 7.10 ships a `@prisma/prisma7` compatibility package so 7 and 8 can coexist. — [Prisma GitHub releases](https://github.com/prisma/prisma/releases). Date caveat: the fetch returned "2024" years, which is inconsistent with Prisma 7 existing. A search snippet says "Prisma 7.10 is the current stable line, while Prisma 8 is in release candidate as of September 2026". — [PkgPulse](https://www.pkgpulse.com/guides/prisma-vs-drizzle-2026)
- Better Auth: Auth.js (NextAuth) moved to the Better Auth team on 22 Sep 2025 and is now in maintenance mode. New projects are advised to use Better Auth. — [Better Auth blog](https://better-auth.com/blog/authjs-joins-better-auth); [Auth.js migration guide](https://authjs.dev/getting-started/migrate-to-better-auth)
- Vercel announced it was acquiring Better Auth on 7 July 2026. At that point the library had more than 4.7M weekly npm downloads. It stays MIT and keeps its name, and the founding team continues to lead it. — [Vercel blog](https://vercel.com/blog/vercel-acquires-better-auth); [The New Stack](https://thenewstack.io/vercel-acquires-better-auth/)

**Other options**
- Sanity: the Studio is an open-source React SPA and can be self-hosted. The Content Lake (the data store) cannot be self-hosted, even for enterprise customers. — [Sanity answers](https://www.sanity.io/answers/is-it-possible-to-self-host-the-content-lake); [Sanity Studio deployment docs](https://www.sanity.io/docs/studio/deployment)
- Keystatic (Thinkmill): has no database. Content lives in Markdown/YAML/JSON on the filesystem or in GitHub. Issues were still being opened and handled in August 2026. — [Keystatic GitHub](https://github.com/thinkmill/keystatic)
- Supabase: self-hostable Postgres platform. Multi-tenant isolation relies on Postgres Row Level Security, and any table without RLS is publicly accessible through its auto-generated API. — [Supabase RLS docs](https://supabase.com/docs/guides/database/postgres/row-level-security); [DesignRevision 2026](https://designrevision.com/blog/supabase-row-level-security)

### Inferences
- For a small UAE agency, all four main options are legally usable at zero license cost. Directus is the only one that needs a registration and renewal process and a license server reachable every 6 hours. That is an operational dependency that MIT options do not have.
- Payload's risk is strategic rather than legal. MIT cannot be revoked, but Figma controls the roadmap, Cloud signups are paused, and the premium visual-editing and workflow features are paid. The agency should not depend on Payload's enterprise Visual Editor. Using Puck (MIT) for page editing avoids that.
- Payload 4 is coming, with a Node 24 / Next 16.2 / TypeScript 6 floor and security-relevant default changes. A project starting now on 3.x should plan one major migration within 12–24 months. The official codemod reduces the effort.

### Gaps
- No primary source for Payload 4 GA timing; only a canary number.
- The exact latest Strapi version (5.55.0) comes from a search snippet, not a fetched page.
- The PlanetScale–Drizzle hiring claim is unverified.
- Directus's current latest 12.x patch version was not checked.

---

## 2. Data modeling: Site, Template, Page, Theme, Modules, Services, Products, Categories, Media, Requests, PublishedVersion

### Takeaway
Payload maps most naturally. Make each Site and each Template a "tenant" through the official multi-tenant plugin, and scope every content collection by a `tenant` field. Pages store the Puck JSON in a `json` field (backed by `jsonb` in Postgres). A custom Drizzle/Prisma schema gives the same shape with full SQL control but no admin UI. Directus and Strapi can model it too, but as separate services with UI- or file-defined schemas.

### Cited Findings
- **Payload multi-tenant plugin:**
  - Adds a `tenant` field to the collections you list. You define the Tenants collection yourself; Payload does not prescribe its schema.
  - Users get a `tenants` array field (`tenantsArrayField`).
  - `userHasAccessToAllTenants` exempts super-admins.
  - `isGlobal: true` makes a collection one-document-per-tenant, which suits Theme/Settings.
  - The admin gets a tenant selector that filters list views and relationship pickers.
  - Deleting a tenant cleans up its documents by default (`cleanupAfterTenantDelete`).

  — [Payload multi-tenant plugin docs](https://payloadcms.com/docs/plugins/multi-tenant)
- **Payload Postgres adapter** (`@payloadcms/db-postgres`):
  - Built on Drizzle and node-postgres.
  - Uses `db push` in dev and `migrate:create` migrations in production.
  - Raw Drizzle is available at `payload.db.drizzle`, and `beforeSchemaInit`/`afterSchemaInit` hooks can extend the schema.
  - Localized fields go in `_locales` tables.
  - The `blocksAsJSON` option stores blocks as JSON columns for performance.
  - Supports read replicas.

  — [Payload Postgres docs](https://payloadcms.com/docs/database/postgres)
- **Payload S3 storage adapter** (`@payloadcms/storage-s3`):
  - Works with S3-compatible endpoints via `endpoint` and `forcePathStyle` (the example given is Cloudflare R2).
  - Supports `clientUploads` for direct browser uploads and `signedDownloads` for presigned URLs.
  - Can be configured per collection with different prefixes.

  — [Payload storage adapters docs](https://payloadcms.com/docs/upload/storage-adapters)
- **Directus v12:** content versions and a draft/publish lock on versioned collections; translations through a translations interface. — [GitHub release v12.0.0](https://github.com/directus/directus/releases/tag/v12.0.0)
- **Strapi 5:** i18n can be configured per content type and per field, through the Document Service API with a `locale` parameter. — [Strapi i18n docs](https://docs.strapi.io/cms/features/internationalization)

### Inferences
**Proposed Payload model**
- `tenants` (Site) with fields:
  - `kind: 'site' | 'template'`
  - `status: draft | demo | approved | live`
  - `sourceTemplate` (relationship, provenance only)
  - `domains[]`, `enabledModules` (checkbox group or array of flags), `defaultLocale`, `demoToken`

  Templates are just tenants with `kind='template'`. That makes "Use template" and "Save as template" the same operation (copy tenant A into new tenant B) with a different `kind`.
- `pages`: `slug` (localized), `title` (localized), `seo` group (localized), `tree` (`json`, the Puck data), `order`/`parent`. Tenant-scoped, with versions and drafts.
- `site-settings` / `theme`: `isGlobal: true` under the multi-tenant plugin, holding tokens (colors, fonts, radius), header/footer config and a JSON theme blob.
- `services`, `products`, `product-categories`: tenant-scoped, with localized name/description, a `price` (display only) and media relationships.
- `media`: an upload collection on S3, tenant-scoped, with localized `alt` text.
- `requests`: one collection with a `type: order | booking | enquiry` discriminator, a `payload` JSON field (validated by Zod in a hook), and status, assignee, notes and timestamps. Tenant-scoped, with no versions. Created through a public endpoint.
- `site-releases` (PublishedVersion): tenant-scoped, with `number`, `snapshot` (`json`: fully resolved pages + theme + modules + catalog for both locales), `createdBy`, `approvedBy`, `approvedAt` and `notes`. Access is set to `update: () => false, delete: () => false` so records are append-only. `tenants.liveReleaseId` points at the active release.

**Custom Drizzle/Prisma model:** the same tables, with `site_id` foreign keys, `jsonb` for page trees and snapshots, and Zod schemas shared by the editor and the API. Localization would be either `jsonb {en, ar}` columns or a `*_translations` table.

**Puck tree and localization:** decide early whether the tree is non-localized (one structure, with `{en, ar}` strings inside each component's props) or localized (`localized: true` on the json field, giving two independent trees). A single structure with bilingual props keeps the EN and AR layouts in sync, which suits a mirrored RTL site. Localized trees allow divergent layouts but double the editing work.

### Gaps
- No verified community example of the Payload multi-tenant plugin combined with `isGlobal` theme collections and payload-puck in the same project.
- Directus and Strapi modeling of a per-site JSON tree was not checked hands-on.

---

## 3. "Clone site from template": built-in duplicate vs transactional deep copy

### Takeaway
None of the options deep-copies a whole site (many documents plus relations plus media) out of the box. Payload's built-in duplicate works per document. In every option you write a clone service that copies each tenant-scoped collection in a single database transaction and remaps IDs. Payload's Local API plus transactions makes this reasonably clean. A custom SQL/Drizzle implementation is the most direct.

### Cited Findings
- **Payload duplicate:**
  - The Local API has no dedicated deep "duplicate" operation. `create` accepts `duplicateFromID` to duplicate one document.
  - The docs do not describe how relationships and uploads are handled during duplication.

  — [Payload Local API docs](https://payloadcms.com/docs/local-api/overview)
  - A field can set `disableDuplicate`, in which case the field's default is applied when duplicating. — [Payload fields docs (search snippet)](https://payloadcms.com/docs/fields/overview)
  - There is a reported bug where duplicating a document publishes all available locales (date and status not verified). — [GitHub issue #11373](https://github.com/payloadcms/payload/issues/11373)
- **Payload transactions:**
  - Postgres adapter operations use transactions automatically.
  - Passing the same `req` to every Local API call (`payload.create({ req, ... })`) shares one transaction through `req.transactionID`.
  - Manual control is available via `payload.db.beginTransaction()`, `commitTransaction(id)` and `rollbackTransaction(id)`.
  - Caveat: async hooks that are not awaited but use the same `req` can fail silently after an OK response.

  — [Payload transactions docs](https://payloadcms.com/docs/database/transactions)
- Local API calls skip access control by default (`overrideAccess` defaults to `true` in v3). — [Payload Local API docs](https://payloadcms.com/docs/local-api/overview). In Payload 4 this default flips to `false`. — [Build with Matija](https://www.buildwithmatija.com/blog/payload-4-0)
- Raw Drizzle access (`payload.db.drizzle`) is available for bulk SQL. — [Payload Postgres docs](https://payloadcms.com/docs/database/postgres)

### Inferences
**Payload clone algorithm** (runs as a server action or custom endpoint, or as a Jobs Queue task for larger sites):
1. Begin a transaction.
2. Create a new tenant (`kind='site'`, `sourceTemplate=templateId`).
3. For each tenant-scoped collection, in dependency order (media → categories → products/services → pages → theme global), `find` all documents in the template tenant with `locale: 'all'` and `draft: false`. Strip `id`, `createdAt` and `updatedAt`, set `tenant=newId`, and `create` them with the same `req`. Build an `oldId → newId` map per collection.
4. Rewrite relationship IDs in documents, including IDs embedded inside the Puck JSON (for example media IDs and product references in section props), using the map.
5. Commit.

Because it copies locale `'all'` data, both EN and AR copy in one pass. The copy is "frozen" because nothing links back except the `sourceTemplate` provenance field.

**Media:** the Payload S3 adapter binds a stored file to an upload document. The safest choices are:
- (a) copy the S3 objects (S3 CopyObject) into the new tenant's prefix, or
- (b) keep one shared, read-only "stock media" collection that templates and sites reference and that is never deleted.

Pointing two upload docs at the same S3 key risks one delete removing the file for both. This is inferred from how adapters manage files and was not verified in the docs.

**Save as template:** the same routine with `kind='template'`.

**Custom stack:** a single `db.transaction(async tx => ...)` in Drizzle or `prisma.$transaction` doing `INSERT ... SELECT` with ID remapping (or client-side UUIDs generated up front). This is simpler and faster than going through CMS hooks, and it is easy to unit-test.

**Directus/Strapi:** the same pattern through their SDKs or services inside a custom endpoint or extension. Their transactional guarantees across many API calls are weaker unless the copy is done inside a server-side extension using their DB layer. This is inferred and was not verified.

### Gaps
- Whether Directus's "Save as copy" or Strapi 5's clone feature handles relations or components deeply was not verified.
- No published Payload "clone tenant" plugin or example was found.

---

## 4. Localization: field-level EN/AR, RTL admin UI, fallback

### Takeaway
Payload has the strongest built-in EN/AR story:
- field-level `localized: true`
- per-locale `rtl: true`
- configurable fallback
- an Arabic admin UI that sets `dir="rtl"`

Strapi's i18n is free and per field, but its fallback and RTL editor behaviour were not documented in the fetched page. Directus v12 adds AI translations. In a custom build, you design all of this yourself.

### Cited Findings
- **Payload `localization` config:**
  - `locales` accepts objects with `code`, `label`, `rtl` (right-to-left, "useful for Arabic") and a per-locale `fallbackLocale`.
  - `defaultLocale` is required; `fallback` defaults to true.
  - Adding `localized: true` to a field is enough; arrays and blocks get localized sets of nested fields.
  - Converting existing fields to localized loses data unless migrated.
  - `filterAvailableLocales` restricts locales per user or tenant.
  - Experimental `localizeStatus` gives per-locale publish status.
  - Queries take `?locale=` or `locale: 'all'`.

  — [Payload localization docs](https://payloadcms.com/docs/configuration/localization)
- **Payload admin UI:** translated into 30+ languages. Arabic ships in core via `@payloadcms/translations` and `i18n.supportedLanguages`. A real project shows Arabic setting `dir="rtl"` on the admin panel. — [Payload i18n docs](https://payloadcms.com/docs/configuration/i18n); [example PR](https://github.com/diax7/b7r-sa-website/pull/37)
- There is an open-issue report about RTL support for some dashboard elements; its current status and date were not verified. — [GitHub issue #11162](https://github.com/payloadcms/payload/issues/11162)
- **Strapi 5:**
  - Localization is enabled per content type and per field.
  - Each locale is published separately ("content for the locale you are currently working on").
  - The fetched docs do not mention automatic fallback or RTL editor support.

  — [Strapi i18n docs](https://docs.strapi.io/cms/features/internationalization)
- **Directus v12:** a new AI-powered translations interface with glossary and style guides. — [GitHub release v12.0.0](https://github.com/directus/directus/releases/tag/v12.0.0)
- **payload-puck:** the documentation does not mention localization or i18n. — [payload-puck docs](https://delmaredigital.github.io/payload-puck/)

### Inferences
- Staff can run the Payload admin in English or Arabic per person, and the Arabic content fields render RTL through `rtl: true` on the `ar` locale.
- Inside a custom Puck editor view, RTL must be handled by the Puck components themselves, for example with `dir` on the canvas wrapper and logical CSS properties. Payload's locale `rtl` flag only affects Payload's native fields.
- Payload's `fallback: true` means an untranslated AR field silently shows EN. That is useful for demos, but a pre-publish "missing AR" validation is advisable.

### Gaps
- Strapi's fallback behaviour and admin RTL/Arabic support were not confirmed.
- Directus Studio's Arabic RTL support was not checked.
- How payload-puck behaves with a localized `puckData` field has not been tested or documented.

---

## 5. Versioning: drafts, history, restore, immutable publish snapshots and rollback

### Takeaway
Payload's OSS versions, drafts and autosave give per-document history and restore for free. Strapi gates Content History and Releases behind the paid Growth plan. Directus v12 has native draft/publish. The requirement here, though, is a site-level versioned publish of many documents with rollback. That is best built as an app-level immutable `site-releases` snapshot, whichever backend is chosen.

### Cited Findings
- **Payload versions:**
  - Each change is stored in a `_<slug>_versions` table with the full document state plus metadata.
  - `maxPerDoc` defaults to 100 (0 means unlimited).
  - Three modes: versions only, versions plus drafts, and versions plus drafts plus autosave.
  - Find, find-by-ID and restore operations exist in REST, GraphQL and the Local API.
  - The `readVersions` access function controls who can see history.
  - Scheduled publishing is supported.

  — [Payload versions docs](https://payloadcms.com/docs/versions/overview)
- **Payload 4:** versions become enabled by default for all collections. — [Build with Matija](https://www.buildwithmatija.com/blog/payload-4-0)
- **payload-puck:** uses Payload's native drafts (Save, Publish, Unpublish) and supports version restore through its API routes. — [payload-puck docs](https://delmaredigital.github.io/payload-puck/); [README](https://github.com/delmaredigital/payload-puck/blob/main/README.md)
- **Payload Live Preview (OSS):**
  - Loads the frontend in an iframe and sends changes via `postMessage`, with a URL function that can depend on tenant and locale, plus breakpoints.
  - The separate Visual Editor is listed as Enterprise.

  — [Payload Live Preview docs](https://payloadcms.com/docs/live-preview/overview); [Payload Enterprise](https://payloadcms.com/enterprise)
- **Strapi:** Content History (14-day retention) and Releases need the Growth plan ($45/mo). Review Workflows need Enterprise. — [Strapi pricing](https://strapi.io/pricing-self-hosted)
- **Directus v12:** published items in versioned collections are locked, edits go through draft versions, and there is a "Publish without Review" action. — [GitHub release v12.0.0](https://github.com/directus/directus/releases/tag/v12.0.0)
- **Directus Core tier:** revision history is shorter than in paid tiers. — [Contensu](https://contensu.com/directus-license)

### Inferences
**Recommended pattern (any backend):**
- Per-document drafts cover day-to-day editing.
- "Demo link": render the draft state behind a signed `demoToken` URL. Payload's draft querying (`draft: true`) or Live Preview can drive this.
- "Publish v N": after customer approval, a job resolves every page, the theme, the enabled modules and the catalog data for both locales into one JSON `snapshot`. It stores that as an immutable `site-releases` row (access `update`/`delete` return false; optionally a Postgres trigger rejects UPDATE) and sets `tenants.liveReleaseId`.
- The public renderer reads only the snapshot for the live domain, cached with ISR or tags.
- Rollback means repointing `liveReleaseId` to an earlier release and revalidating. It is O(1) and never mutates history.

**Why not per-document versions alone?** Payload's per-document versions are pruned by `maxPerDoc` and are not atomic across documents. They are good for undoing edits, not for a guaranteed site-level rollback.

**Media:** media referenced by a release must not be hard-deleted while any release references it. Use a soft delete or a reference check.

### Gaps
- No documentation was found on whether Payload version restore can be scoped to a whole tenant.
- Directus v12 version semantics across related items were not verified.

---

## 6. Access control: staff roles vs business-owner accounts limited to their own site's requests

### Takeaway
Payload's function-based access control combined with the multi-tenant plugin cleanly supports "staff see everything, owners see only `requests` where `tenant ∈ user.tenants`". Directus gets row-level scoping from permission filters, but its "advanced RBAC filters" are outside the free Core tier unless the agency holds the Innovation Grant. A custom build can enforce this in the service layer and optionally with Postgres RLS.

### Cited Findings
- **Payload multi-tenant plugin:**
  - Checks that users belong to the target tenant on create, update, draft and autosave (via `beforeValidate`).
  - Filters list views and relationship dropdowns by the selected tenant.
  - Exempts super-admins through `userHasAccessToAllTenants`.

  — [Payload multi-tenant docs](https://payloadcms.com/docs/plugins/multi-tenant)
- **Payload OSS core:** includes field- and document-level access control. The Lucky Media review rates it "powerful ... suitable for complex multi-tenant setups". — [Payload Enterprise page](https://payloadcms.com/enterprise); [Lucky Media](https://www.luckymedia.dev/insights/payload-cms)
- **Payload Local API:** skips access control unless `overrideAccess: false` and a `user` are passed (v3 default). — [Payload Local API docs](https://payloadcms.com/docs/local-api/overview)
- **Directus seats and RBAC:**
  - Only Studio users count as seats; API-only users do not.
  - If the client logs into Studio, the count is against the client's own revenue and headcount.
  - The Core tier excludes advanced RBAC filters.

  — [Contensu](https://contensu.com/directus-license)
- **Strapi Community:** admin RBAC is included. SSO and audit logs are Enterprise-only. — [Strapi pricing](https://strapi.io/pricing-self-hosted)
- **Better Auth** (MIT, Vercel-owned since July 2026) is the recommended auth library for new Next.js projects; Auth.js is in maintenance. — [Better Auth blog](https://better-auth.com/blog/authjs-joins-better-auth); [Vercel blog](https://vercel.com/blog/vercel-acquires-better-auth)
- **Supabase:** isolation relies on RLS policies. A long-lived service JWT bypasses RLS, and tables without RLS are publicly exposed through the API. — [Supabase RLS docs](https://supabase.com/docs/guides/database/postgres/row-level-security); [DesignRevision](https://designrevision.com/blog/supabase-row-level-security)

### Inferences
**Payload setup:** use one `users` auth collection with `role: 'admin' | 'staff' | 'owner'`.
- **Staff:** `userHasAccessToAllTenants` returns true for admin and staff.
- **Owners:** the `tenants` array holds their single site. Access rules:
  - `requests.read/update`: `{ tenant: { in: user.tenants } }`
  - All other collections: `() => false` for owners
  - `requests.delete`: false for owners, so they archive instead

**Owner inbox UI.** Two ways to build it:
- (a) Let owners into the Payload admin but hide every collection except Requests using `admin.hidden: ({ user }) => user.role === 'owner'`, and set `admin.components.views.dashboard` to a custom inbox view.
- (b) Preferred for UX and Arabic polish: build a small `/inbox` route in the same Next.js app that calls the Local API with `overrideAccess: false, user`. Block owners from `/admin` via the `access.admin` function on the users collection.

**Custom stack:** Better Auth with an organization/role model, a `site_members(user_id, site_id, role)` table, and all queries going through a repository layer that injects `site_id`. Optionally add Postgres RLS with `SET app.site_id` as a second line of defence.

**Directus:** because the agency is under $5M and under 50 staff, the Innovation Grant unlocks the full RBAC. Owners should use a custom frontend (API-only) rather than Studio, so they do not count as seats. Otherwise the agency's seat and threshold picture changes.

### Gaps
- Directus's "advanced RBAC filters" were not checked to confirm they are exactly the `$CURRENT_USER`-style item filters needed here.
- Payload's `access.admin` exact semantics in v3.90 were not re-verified.

---

## 7. Storing a Puck/editor JSON tree and hosting a custom editor view inside the CMS admin

### Takeaway
Payload is the only option with a maintained, open-source Puck integration: `@delmaredigital/payload-puck` (MIT, v0.9.1, Sept 2026). It stores the tree in a `puckData` json field, uses Payload drafts, and registers the editor as an admin view. Payload's custom views API can host a full-screen editor as a document tab. Everywhere else, you embed Puck in your own Next.js route and save JSON through the API.

### Cited Findings
- **`@delmaredigital/payload-puck`:**
  - Pages live in a `pages` collection with a `puckData` JSON field.
  - Requires Payload ≥ 3.69.0, `@puckeditor/core` ≥ 0.23.0 and Node ≥ 20.9.
  - MIT license; current version 0.9.1 (Sept 2026).
  - Recent releases included access-control and collection-permission security fixes.
  - Since 0.8.0 it requires a manual Tailwind CLI CSS build.

  — [payload-puck README](https://github.com/delmaredigital/payload-puck/blob/main/README.md)
- **payload-puck features:**
  - "Edit with Puck" buttons, with API endpoints and admin views registered automatically
  - Cherry-picking built-in components or extending the config with `extendConfig()`
  - Server-safe `PageRenderer`
  - Hybrid mode (`getPuckFields()`, `HybridPageRenderer`) that coexists with legacy Payload blocks
  - Page-tree integration via `@delmaredigital/payload-page-tree`
  - ThemeProvider theming

  Localization is not documented, and multi-tenancy appears only in a `previewUrl` example.

  — [payload-puck docs](https://delmaredigital.github.io/payload-puck/)
- A separate proof of concept of Payload + Puck exists. — [Copystrike/puckload-poc](https://github.com/Copystrike/puckload-poc)
- **Payload custom views:**
  - Root views go under `admin.components.views` (for example `dashboard` or custom keys with a `path`).
  - Collection views under `admin.components.views.edit` can replace or add document views and tabs.
  - Views are React Server Components that receive `initPageResult`, `params`, `i18n` and similar props.
  - A page builder can be hosted as a document view tab.

  — [Payload custom views docs](https://payloadcms.com/docs/custom-components/custom-views)
- **Payload blocks in Postgres:** by default they are stored relationally in per-block tables; `blocksAsJSON` stores them as JSON. — [Payload Postgres docs](https://payloadcms.com/docs/database/postgres)

### Inferences
- **Recommendation:** store the Puck tree in a plain `json` field (jsonb) rather than modelling sections as Payload `blocks`. It avoids a table per block type, keeps the Template → Site copy a single JSON copy, and keeps the editor independent of the CMS.
- **Validation:** validate the tree with Zod in a Payload `beforeValidate` hook, using the same schemas the Puck component config uses. This keeps the prior Zod investment.
- **Plugin vs own view:** payload-puck is a young, single-vendor, pre-1.0 plugin. Use it as a reference or starting point, or vendor it. Alternatively, build your own Payload document view that mounts `<Puck>` (roughly 1–3 days) so you control localization, bilingual props and multi-tenant rules.
- **Strapi/Directus:** both can store JSON (Strapi's JSON field; Directus's json type). Hosting a full React page builder inside their admin is possible via extensions (Directus: Vue-based app extensions; Strapi: React admin plugins), but you would effectively maintain a second app. Hosting Puck in the Next.js app and saving over the API is more practical. This is inferred; their extension APIs were not fetched.

### Gaps
- No verification that payload-puck works with the multi-tenant plugin's tenant field and access rules, or with `localized` JSON.
- No information on payload-puck maintainer count or adoption numbers.

---

## 8. Background jobs: publishing, image processing, notifications

### Takeaway
Payload ships a Postgres-backed Jobs Queue (tasks, workflows, retries, cron schedules) that can run inside the Next.js process or as a separate CLI worker, with no Redis required. A custom stack would add pg-boss, Graphile Worker or similar. Strapi and Directus have their own mechanisms (Strapi cron; Directus Flows), which were not deeply verified here.

### Cited Findings
- **Payload Jobs Queue:**
  - Concepts: tasks (`slug` + `handler`), workflows (ordered tasks with retries), named queues, and cron schedules with `waitUntil`.
  - Jobs persist in a hidden `payload-jobs` collection (in Postgres).
  - Ways to run it:
    - `autoRun` cron inside the server process (for dedicated servers)
    - bin scripts `payload jobs:run` and `jobs:handle-schedules` (for a separate worker)
    - HTTP endpoints `/api/payload-jobs/run` for serverless
  - Pitfalls: `autoRun` on serverless, and double scheduling.

  — [Payload Jobs Queue docs](https://payloadcms.com/docs/jobs-queue/overview)
- Payload upload collections can use S3 with client uploads and signed downloads. — [Payload storage adapters](https://payloadcms.com/docs/upload/storage-adapters)
- Strapi 2026 fixed atomic file replacement across S3/Cloudinary and supports dynamic S3 credential refresh. — [Strapi release roundup](https://strapi.io/blog/strapi-release-roundup-everything-that-changed-between-june-and-august-2026)

### Inferences
**Payload job design:**
- `cloneSite` workflow: copy docs, then copy S3 objects, then notify staff.
- `buildRelease` task: snapshot, then revalidate tags or paths, then ping the domain health check.
- `notifyNewRequest` task: email the owner and staff, optionally over WhatsApp or SMS via a provider.
- `imageDerivatives`: Payload's upload `imageSizes` uses sharp, which is standard in Payload. Not re-verified in this pass.

**Hosting:** on a single VPS or container host (Coolify, Dokploy, Railway, Fly, etc.), use `autoRun` in the Next.js process or run a second container with `payload jobs:run`. On Vercel, drive the endpoints from Vercel Cron.

### Gaps
- Directus Flows and Strapi cron/lifecycle capabilities were not fetched in this pass.
- Payload's `imageSizes`/sharp behaviour was not re-verified for 3.90.

---

## 9. Effort estimate (1–2 devs), lock-in risk and hosting footprint

### Takeaway
Payload gives the smallest footprint (one Next.js app plus Postgres plus S3) and the least custom admin work. The admin screens for sites, templates, catalog, media, users and roles, versions and localization come for free, leaving the Puck editor view, clone service, release snapshots and owner inbox to build. A custom stack gives maximum control but adds weeks of admin and CRUD work. Directus and Strapi add a second service and a second tech idiom, and Directus adds license-server coupling.

### Cited Findings
- Payload review (Apr 2026, 3.5/5):
  - **Strengths:** TypeScript-first schema; deepest Next.js integration; self-hosted with no per-seat pricing; powerful access control.
  - **Weaknesses:**
    - The admin UX is developer-oriented and needs customization before non-technical editors can work independently (rated 2/5).
    - No simultaneous editing (document locking).
    - No environment branching.
    - Self-hosters must set up their own CDN.

  — [Lucky Media](https://www.luckymedia.dev/insights/payload-cms)
- Payload 4 requirements (Node 24, Next 16.2.6, TypeScript 6) and breaking defaults mean a migration within the planning window; an official codemod is planned. — [Build with Matija](https://www.buildwithmatija.com/blog/payload-4-0)
- Payload Cloud signups are paused, so self-hosting is the realistic path. — [Lucky Media](https://www.luckymedia.dev/insights/payload-cms)
- Directus: a license check every 6 hours, annual grant renewal and telemetry. — [Contensu](https://contensu.com/directus-license)
- Strapi: its best workflow features (history, releases, live preview) are $45/mo or more; Review Workflows need Enterprise. — [Strapi pricing](https://strapi.io/pricing-self-hosted)
- Sanity's content store cannot be self-hosted, which fails the self-hosted constraint. — [Sanity answers](https://www.sanity.io/answers/is-it-possible-to-self-host-the-content-lake)

### Inferences
**Effort estimates (rough, 1–2 devs; not sourced, based on the feature lists above):**

| Option | Foundation (models, auth, roles, admin CRUD, media, i18n, versions) | Studio-specific (Puck view, clone, releases/rollback, demo links, owner inbox, domains) | Total to MVP | Footprint |
|---|---|---|---|---|
| Payload 3.x (+ multi-tenant, S3, Jobs) | ~1–2 wks (mostly config) | ~4–6 wks | ~6–8 wks | 1 Next.js app (+ optional worker) + Postgres + S3 |
| Custom (Next.js + Drizzle/Prisma + Zod + Better Auth + UI kit) | ~4–6 wks (lists, forms, media library, roles, history, locale UI) | ~4–6 wks | ~9–12 wks | 1 Next.js app + Postgres + S3 + job lib (pg-boss/Graphile) |
| Directus 12 + Next.js | ~1–2 wks (Studio data model) | ~5–7 wks (Puck in Next.js, clone via extension/SDK, snapshots) | ~7–9 wks | Directus container + Next.js app + Postgres + S3 (+ license check) |
| Strapi 5 + Next.js | ~1–2 wks | ~5–7 wks (+ $ for history/releases/preview, or build your own) | ~7–9 wks | Strapi server + Next.js app + Postgres + S3 |

**Lock-in:**
- **Payload:**
  - Data sits in your own Postgres, and raw Drizzle access is available.
  - Snapshots and Puck trees are plain JSON, portable to a custom backend later.
  - Real coupling is to Payload's config, hooks and admin and to Next.js versions.
  - Strategic risk is Figma's priorities, mitigated by MIT and the ability to fork.
- **Custom:** lowest lock-in, highest maintenance.
- **Directus:** a license and platform dependency, and schema in Directus system tables.
- **Strapi:** paid features you would otherwise need, and a separate Koa-based server.

**Supabase:** could replace the custom stack's DB, auth and storage, but its RLS-centric model and self-host footprint add complexity without giving a content-editing admin. It is not a better fit than Payload for an editor-heavy internal tool.

**Keystatic:** git/filesystem-based with no DB. Poor fit for a transactional requests inbox and for 30 independent sites cloned at runtime.

### Gaps
- No independent, sourced effort benchmarks exist for these stacks; the table is judgement.
- Payload multi-tenant plugin performance with around 30 tenants was not measured (expected to be fine at this scale).
- Directus/Strapi self-host container requirements (for example Redis for Directus caching) were not verified.
- KeystoneJS 6's 2026 maintenance status was not confirmed; search results mainly referenced legacy Keystone 5's maintenance mode.

---

## 10. Verdict for this context

### Takeaway
Pick Payload 3.x (latest 3.90.x), self-hosted with Postgres and S3, using:
- the official multi-tenant plugin, with Site = Template = tenant
- field-level EN/AR localization with `rtl: true`
- a Puck tree in a `json` field, validated by Zod, edited in a Payload custom document view (payload-puck as a reference or starting point)
- a custom transactional `cloneTenant` service
- an app-level immutable `site-releases` snapshot table for publish and rollback
- the Payload Jobs Queue
- an owner inbox as a small Next.js route on the Local API with `overrideAccess: false`

The fallback is a custom Drizzle/Prisma + Better Auth stack if the team distrusts Payload's Figma-era roadmap. Keep the page tree and snapshots as plain JSON so that migration stays feasible.

### Cited Findings
- **Payload strengths:**
  - MIT, and the maintainers say it stays OSS. — [GitHub #12843](https://github.com/payloadcms/payload/discussions/12843)
  - Actively released (v3.90.2, 23 Sep 2026). — [Releasebot](https://releasebot.io/updates/payloadcms)
  - Built-in multi-tenant scoping. — [docs](https://payloadcms.com/docs/plugins/multi-tenant)
  - Localization with RTL. — [docs](https://payloadcms.com/docs/configuration/localization)
  - Versions and drafts. — [docs](https://payloadcms.com/docs/versions/overview)
  - Transactions via a shared `req`. — [docs](https://payloadcms.com/docs/database/transactions)
  - Jobs queue in Postgres. — [docs](https://payloadcms.com/docs/jobs-queue/overview)
  - S3-compatible storage. — [docs](https://payloadcms.com/docs/upload/storage-adapters)
  - Custom admin views. — [docs](https://payloadcms.com/docs/custom-components/custom-views)
  - An existing MIT Puck plugin. — [payload-puck](https://github.com/delmaredigital/payload-puck/blob/main/README.md)
- **Payload risks:**
  - The Visual Editor and publishing workflows are paid. — [Payload Enterprise](https://payloadcms.com/enterprise)
  - Cloud signups are paused. — [Lucky Media](https://www.luckymedia.dev/insights/payload-cms)
  - Payload 4 breaking changes. — [Build with Matija](https://www.buildwithmatija.com/blog/payload-4-0)
- **Directus:** the MSCL license, license phone-home and Core-tier limits make it a weaker fit than MIT options for a long-lived internal tool. — [Contensu](https://contensu.com/directus-license); [Directus](https://directus.com/resources/directus-v12-license-change)
- **Strapi:** versioning features are paid. — [Strapi pricing](https://strapi.io/pricing-self-hosted)

### Inferences
- **Why Payload over custom:**
  - The agency's differentiators are the clone, release and editor workflows, not CRUD admin.
  - Payload removes an estimated 3–5 weeks of admin, media, role, localization and history UI work, and runs in the same Next.js app and repo the team already prefers.
  - Prisma is replaced by Payload's Drizzle-based adapter. Zod stays for Puck props and request payloads.
- **Hedge against Payload/Figma risk:**
  - Keep business-critical data in portable JSON: Puck trees, release snapshots, and request payloads validated by Zod.
  - Isolate clone and release logic in plain TypeScript services that call a thin repository interface. That way, moving to raw Drizzle (`payload.db.drizzle`) or a custom backend later does not mean rewriting the workflows.
- **Pin versions and prepare for Payload 4 from day one:**
  - Pin Payload 3.x.
  - Always pass `overrideAccess: false` plus `user` on user-facing Local API calls, which matches the v4 default.
  - Explicitly set `versions` per collection.
  - Target Node 24 and Next 16 so the v4 upgrade is small.
- **When custom wins instead:** if staff editing will happen almost entirely inside the Puck canvas and a few bespoke screens (sites list, template gallery, requests), Payload's admin adds less value. In that case a custom Next.js + Drizzle (0.45 stable; 1.0 still RC) + Better Auth + shadcn/ui stack becomes competitive. Its main cost is building the media library and the version-history UI.

### Gaps
- No hands-on validation of payload-puck with multi-tenant plus localization.
- No independent source for effort numbers.
- No verified statement from Figma or Payload after mid-2025 on long-term licensing beyond the June 2025 commitments.
