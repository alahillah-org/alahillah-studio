# Copy data, freeze builds, patch one engine

As of 29 September 2026, the best-supported path for this agency is to build its own studio around an embeddable, MIT-licensed section editor, not to fork a full builder or run WordPress Multisite. The recommended core is **Puck 0.23 for the editor, Payload 3.90 on PostgreSQL for templates, catalog, media and staff admin, and a hybrid publisher that turns every approved version into an immutable static build for each customer domain**. In that design "Use template" and "Save as template" are transactional deep copies of a JSON document plus catalog rows and media metadata. Code is never copied, and rollback is a pointer flip to an earlier build. The static step carries most of the security value. Next.js shipped five security release events between December 2025 and 22 September 2026, including four critical remote-code-execution flaws, and the React2Shell flaw disclosed on 3 December 2025 was being exploited the next day ([Next.js advisory](https://nextjs.org/blog/CVE-2025-66478), [Datadog](https://securitylabs.datadoghq.com/articles/cve-2025-55182-react2shell-remote-code-execution-react-server-components/)). Keeping a live Next.js server off customer domains removes that exposure and makes "frozen design" literal: engine patches reach live sites only as deliberate, screenshot-diffed rebuilds. Each adopt-a-platform route breaks a hard requirement. Webstudio ships AGPL code inside every published site, calls production self-hosting of its builder "not recommended", and handles RTL only through a per-element direction property ([Webstudio self-hosting](https://docs.webstudio.is/university/self-hosting), [webstudio#5335](https://github.com/webstudio-is/webstudio/issues/5335)). WordPress Multisite has mature Arabic support but shares theme and plugin code across every site, in an ecosystem that logged 11,334 new vulnerabilities in 2025 ([Patchstack](https://patchstack.com/whitepaper/state-of-wordpress-security-in-2026/)). Arabic belongs in the foundations: one shared section tree per page with `{en, ar}` text, Tailwind v4 logical utilities, next-intl 4, and screenshot tests in both directions. My estimate, which no source backs, is **about 23–34 developer-weeks for the full scope with one developer, or roughly 14–22 calendar weeks with two**. The three riskiest unknowns are bilingual editing inside Puck, payload-puck with multi-tenancy, and Puck drag-and-drop in RTL. Test each in a short prototype during the first two weeks.

A note on reading this report. Each decision area (A to G) lists 2–4 options with pros, cons, fit and effort, and marks one **★ Recommended**. Every effort figure is judgement, whether it comes from the research notes or from my own consolidation, and is labelled "estimate". The report ends with the recommended stack, two alternative stacks, a timeline, risks, and a checklist so you can pick an option in each area.

## A. Architecture: copy documents, not code or whole platforms

Every commercial builder studied implements "Use template" as a one-time copy of data, not a live link:

- **Framer:** templates and remix links become independent projects with no ongoing link to the source ([Framer Help](https://www.framer.com/help/articles/how-templates-work/)).
- **Webstudio:** pages made from a template "are independent copies" that later template edits do not touch ([Webstudio page templates](https://docs.webstudio.is/university/foundations/page-templates)).
- **Duda:** a site created from a template inherits the design, and the customer's business facts are poured into that site's own Content Library ([Duda developer docs](https://developer.duda.co/docs/setting-up-a-custom-template-with-connected-data)).
- **Shopify:** this is the best-documented case. Section code is kept separate from merchant JSON. A breaking theme update is never applied in place; it arrives as an unpublished "Updated copy of …" draft ([Shopify Help](https://help.shopify.com/en/manual/online-store/themes/managing-themes/updating-themes)).
- **Canva:** users of a shared template are "prompted to create a copy". That comes from a secondary, undated blog, and Canva's own help pages imply the behaviour without stating it ([Brenda Cadman](https://brendacadman.com/creating-templates-in-canva-brand-templates-vs-template-links/), [Canva Help](https://www.canva.com/help/share-template-link/)).

Canva does not face the studio's hardest problem. It draws positioned primitives whose meaning rarely changes, while a website studio renders React sections whose code keeps evolving. **Freezing a delivered site therefore takes three things: a JSON copy of the design and content, a version pin on every section component, and an immutable publish artifact.**

Per-customer code copies (one repo or deployment per site) look like the most literal way to freeze a site, and they fail on maintenance. With five Next.js security release events in about ten months, each fix would have to be applied to every copy. A same-day patch target is unreachable for 1–2 developers across 30 repositories unless all copies are rebuilt from one monorepo, and at that point you are running a shared engine anyway. Copying data plus a version pin gives the same frozen outcome with one codebase to patch. That is the core of the "Canva model".

The full open-source platforms each fail a requirement:

- **Webstudio** has the closest out-of-box workflow: share-link project cloning, a marketplace of section templates, Content mode, and custom domains on its Cloud. The problems:
  - Its published-site runtime packages (`@webstudio-is/react-sdk`, `sdk-components-react`) are AGPL-3.0-or-later, and one animation package is proprietary ([npm](https://www.npmjs.com/package/@webstudio-is/react-sdk)).
  - It has no workflow for defining custom component types ([Webstudio intro](https://docs.webstudio.is/basics/intro)).
  - Its logical-properties issue, the prerequisite for sane RTL, has been open since 29 July 2025 ([webstudio#5335](https://github.com/webstudio-is/webstudio/issues/5335)).
- **Plasmic** has the best story for custom React components, and its MIT loaders keep published sites free of copyleft. But the Studio is AGPL, it is an app builder rather than an agency site factory, and its self-hosting limits and RTL behaviour are unverified ([Plasmic README](https://github.com/plasmicapp/plasmic)).
- **GrapesJS and Silex** are HTML/CSS editors. The platform (templates, tenancy, publishing, domains, modules) would still have to be built around them ([Silex README](https://github.com/silexlabs/Silex)).
- **WordPress Multisite** is the only route where the business modules exist off the shelf. It has native domain mapping, cloning via NS Cloner (6,000+ installs, updated 4 May 2026), mature RTL, and quote and booking plugins ([NS Cloner](https://wordpress.org/plugins/ns-cloner-site-copier/), [WP domain mapping](https://developer.wordpress.org/advanced-administration/multisite/domain-mapping/)). But NS Cloner states that "theme and plugin files aren't copied since they're shared across multisite networks", so updates hit every delivered site. Patchstack found that 91% of 2025's WordPress vulnerabilities were in plugins and that about half of high-impact flaws are exploited within 24 hours ([Patchstack](https://patchstack.com/whitepaper/state-of-wordpress-security-in-2026/)).

| Option                                                                                         | Pros                                                                                                                                                                          | Cons                                                                                                                               | Fit here                                                                      | Effort (estimate)                                                                           |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| **A1 ★ Embeddable editor library + own data layer** (e.g. Puck + Payload + Next.js + Postgres) | Permissive licences; the JSON document you own makes clone, freeze, save-as-template and rollback simple copies and snapshots; RTL designed in; modules built exactly to spec | You build publishing, domains, tenancy and the inbox; pre-1.0 editor churn                                                         | **Best.** Matches TypeScript/Next/Postgres, self-hosting, Arabic and "frozen" | ~3–5 months MVP (platforms note); ~23–34 dev-weeks for full scope (my consolidation)        |
| **A2a Webstudio** (Cloud, or self-hosted fork)                                                 | Closest out-of-box clone, templates and domains (Cloud)                                                                                                                       | AGPL runtime in every site; builder self-hosting "not recommended"; no custom components; per-element RTL; rollback not documented | Poor: Cloud is not self-hosted, and the fork is costly                        | Cloud: ~4–8 wks for own backend/inbox. Fork: ~3–6 months hardening, then 1–2 months modules |
| **A2b Plasmic self-hosted**                                                                    | Custom React components; MIT output                                                                                                                                           | AGPL Studio; not a multi-site agency tool; limits unverified                                                                       | Weak to moderate                                                              | ~2–4 months                                                                                 |
| **A2c GrapesJS core / Silex**                                                                  | BSD core; Silex outputs static HTML                                                                                                                                           | Not React-native; platform still to build; historical RTL bugs                                                                     | Weak                                                                          | ~3–5 months                                                                                 |
| **A3 WordPress Multisite** + block theme + plugins                                             | Most features "done"; mature Arabic/RTL                                                                                                                                       | Shared code breaks "frozen"; heavy patching; PHP; 3–5 plugins per site; custom owner inbox                                         | Fast, but conflicts with frozen sites, security and stack preference          | ~4–8 wks, plus 1–3 wks inbox glue; high ongoing ops                                         |
| **A4 Per-customer code copies**                                                                | Truly independent code                                                                                                                                                        | Every fix applied N times; every bug forked                                                                                        | Not recommended                                                               | Low at first, unbounded later                                                               |

**Recommendation: A1.** It is the only option where the four hardest requirements (independent copies, save-as-template, frozen delivery and versioned rollback) reduce to copying or snapshotting a JSON document. In the adopted platforms these are the hardest parts to retrofit.

For cost context, hosted agency builders would charge roughly **US$5k–10k a year for 30 sites** before commerce and booking add-ons. Duda Agency works out to about $4,992 a year ([Duda pricing](https://www.duda.co/pricing)); the Wix Studio figures are unverified third-party summaries ([WebsiteBuilderExpert](https://www.websitebuilderexpert.com/website-builders/wix-pricing/)). A self-built studio's infrastructure costs far less than that. Its real cost is developer time.

## B. Editor: Puck is the only active, MIT, section-first React editor

**Puck** fits the brief almost one-to-one. The mapping:

- **Sections:** each section is a React component with typed fields; variants are `select`/`radio` fields.
- **Nesting:** slots (v0.19, June 2025).
- **Click-to-edit:** inline text editing on the canvas (v0.20, August 2025) and a rich-text field (v0.21, 14 January 2026).
- **Reordering:** a draggable outline for reorder, duplicate and delete (v0.23, 7 August 2026) ([Puck releases](https://github.com/puckeditor/puck/releases)).
- **Responsive:** Puck deliberately has no per-breakpoint styling. Responsiveness comes from the components, and staff preview at 360/768/1280 px viewports in an iframe ([Puck API](https://puckeditor.com/docs/api-reference/components/puck)). That is exactly "responsive automatically".
- **Public sites:** `<Render>` is safe in React Server Components, so public sites ship only your components, never the editor ([Puck RSC docs](https://puckeditor.com/docs/integrating-puck/server-components)).

Adoption is strong: `@puckeditor/core` drew about 804,000 npm downloads in the month to 27 September 2026 ([npm](https://www.npmjs.com/package/@puckeditor/core)). Its RTL record is the best of any candidate:

- An Arabic-context drag-and-drop bug was fixed in PR #861, closed on 30 January 2025 ([#861](https://github.com/puckeditor/puck/pull/861)).
- v0.23 added a dictionary API for translating the editor UI ([v0.23.0](https://github.com/puckeditor/puck/releases/tag/v0.23.0)).

The weaknesses are real:

- It is pre-1.0. Versions 0.19–0.21 each shipped with upgrade guides, and 0.21 moved the npm scope.
- One maintainer dominates: 1,696 contributions against 135 for the next contributor ([contributors](https://github.com/puckeditor/puck/graphs/contributors)).
- Open-source Puck has no storage, versioning or content localization.
- RTL is undocumented, and drag-and-drop was reworked again in July–August 2026 ([Puck localization docs](https://puckeditor.com/docs/integrating-puck/localization)).
- AI page generation is sold only through Puck Cloud, from $199 a month ([Puck pricing](https://puckeditor.com/pricing)).

**ChaiBuilder core** (BSD-3) is the credible runner-up. It has a Tailwind-native typed block registry, RSC rendering and a built-in database layer. But:

- It has 483 GitHub stars and is distributed by git subtree, not npm ([chaibuilder/core](https://github.com/chaibuilder/core)).
- Revisions, multilingual support and multi-tenancy sit in the paid "chaipro" tier, at $99–$899 a year ([ChaiBuilder features](https://www.chaibuilder.com/product/features), [pricing](https://www.chaibuilder.com/nextjs-website-builder)).
- **Conflict:** the core README shows an `i18nProps` feature, while the features page lists multilingual as paid. It is unresolved which one applies.
- There is no RTL evidence at all.

**GrapesJS** is the most mature and most used editor core: 26,281 stars and about 1.32 million downloads a month. Its React renderer plugin (10 July 2025) works in the open-source edition ([GrapesJS blog](https://grapesjs.com/blog/react-renderer-release)). However, it is not React-native, its RTL bugs date from 2018 and 2021, and its polished UI is the paid Studio SDK: free for one domain and 1,000 sessions, then $200/month (Startup) and $2,000/month (Business) ([Studio SDK pricing](https://grapesjs.com/sdk/pricing)).

| Option                                        | Pros                                                                                                                                                     | Cons                                                                                          | Fit here  | Effort (estimate)                                                 |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | --------- | ----------------------------------------------------------------- |
| **B1 ★ Puck** (MIT, 0.23.0, 7 Aug 2026)       | Typed section components, slots, inline and rich-text editing, outline reorder, permissions API, iframe canvas, RSC `<Render>`, RTL fixes, UI dictionary | Pre-1.0 churn; single lead maintainer; no storage, versions or content i18n; RTL undocumented | **Best**  | ~5–7 wks to a production-usable internal editor with ~15 sections |
| **B2 ChaiBuilder core** (BSD-3)               | Tailwind-native, DB and render built in, fast start                                                                                                      | Small vendor; git subtree; key features paid; no RTL evidence; freeform class styling         | Runner-up | ~3–5 wks, plus a possible Pro licence                             |
| **B3 GrapesJS core + React renderer** (BSD-3) | Most mature, huge user base                                                                                                                              | Not React-native; heavy UI build or paid SDK; must suppress freeform CSS; RTL history         | Fallback  | ~6–10 wks                                                         |

| Ruled out             | Reason (as of 29 Sep 2026)                                                                                                                                                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Craft.js              | No commit since release 0.2.12 on 14 Feb 2025 ([GitHub](https://github.com/prevwong/craft.js)). A vendor blog claims it is "still being maintained"; the repository contradicts this ([gjs.market](https://gjs.market/craftjs-alternative)) |
| Easyblocks            | AGPL; last push 15 Aug 2024 ([GitHub](https://github.com/easyblockshq/easyblocks))                                                                                                                                                          |
| Builder.io, Makeswift | Editors are closed, hosted SaaS ([Builder forum](https://forum.builder.io/t/is-builder-io-open-source-software-can-we-self-host/2634), [Makeswift docs](https://docs.makeswift.com/product/docs/getting-started/introduction))              |
| Plasmic, Webstudio    | AGPL studios that store data in their own platform DB; Webstudio is not embeddable                                                                                                                                                          |
| Onlook                | Pivoted to a waitlisted hosted product; it edits source code, not a JSON document ([GitHub](https://github.com/onlook-dev/onlook))                                                                                                          |
| TinaCMS               | Git/Markdown content model with sidebar editing ([Tina docs](https://tina.io/docs/frameworks/next/app-router))                                                                                                                              |
| Payload Visual Editor | Enterprise-only; open-source Payload offers form-based Live Preview ([Payload 4.0 blog](https://payloadcms.com/posts/blog/payload-40-admin-ui-redesign-tanstack-mcp-and-more))                                                              |

**Recommendation: B1 Puck.** Pin it to an exact version. Keep section components as plain React so the renderer never depends on Puck internals. Spend 1–3 days in week one testing RTL drag-and-drop, inline Arabic rich-text, and outline ordering on 0.23.

## C. Data layer: Payload saves weeks of admin work, at a roadmap risk

**Payload** is MIT-licensed and actively released: 3.90.2 on 23 September 2026 ([releases](https://github.com/payloadcms/payload/releases)). It runs inside Next.js and covers most of what the studio needs:

- **Tenancy:** an official multi-tenant plugin adds a `tenant` field to chosen collections, filters admin views by tenant, and gives one-document-per-tenant globals for theme settings ([multi-tenant plugin](https://payloadcms.com/docs/plugins/multi-tenant)).
- **Database:** the Postgres adapter is built on Drizzle, with raw access through `payload.db.drizzle` ([Postgres docs](https://payloadcms.com/docs/database/postgres)).
- **Clone support:** transactions can span many Local API calls through a shared `req`, which is exactly what a clone service needs ([transactions](https://payloadcms.com/docs/database/transactions)).
- **Background work:** a Postgres-backed jobs queue, with no Redis ([jobs](https://payloadcms.com/docs/jobs-queue/overview)).
- **Media:** an S3 adapter that works with Cloudflare R2 ([storage](https://payloadcms.com/docs/upload/storage-adapters)).
- **Localization:** field-level, with `rtl: true` on the Arabic locale ([localization](https://payloadcms.com/docs/configuration/localization)).
- **Editor hosting:** custom admin views can host a full-screen editor ([custom views](https://payloadcms.com/docs/custom-components/custom-views)). An MIT `payload-puck` plugin (v0.9.1, September 2026, needs Payload ≥3.69 and Puck ≥0.23) already stores Puck trees in a JSON field ([payload-puck](https://github.com/delmaredigital/payload-puck/blob/main/README.md)).

The research estimates this removes 3–5 weeks of admin, media, role, localization and history screens compared with a custom build (estimate).

The risks are strategic, not legal:

- Figma took over the whole Payload team on 17 June 2025. The maintainers pledged that Payload stays open source ([Figma](https://www.figma.com/blog/payload-joins-figma/), [discussion #12843](https://github.com/payloadcms/payload/discussions/12843)).
- New Payload Cloud signups are paused ([Lucky Media, Apr 2026](https://www.luckymedia.dev/insights/payload-cms)).
- The Visual Editor, SSO and approval workflows are enterprise-only ([Payload Enterprise](https://payloadcms.com/enterprise)).
- **Payload 4** is at canary 37 with no GA date. Its breaking changes: Node ≥24.15, Next ≥16.2.6, TypeScript ≥6.0.3, `overrideAccess` defaulting to `false`, relationship depth 1, and versions on by default ([Build with Matija](https://www.buildwithmatija.com/blog/payload-4-0)). That article is dated 27 May 2026 but cites a September release, so it has been updated since.
- Arabic caveats: the admin ships Arabic with `dir="rtl"`, but open issues report RTL gaps ([#10344](https://github.com/payloadcms/payload/issues/10344), [#11162](https://github.com/payloadcms/payload/issues/11162)). Per-locale publish status (`localizeStatus`) is experimental, with data-integrity bugs ([#17923](https://github.com/payloadcms/payload/issues/17923), [#18246](https://github.com/payloadcms/payload/issues/18246)).
- **Unverified:** whether Payload 3.90 officially supports Next.js 16.3.x, and whether payload-puck works with the multi-tenant plugin. Test both in week one.

**The custom stack** (Next.js, Drizzle or Prisma, Zod, Better Auth, shadcn/ui) has the lowest lock-in and uses one auth system for staff and owners. Its components are healthy but changing:

- Drizzle's latest stable is 0.45.3 (21 Sep 2026). **1.0 is still a release candidate** (rc.4, 27 Jun 2026), despite blogs claiming a stable v1 in mid-2025 ([Drizzle releases](https://github.com/drizzle-team/drizzle-orm/releases), [PkgPulse](https://www.pkgpulse.com/guides/drizzle-orm-v1-vs-prisma-6-vs-kysely-2026)).
- Prisma 7.10 is stable and 8 is a release candidate ([Prisma releases](https://github.com/prisma/prisma/releases)).
- Auth.js moved to the Better Auth team on 22 September 2025 ([Better Auth](https://better-auth.com/blog/authjs-joins-better-auth)).
- Vercel announced it was acquiring Better Auth on 7 July 2026. Better Auth stays MIT ([Vercel](https://vercel.com/blog/vercel-acquires-better-auth)).

**Strapi 5** is MIT in its Community edition but charges $45 a month for Content History, Releases and Live Preview ([Strapi pricing](https://strapi.io/pricing-self-hosted)).

**Directus** moved to the source-available MSCL licence with v12 on 26 May 2026. It is free for organisations under $5M revenue and under 50 staff through an annually renewed grant, but instances check the licence every 6 hours and send telemetry ([Directus](https://directus.com/resources/directus-v12-license-change), [Contensu](https://contensu.com/directus-license)).

Three other options are excluded:

- **Sanity:** its Content Lake cannot be self-hosted ([Sanity](https://www.sanity.io/answers/is-it-possible-to-self-host-the-content-lake)).
- **Supabase:** it adds RLS complexity and no editing admin ([Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)).
- **Keystatic:** git and filesystem only, with no database ([Keystatic](https://github.com/thinkmill/keystatic)).

| Option                                                                   | Pros                                                                                                                      | Cons                                                                                                         | Fit here                              | Effort (estimate)                     |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------- | ------------------------------------- |
| **C1 ★ Payload 3.x** + Postgres + R2                                     | Admin CRUD, media, roles, versions, localization, jobs and tenancy for free; same Next.js repo; data in your own Postgres | Figma controls the roadmap; paid premium features; v4 migration ahead; admin RTL gaps; payload-puck is young | **Best balance**                      | ~6–8 wks to studio MVP (backend note) |
| **C2 Custom** Drizzle 0.45 or Prisma 7 + Zod 4 + Better Auth + shadcn/ui | Lowest lock-in, full SQL control, one auth system                                                                         | You build lists, forms, media library, version history and locale UI (+4–6 wks); Drizzle 1.0 is RC           | Good if you distrust Payload's future | ~9–12 wks                             |
| **C3 Strapi 5**                                                          | Mature; free per-field i18n; unlimited seats                                                                              | History, releases and preview paywalled; second server                                                       | Weak                                  | ~7–9 wks, plus fees                   |
| **C4 Directus 12**                                                       | Native draft/publish, AI translations                                                                                     | Source-available; phone-home licence; seat rules change if clients log in                                    | Weak                                  | ~7–9 wks                              |

**Recommendation: C1 Payload 3.x, with guardrails that keep C2 as an exit.**

1. Pin 3.x, run Node 24, and adopt the v4 defaults now: always pass `overrideAccess: false` plus `user`, and set `versions` explicitly.
2. Store the Puck tree in a plain `json` (jsonb) field, not Payload `blocks`. Validate it with Zod in a `beforeValidate` hook.
3. Write clone and release logic as plain TypeScript services behind a thin repository interface.
4. Do not depend on `localizeStatus` or the enterprise Visual Editor.
5. Treat payload-puck as a reference, or vendor it. A custom Payload document view that mounts `<Puck>` is about 1–3 days of work (estimate).

Choose C2 instead if staff will work almost entirely inside the Puck canvas plus a few bespoke screens. Then Payload's admin adds little.

## D. Templates and freezing: immutable JSON versions plus a live pointer

The two research streams proposed different data models. **Flagged:** the backend note models a template as just another tenant (`kind='template'`). The template-patterns note adds immutable template versions and a one-document draft per site. The second model is more robust.

| Option                                           | Pros                                                                                                                                                                         | Cons                                                                                                                                                                                                                                            | Fit here        |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| **D1 Template = tenant** (Payload-native)        | Templates edited in the same admin; clone copies every tenant-scoped collection in one transaction                                                                           | Templates stay mutable, so "which version was this site made from?" is lost; the clone touches every collection and must remap IDs inside the Puck JSON                                                                                         | Acceptable      |
| **D2 ★ Versioned document envelope**             | Template versions are immutable; each site has one mutable draft plus immutable publish versions; clone is one JSON copy plus media-metadata and seed rows; exact provenance | Custom envelope, upcaster and snapshot code                                                                                                                                                                                                     | **Best**        |
| **D3 Live-linked templates or shared libraries** | Change once, propagate everywhere                                                                                                                                            | Breaks "frozen"; needs accept/conflict UX like Webflow Libraries or Framer's "Update" ([Webflow Help](https://help.webflow.com/hc/en-us/articles/33961343551763-Libraries), [Framer](https://www.framer.com/help/articles/sharing-components/)) | Defer beyond v1 |

**Recommendation: D2**, implemented as Payload collections or plain tables.

The **document envelope** holds the whole site: `{ docSchemaVersion, theme: { tokenSchemaVersion, preset, values }, profile: {EN/AR business facts}, modules: {...}, pages: [{ id, slug:{en,ar}, seo:{en,ar}, puck:{root, content} }] }`.

Here is how the core operations work:

- **"Use template"** runs in one transaction. It reads a template version, regenerates every section `props.id`, copies the referenced media-metadata rows (pointing at the same blobs), and inserts the site, its draft and seed catalog rows with `template_id` and `template_version_id` as provenance.
- **"Save as template"** deep-copies a published site version. It swaps the business profile for placeholders (Duda's Content Library idea), strips customer data such as requests, and writes template version _n+1_ with `source_site_version_id`.
- **Editing a template** means editing its draft and cutting a new version. Existing sites never change.

Minimal tables:

```sql
templates(id, slug, name_en, name_ar, category, current_version_id, status)
template_versions(id, template_id, version, document jsonb, engine_version,
                  component_manifest jsonb, source_site_version_id, created_by, created_at)  -- immutable
sites(id, customer_id, status, template_id, template_version_id, live_version_id,
      previous_version_id, default_locale)
site_drafts(site_id pk, document jsonb, doc_schema_version, lock_version, updated_by, updated_at)
site_versions(id, site_id, version, kind /* demo|production|security_rebuild */, document jsonb,
              engine_version, component_manifest jsonb, build_status, storage_prefix,
              approved_by, approved_at, published_by, published_at, note)  -- immutable
domains(hostname, site_id, status, canonical_host, verified_at)
media_blobs(sha256 pk, storage_key, mime, bytes, width, height)
media_assets(id, owner_type, owner_id, sha256, alt jsonb /* {en,ar} */, focal_point)
```

This mirrors how Webflow separates an editable draft, restore points and what is published ([Webflow Help](https://help.webflow.com/hc/en-us/articles/33961244069395-Save-and-restore-backups)). It also mirrors Duda's API, which creates a template from a site as a separate object ([Duda API](https://developer.duda.co/reference/templates-create-from-site)).

**What to copy and what to reference** is a separate decision per item:

| Item                                    | On "Use template" or "Save as template"                 | Why                                                                                                                                                           |
| --------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pages and section tree                  | Deep copy with new IDs                                  | Frozen semantics, as in Canva, Framer and Duda                                                                                                                |
| Theme token values                      | Copy                                                    | A site's look must not follow template edits                                                                                                                  |
| Token schema and section code           | Reference by `type` + `_v`                              | The engine is shared; the version pin freezes behaviour                                                                                                       |
| Business profile (EN/AR)                | Copy placeholders, then replace                         | Duda Content Library pattern                                                                                                                                  |
| Module config and catalog seed rows     | Copy                                                    | Each site's data is independent                                                                                                                               |
| Media binaries                          | ★ Reference content-addressed blobs (never overwritten) | Copying bytes is wasteful. The alternative (S3 CopyObject per site) is safe but slower. Two upload records pointing at one key risks one delete breaking both |
| Media metadata (alt EN/AR, focal point) | Copy the row                                            | An edit on one site must not leak to another                                                                                                                  |

**Component versioning** borrows two rules. From Shopify: stable setting IDs are a contract, and removing settings is a major version ([Shopify dev](https://shopify.dev/themes/store/success/updates)). From WordPress: old block versions are kept in code, each with a `migrate` function ([block deprecation](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-deprecation/)). Puck itself calls renaming or removing props breaking and offers `transformProps()` either at render time or as a batch job, but it has no per-component version field, so the studio adds `props._v` ([Puck data migration](https://puckeditor.com/docs/integrating-puck/data-migration), [transformProps](https://puckeditor.com/docs/api-reference/functions/transform-props)).

| Change class                                | Rule                                                                            | Effect on delivered sites                                                                                  |
| ------------------------------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Patch (bug or security fix)                 | Edit the render code in place                                                   | Visual regression must show zero diff or an approved diff                                                  |
| Minor (new optional prop, variant or token) | New props default to the old look                                               | None                                                                                                       |
| Major, structural (rename or reshape)       | Bump `_v`, add a pure upcaster N→N+1                                            | Same look, proven by visual regression; stored data never mutated                                          |
| Major, visual (redesign)                    | Register `HeroV2` beside `Hero`; hide v1 from the palette but keep rendering it | Old sites keep v1; staff run an explicit per-site "Upgrade section" in the draft, preview it, then publish |

The **load pipeline** runs in this order: Puck `migrate()` for its own format changes ([migrate](https://puckeditor.com/docs/api-reference/functions/migrate)), then document upcasters, then per-component upcasters (walking slots), then Zod validation, then render. Upcasting happens "at read time", leaving stored bytes untouched, as in event sourcing ([AxonIQ](https://docs.axoniq.io/axon-framework-reference/4.11/events/event-versioning/)). **Published snapshots are upcast in memory and never rewritten. Drafts are upcast and saved, with a backup.**

A **publish snapshot** must be fully resolved: every page, both locales, theme values, module and catalog data as rendered, any `resolveData` output, `engine_version`, `docSchemaVersion`, and the list of `type@_v` used. Anything resolved live would drift.

Per-site engine pinning (a separate build of the engine per site) is not recommended. With static publishing (section E) the build artifact already freezes the bytes.

**Visual regression gate options.**

- ★ Playwright `toHaveScreenshot()` in a pinned Docker image, because rendering varies by OS, fonts and hardware ([Playwright](https://playwright.dev/docs/test-snapshots)). Cover every live site × pages × EN/AR × mobile/desktop: roughly 30 × 8 × 2 × 2 ≈ 960 screenshots, which is feasible in CI.
- Hosted services (Chromatic, Argos, Percy). These were not evaluated.
- A section-gallery-only gate. Cheaper, but blind to how sections compose on real pages.

With static publishing, the gate guards security rebuilds and re-publishes. With dynamic rendering (option E1), it must guard every engine deploy.

## E. Publishing: static builds per version take Next.js CVEs off customer domains

The rendering choice decides both the security surface and how honest "frozen" is. **One multi-tenant Next.js app** that picks the site from the Host header is the official pattern ([Next.js multi-tenant guide](https://nextjs.org/docs/app/guides/multi-tenant), [vercel/platforms](https://github.com/vercel/platforms)). It is the quickest to build. But every engine deploy re-renders every live site. Running more than one instance also needs:

- a shared cache handler with `refreshTags()`;
- a common Server Actions encryption key;
- a `deploymentId` ([Next.js self-hosting](https://nextjs.org/docs/app/guides/self-hosting)).

**Static export per publish** (`output: 'export'`) emits plain HTML that any file server can serve ([static exports](https://nextjs.org/docs/app/guides/static-exports)). The trade-off is the features it loses, and where each moves:

| Not available in static export | Where it goes instead                             |
| ------------------------------ | ------------------------------------------------- |
| Headers and redirects          | The edge (Caddy or Cloudflare)                    |
| Image optimization             | Custom loader; images pre-sized at upload         |
| Server Actions                 | Forms post to a separate API                      |
| Proxy, ISR, Draft Mode         | Not needed for published output                   |
| Dynamic page lists             | `generateStaticParams` enumerates pages × locales |

Next.js 16.2's stable Adapter API (March 2026) gives a supported hook for post-processing build output ([Next.js across platforms](https://nextjs.org/blog/nextjs-across-platforms)). **Astro 6** (10 March 2026; the Astro team joined Cloudflare on 16 January 2026 and Astro stays open source) renders the same React sections to zero-JS HTML. It adds a second toolchain, and it has a quirk: children passed from Astro arrive as strings ([Astro 6](https://astro.build/blog/astro-6/), [Cloudflare](https://www.cloudflare.com/press/press-releases/2026/cloudflare-acquires-astro-to-accelerate-the-future-of-high-performance-web-development/), [Astro React](https://docs.astro.build/en/guides/integrations-guide/react/)).

The security record since early 2025 settles the question for customer domains:

| Date        | Next.js / React issue                                                                                                                                                                                                                                              | Reachable on a static site?                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| Mar 2025    | CVE-2025-29927 middleware authorization bypass ([Datadog](https://securitylabs.datadoghq.com/articles/nextjs-middleware-auth-bypass/))                                                                                                                             | No                                            |
| 3 Dec 2025  | React2Shell, CVSS 10 RCE in RSC, "no workaround"; exploited from 4 Dec ([Next.js](https://nextjs.org/blog/CVE-2025-66478), [AWS](https://aws.amazon.com/blogs/security/china-nexus-cyber-threat-groups-rapidly-exploit-react2shell-vulnerability-cve-2025-55182/)) | No                                            |
| 7 May 2026  | 13 advisories: proxy bypass, SSRF, cache poisoning, XSS; "cannot be reliably blocked at the WAF layer" ([Vercel](https://vercel.com/changelog/next-js-may-2026-security-release))                                                                                  | Mostly no (client-side issues need a rebuild) |
| Jul 2026    | 9 fixes: DoS, SSRF, middleware bypass (from a search summary; page not fetched) ([Next.js](https://nextjs.org/blog/july-2026-security-release))                                                                                                                    | No                                            |
| 25 Aug 2026 | Critical unauthenticated RCE in the image optimizer via AVIF, plus a Windows-only critical RCE ([Next.js](https://nextjs.org/blog/august-2026-security-release))                                                                                                   | No                                            |
| 22 Sep 2026 | Critical RCE in Node `ImageResponse` (`next/og`), fixed in 16.3.6 ([Next.js](https://nextjs.org/blog/nextjs-security-update-september-22-2026))                                                                                                                    | No                                            |

No official statement says static exports are unaffected. That conclusion is inferred from each flaw living in server-side request handling.

| Option                                                                            | Pros                                                                                                                                                                                                 | Cons                                                                                                                                                  | Fit here                                    | Effort (estimate)                                                             |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------- |
| **E1 Multi-tenant dynamic Next.js** (Host → site; ISR keyed by `/_v/{versionId}`) | One app and one deploy; rollback is a pointer flip                                                                                                                                                   | Every customer domain exposes a Next.js server; same-day patch SLA; "frozen" rests entirely on versioned components and regression tests              | Faster start, weaker guarantees             | Lowest; saves ~2–4 wks vs E2                                                  |
| **E2 ★ Hybrid: dynamic studio and preview + Next static export per version**      | Live sites are write-once bytes in `sites/{siteId}/{versionId}/`; rollback is a byte-identical pointer flip; public surface is static files plus one forms API; one framework, one component library | Builder worker and per-publish build (build time not benchmarked); edge does headers and redirects; catalog filtering moves to the browser or the API | **Best**                                    | ~3–5 wks for worker, storage, edge pointer, domains and demo links (estimate) |
| **E3 Hybrid with Astro 6 as the static renderer**                                 | Zero JS by default, CSP API, font API                                                                                                                                                                | Second toolchain; React children quirk                                                                                                                | Choose only if JS weight is a selling point | E2 + ~1–2 wks (estimate)                                                      |

**Recommendation: E2.** The pipeline:

1. The studio renders drafts dynamically.
2. On "Create demo" or "Publish", a builder worker freezes the snapshot, runs the pinned renderer build, uploads to a write-once folder, and marks it `ready`.
3. Go-live is an atomic `UPDATE sites SET live_version_id=…, previous_version_id=…`, plus a Cloudflare purge by hostname. Purge by hostname is available on all Cloudflare plans, limited to 5 purges a minute on Free ([Cloudflare purge](https://developers.cloudflare.com/cache/how-to/purge-cache/)).
4. Rollback flips the pointer back, the same model as Vercel's Instant Rollback ([Vercel](https://vercel.com/docs/instant-rollback)).
5. A security fix in client code becomes a `security_rebuild` version from the same content JSON. It is screenshot-diffed against live, promoted if clean, and the previous version stays one click away.

A catalog with search and filter is served as a per-site JSON index at build time and filtered client-side. That is my inference. It suits SMB-sized catalogs, and very large ones would query an API. Every catalog edit becomes a new publish.

**Custom domains and TLS.** The main tools compare as follows:

- **Caddy on-demand TLS** issues a certificate on the first TLS handshake. It must be gated by an `ask` endpoint that returns 2xx only for domains you have verified. It fails over between Let's Encrypt and ZeroSSL automatically, and it is used for "tens of thousands of sites" ([Caddy](https://caddyserver.com/docs/automatic-https), [options](https://caddyserver.com/docs/caddyfile/options)).
- **Cloudflare for SaaS** gives 100 custom hostnames free on every plan, then $0.10 per hostname per month, and terminates TLS at Cloudflare's Dubai and Fujairah data centres. But apex (root-domain) proxying is an Enterprise add-on ([plans](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/plans/), [apex proxying](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/advanced-settings/apex-proxying/), [GetDeploying](https://getdeploying.com/datacenters-in-united-arab-emirates)).
- **Traefik**, and therefore **Coolify and Dokploy**, has no on-demand certificates. Each domain needs its own configuration, and open-source Traefik cannot share ACME across instances ([Traefik](https://doc.traefik.io/traefik/reference/install-configuration/tls/certificate-resolvers/acme/)).
- **Let's Encrypt limits** (updated 5 August 2026) allow only **5 authorization failures per identifier per hour** ([Let's Encrypt](https://letsencrypt.org/docs/rate-limits/)). So verify DNS before Caddy ever attempts issuance.

| Option                                                        | Pros                                                                                                         | Cons                                                          | Fit here                                |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- | --------------------------------------- |
| **Caddy on-demand TLS only**                                  | Fully self-hosted; apex is easy via an A record                                                              | No UAE edge caching from an EU origin; you run the edge       | Good; the pure self-host choice         |
| **★ Cloudflare for SaaS in front of a Caddy origin/fallback** | UAE points of presence; free up to 100 hostnames; portable because customers CNAME to a hostname you control | Managed dependency; apex needs CNAME flattening or a redirect | **Best for UAE latency**                |
| **Traefik via Coolify/Dokploy**                               | Good for deploying the studio's own apps                                                                     | Per-domain config; no on-demand TLS                           | Use for app deploys, not tenant domains |

The recommended flow works like this:

1. **Customer DNS:** the customer adds `www CNAME sites.<agency>.ae`, an apex `A` record pointing to a reserved IP on Caddy (which redirects apex to www), and an ownership TXT record.
2. **Verification:** a job marks the domain verified only when the TXT and routing records resolve correctly.
3. **Issuance:** only then does the `ask` endpoint allow a certificate.
4. **Exit path:** if you ever leave Cloudflare, repointing `sites.<agency>.ae` hands every `www` host to Caddy with no customer DNS change.

**Demo links.** Use a separate registrable domain (for example `*.agency-preview.ae`) with one wildcard certificate via DNS-01. Wildcards require the DNS challenge, and Caddy needs a custom build with a DNS-provider plugin; that plugin's September 2026 status is unverified ([Caddy](https://caddyserver.com/docs/automatic-https)). Each demo response should:

- send `X-Robots-Tag: noindex, nofollow`;
- not be blocked in robots.txt, because a blocked page's noindex is never seen ([Google](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag));
- have its expiry and optional password enforced at the edge.

Demo builds are the same static artifact as production, with forms switched to test mode. Approval can therefore promote the exact version the customer saw, rebuilding only if absolute URLs differ. The alternative, a token-gated dynamic preview inside the studio, is simpler but shows a mutable draft and exposes the studio server to customers.

**Hosting region and cost.**

- **No budget VPS provider has a Middle East region.** Hetzner and DigitalOcean are EU/US/Asia only ([Hetzner](https://docs.hetzner.com/cloud/general/locations/)).
- Dubai to Frankfurt averaged about 132.8 ms on 29 September 2026 ([WonderNetwork](https://wondernetwork.com/pings/Dubai/Frankfurt)). Once Cloudflare's UAE locations cache the static sites, only cache misses, form posts and the studio pay that latency.
- UAE-resident clouds exist: AWS me-central-1, Azure UAE North/Central, and Oracle Dubai/Abu Dhabi. They cost more.
- Drone strikes on AWS UAE facilities on 1 March 2026 disrupted up to 109 services in me-central-1 ([Tom's Hardware](https://www.tomshardware.com/networking/drones-attack-several-aws-middle-east-region-data-centers-amid-iran-war-leading-to-outages-service-health-been-disrupted-after-power-cut-due-to-fire-risk)). A backup vendor put the outage at about 17 hours; treat that figure cautiously ([N2W](https://n2ws.com/blog/uae-aws-outage)).
- For under 30 sites, the stack costs **about €15–30 a month**: Hetzner CX33 (€8.49) and CX23 (€5.49) after the June 2026 price rise, Cloudflare Free plus SaaS, and R2 at $0.015/GB-month with free egress ([Hetzner prices](https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/), [R2](https://developers.cloudflare.com/r2/pricing/)).

| Option                                                                       | Pros                                    | Cons                                                | Fit here                     |
| ---------------------------------------------------------------------------- | --------------------------------------- | --------------------------------------------------- | ---------------------------- |
| **★ EU VPS (Hetzner) + Cloudflare UAE edge + R2**                            | Cheapest; UAE-fast for cached pages     | Customer PII leaves the UAE (see PDPL in section F) | **Best default**             |
| **UAE hyperscaler** (Azure UAE North, AWS me-central-1)                      | In-country data                         | Several times the cost; regional concentration risk | Only if contracts require it |
| **Split:** static on Cloudflare; requests service + Postgres in a UAE region | Keeps PII in-country, pages still cheap | Two environments                                    | For PDPL-sensitive clients   |

Back up Postgres with nightly `pg_dump` plus WAL archiving to R2 and a second provider, and test restores monthly. This is standard practice that was not researched in depth.

**Patch cadence implications.** Next.js 15 reaches end of life on **21 October 2026**, so build on 16.3.6 or later ([support policy](https://nextjs.org/support-policy)). Any internet-facing Next.js server (the studio, the inbox) needs a **same-day SLA for critical RCEs**, with secret rotation after any exposure window. Put the studio behind an IP allowlist or VPN, strip internal headers at the proxy, and give public services no write credentials beyond their own tables. Plan one major framework upgrade a year.

## F. Modules and inbox: a code registry, one requests table, email plus wa.me

**Module registry.** Module enablement is a permanent commercial entitlement, not a short-lived rollout flag, so a flag server adds a service, an SDK and a cache for nothing ([Featureflow](https://www.featureflow.com/blog/feature-flags-vs-entitlements)). Define each module once in TypeScript with a `defineModule()` call that lists its sections, routes, form schemas, inbox statuses, notification rules and EN/AR strings. The editor, the renderer and the inbox all read from that one registry. Three ideas are worth borrowing:

- **Shopify's `available_if`:** sections declare `requiresModules`, and the editor palette and the renderer hide them when the module is off ([Shopify](https://shopify.dev/docs/apps/build/online-store/theme-app-extensions/configuration)).
- **Disable is not uninstall** (WordPress and Payload): switching a module off keeps its data and schema ([WordPress](https://developer.wordpress.org/plugins/plugin-basics/uninstall-methods/), [Payload plugins](https://payloadcms.com/docs/plugins/build-your-own)).
- **Medusa's module isolation:** each module owns its tables ([Medusa](https://docs.medusajs.com/learn/fundamentals/modules)). Orders never foreign-key to live product prices; they snapshot them.

| Option                                                                             | Pros                                                                                  | Cons                                      | Fit here                 |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------- | ------------------------ |
| **★ Code registry + `site_modules(site_id, module_key, enabled, settings jsonb)`** | One source of truth; typed; no extra server; website-type presets map to module lists | Changes need a deploy                     | **Best**                 |
| Flag service (OpenFeature, Unleash, GrowthBook)                                    | Rollout tooling                                                                       | Wrong abstraction; another service to run | Overkill                 |
| Package or plugin per module (Payload plugin, Medusa style)                        | Strong isolation                                                                      | Packaging overhead for five modules       | Only if modules multiply |

**Where the inbox lives. Flagged:** the modules note puts the inbox in the studio's Next.js app, while the rendering note wants a separate, framework-light forms API. I resolve it toward separation. Owners must reach the inbox from their phones, so it cannot sit behind the studio's IP allowlist. If the studio holds write access to every tenant, a single pre-authentication RCE of the React2Shell kind would compromise every site.

| Option                                                                                                             | Pros                                                                                                                                         | Cons                                                                                                                                                     | Fit here                |
| ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| **★ Separate public "requests service"**: forms API + owner inbox PWA, own Drizzle schema, least-privilege DB role | Studio can be locked down; requests data sits outside Payload (hedges lock-in); inbox can live at `inbox.<agency>.ae` with its own PWA scope | Second deployment; staff view requests there or through a read-only studio view                                                                          | **Best**                |
| Inbox route inside the studio app                                                                                  | One deploy, one auth                                                                                                                         | Studio server must be public                                                                                                                             | Acceptable only with E1 |
| Owners inside the Payload admin with hidden collections                                                            | Least code                                                                                                                                   | Developer-oriented admin UX, rated 2/5 for non-technical editors; Arabic polish limited ([Lucky Media](https://www.luckymedia.dev/insights/payload-cms)) | Poor                    |

**Owner login.**

- **★ Better Auth email OTP** plus one Better Auth organization per customer site, with self-service org creation disabled ([Better Auth org](https://www.better-auth.com/docs/plugins/organization), [email OTP](https://better-auth.com/docs/plugins/email-otp)).
- **Magic links** are the tempting alternative. Corporate scanners such as Microsoft Safe Links click them first and burn single-use tokens ([Microsoft Learn](https://learn.microsoft.com/en-us/defender-office-365/safe-links-about)).
- **WhatsApp OTP** can come later through the phone plugin's custom sender. UAE authentication templates cost about AED 0.04–0.06, a figure from secondary sources ([Remarketly](https://remarketly.io/whatsapp-api-pricing)).
- **Lucia** is deprecated since March 2025 ([Lucia](https://github.com/lucia-auth/lucia)).
- **Unverified:** whether Payload's built-in auth supports email OTP. That is why owner auth sits in the requests service.

Tenant scoping goes through one repository layer whose queries take `siteId` from the session, never the URL. Postgres row-level security is optional defence in depth: an app-level filter that fails leaks everything, while an RLS policy that fails returns nothing ([ECOSIRE](https://ecosire.com/blog/drizzle-orm-postgres-rls-multitenancy)).

The inbox is an installable PWA with Web Push. Web Push works on iOS 16.4+ only once the app is installed to the home screen ([Next.js PWA guide](https://nextjs.org/docs/app/guides/progressive-web-apps)).

**Notifications.**

| Option                                                 | Pros                                                                                                                             | Cons                                                                                                                                                                                                                                                                                                    | Fit here                              |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| **★ Email + Web Push + `wa.me` click-to-chat buttons** | Near-zero cost; no Meta onboarding; owners reply from their own WhatsApp ([WhatsApp](https://faq.whatsapp.com/5913398998672934)) | Customer updates are manual                                                                                                                                                                                                                                                                             | **v1**                                |
| + WhatsApp Cloud API                                   | Automated confirmations                                                                                                          | Per-message pricing since 1 Jul 2025 ([Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)); UAE utility ~AED 0.04–0.06 and marketing ~AED 0.16–0.18 (secondary sources); business verification and template approval                                              | Phase 2 add-on, ~1.5–3 wks (estimate) |
| + SMS                                                  | Universal                                                                                                                        | TDRA sender-ID registration (5–10 business days for local companies, 20–25 for international), "AD-" prefix for promotions, ~$0.1176 per message ([Twilio](https://www.twilio.com/en-us/sms/pricing/ae), [Message Central](https://www.messagecentral.com/blog/tdra-sender-id-approval-real-timelines)) | Avoid                                 |

For the email provider, **Resend** (free 3,000/month but capped at 100/day; Pro $20/month) and **Postmark** (Basic $15/month for 10k) both fit. SES costs $0.10 per 1,000 and has a UAE region, but you build bounce handling yourself ([Resend](https://resend.com/pricing), [Postmark](https://postmarkapp.com/pricing)). Send from one agency domain with `Reply-To` set to the business or the customer. Write every notification to an outbox table in the same transaction as the request. In demo mode the dispatcher rewrites all recipients to a Mailpit or test inbox, so no module can bypass it ([Mailpit](https://mailpit.axllent.org/docs/)).

**Spam protection.**

- **★ Layered defence:** a honeypot plus minimum fill time; Cloudflare Turnstile in Managed mode, always verified server-side (tokens are single-use and valid for 300 s); a Postgres-backed rate limiter; and Zod 4 schemas shared by client and server ([Turnstile validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/), [rate-limiter-flexible](https://github.com/animir/node-rate-limiter-flexible/wiki/PostgreSQL), [Zod 4](https://zod.dev/v4)).
- **Turnstile limits:** the free plan allows 20 widgets × 10 hostnames. **Flagged:** community reports mention 15 hostnames, so plan on 10 (about 5 sites per widget with apex and www) ([Turnstile plans](https://developers.cloudflare.com/turnstile/plans/), [community thread](https://community.cloudflare.com/t/free-plan-shows-only-10-widgets-10-hostnames-docs-say-20-15/798159)).
- **hCaptcha's free tier** always shows image puzzles ([hCaptcha](https://www.hcaptcha.com/pricing)).
- **ALTCHA and Friendly Captcha** avoid Cloudflare but were not researched.
- **Uploads:** keep them out of v1. If they are needed, follow OWASP: an allowlist, magic-byte checks and private storage ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)).

**Data model.** A single `requests` table covers enquiry, quote, booking and order. It has:

- per-type detail tables;
- an append-only `request_events` audit and status history;
- `order_items` that snapshot name (EN/AR), SKU, price and quantity;
- per-site human numbers (`BK-0042`) from a counter row updated with `UPDATE … RETURNING`.

Postgres sequences leave gaps. In CYBERTEC's benchmark only the counter-row method produced no duplicates and no gaps, and taking the number last ran at 746 versus 94 inserts/s ([CYBERTEC](https://www.cybertec-postgresql.com/en/postgresql-sequences-vs-invoice-numbers/)). Status machines, such as booking New → Contacted → Confirmed → Completed/Cancelled, live in the registry.

**UAE PDPL basics.** The PDPL is Federal Decree-Law No. 45 of 2021, in force since 2 January 2022. Its main duties:

- a lawful basis for processing;
- data-subject responses within one calendar month;
- "immediate" breach notification;
- no registration requirement;
- a DPO only for high-risk processing;
- cross-border transfers only to adequate jurisdictions or under safeguards ([DLA Piper](https://www.dlapiperdataprotection.com/countries/uae-general/law.html)).

**Flagged:** law-firm guidance updated 10 March 2026 says the Executive Regulations "have yet to be issued" and the Data Office is not fully operational ([Chambers/BSA](https://practiceguides.chambers.com/practice-guides/data-protection-privacy-2026/uae/trends-and-developments)). Several consultancy sites claim they were issued ([ITSEC](https://itsecnow.com/regulators/pdpl-executive-regulations-2026)). Treat the law-firm view as current until the official legislation portal confirms otherwise.

In practice the agency is the processor and the business owner the controller. Put in place:

- a DPA clause in client contracts;
- a bilingual privacy notice on each form;
- `consent_at` and a consent-text version stored on each request;
- an unticked marketing opt-in;
- a configurable PII purge (24 months is a suggestion, not a legal rule);
- export and delete tooling for data-subject requests;
- a documented transfer basis if requests data is hosted outside the UAE.

**Module effort (estimates, one developer):**

| Item             | Estimate  |
| ---------------- | --------- |
| Registry         | 1–1.5 wks |
| Form pipeline    | 1–1.5 wks |
| Business Display | 1.5–2 wks |
| Services         | 0.75–1 wk |
| Catalog          | 1.5–2 wks |
| Booking          | 0.75–1 wk |
| Orders           | 2–3 wks   |
| Inbox PWA        | 2–3 wks   |
| Notifications    | 0.75–1 wk |
| PDPL hygiene     | 0.5–1 wk  |

**Flagged:** the modules note's headline says "9–13 developer-weeks", but its own components sum to about **12–17**. This report uses the component sum.

## G. Arabic: one shared layout, logical CSS, and tests in both directions

Arabic succeeds or fails on decisions made in the first month. The single most consequential one is the content model. **Every studied visual CMS (Storyblok, Builder.io, Payload) defaults to field-level localization: one shared structure whose text fields hold both languages.** Each keeps a separate tree per locale as an escape hatch for markets whose structure really differs ([Storyblok](https://www.storyblok.com/docs/concepts/internationalization), [Builder.io](https://www.builder.io/c/docs/localization-intro)). Cloned bilingual templates are exactly the "same structure, different words" case.

Puck has no content localization. Its maintainer's suggestions date from 2023 ([discussion #190](https://github.com/puckeditor/puck/discussions/190)). So the studio implements it. There are two routes, and neither is proven:

- a custom `{en, ar}` field (the maintainer's suggestion), which may bypass inline canvas editing;
- a "projection" in which the editor sees a single-locale view and edits merge back into the shared tree. This keeps native inline editing, but it is an **unverified design proposal**.

Prototype both in week one.

Missing translations should be **hidden, not filled in with English**. Showing English inside an RTL page is worse than not showing the page. That means turning off Payload's default `fallback: true` for public output and blocking "Publish AR" until required Arabic fields are complete.

| Sub-decision                     | Options                                                                                                                                                                                                | ★ Recommendation and why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| G1 Styling                       | (a) Logical-first Tailwind 4.3; (b) physical classes plus `rtl:` overrides everywhere                                                                                                                  | **(a)**: `ms/me/ps/pe`, `inset-s/e`, `rounded-s/e`, `border-s/e`, `text-start`. `start-*`/`end-*` are now deprecated for `inset-s-*`/`inset-e-*`, and the logical plugin is unnecessary since v4.2 ([Tailwind 4.3](https://tailwindcss.com/blog/tailwindcss-v4-3), [tailwindcss-logical](https://www.npmjs.com/package/tailwindcss-logical)). Keep `rtl:` for icons, transforms, gradients and background-position ([rtlstyling.com](https://rtlstyling.com/posts/rtl-styling)). Use shadcn/ui with `rtl: true` (Jan 2026) and wrap Radix in `DirectionProvider`, because Radix does not infer direction ([shadcn](https://ui.shadcn.com/docs/changelog/2026-01-rtl), [Radix](https://www.radix-ui.com/primitives/docs/utilities/direction-provider)). Set carousel direction explicitly, e.g. Embla `direction` ([Embla](https://www.embla-carousel.com/docs/api/options)). Lint for physical classes |
| G2 i18n library for UI strings   | (a) next-intl 4; (b) Paraglide JS 2; (c) hand-rolled dictionaries                                                                                                                                      | **(a)**: `[locale]` routing with `localePrefix: 'always'`. `next/root-params` in Next 16.3 removes `setRequestLocale` boilerplate, but `generateStaticParams` is still required ([next-intl 4.0](https://next-intl.dev/blog/next-intl-4-0), [root params](https://next-intl.dev/blog/nextjs-root-params)). Set `alternateLinks: false` and emit hreflang yourself ([routing config](https://next-intl.dev/docs/routing/configuration)). Paraglide's smaller bundles don't matter at this scale ([Paraglide](https://paraglidejs.com/next-js))                                                                                                                                                                                                                                                                                                                                                          |
| G3 Bilingual content model       | (a) One shared tree with `{en, ar}` props plus a per-locale envelope (status, slug, SEO); (b) a tree per locale; (c) Payload `localized` JSON (two trees)                                              | **(a)**: layouts cannot drift and layout work is not doubled. A per-section `visibleIn` handles one-language sections. Avoid (c)'s dependence on experimental `localizeStatus`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| G4 Editor RTL                    | (a) Active-locale canvas iframe with `lang`/`dir`, English staff chrome; (b) Arabic editor chrome now                                                                                                  | **(a)**: set `lang`/`dir` via Puck's iframe override ([Puck iframe](https://puckeditor.com/docs/api-reference/overrides/iframe)). Show an "EN: …" reference line under each Arabic input and completeness badges. Add Arabic chrome through the Puck dictionary only when customers self-serve                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| G5 Rich text and mixed direction | (a) Tiptap with `setTextDirection('auto')`, start/center/end alignment only; (b) free alignment                                                                                                        | **(a)** ([Tiptap](https://tiptap.dev/docs/editor/api/commands/nodes-and-marks/set-text-direction)). Wrap phones, brands and prices in `<bdi>` or `dir="ltr"`, and use Unicode isolates in `<title>` ([W3C](https://www.w3.org/International/articles/inline-bidi-markup/)). Whether Puck's built-in rich-text field is Tiptap-based is unverified                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| G6 Fonts                         | (a) Alexandria headings + Noto Kufi Arabic body, with Inter/Roboto (UAE Design System 2.0); (b) IBM Plex Sans Arabic + Plex Sans; (c) Cairo or Readex Pro alone, as variable fonts with Latin included | **Offer all three as curated pairs**, with (a) as the default ([UAE Design System](https://designsystem.gov.ae/guidelines/typography)). Set Arabic about 10–15% larger with line-height 1.6–1.8, and never letter-space it. The sizing figures come from agency blogs ([Voxire](https://voxire.com/blog/arabic-rtl-typography-web-design-2026/))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| G7 Numbers and currency          | (a) `ar-AE-u-nu-latn`; (b) bare `ar`/`ar-SA`                                                                                                                                                           | **(a)**: `ar-AE` gives Western digits and Gregorian dates, while `ar-SA` gives Arabic-Indic digits and Hijri dates (an empirical test in one JavaScript engine, plus [helw.net](https://helw.net/2025/05/31/arabic-numbers-and-regions/); results can vary by engine, hence the pinned `-u-nu-latn`). The new Dirham sign U+20C3 shipped in Unicode 18.0 (September 2026) but font support is weeks old, so use "AED"/"د.إ" or an SVG ([The National](https://www.thenationalnews.com/future/technology/2026/09/22/uae-dirham-symbol-keyboard-unicode/))                                                                                                                                                                                                                                                                                                                                               |
| G8 SEO                           | (a) `hreflang="en"`/`"ar"` + `x-default`, published locales only, shared English slugs with an optional Arabic slug; (b) `en-AE`/`ar-AE` and Arabic slugs always                                       | **(a)**: both code styles are valid, alternates must be reciprocal and absolute, and Google supports audience-language (percent-encoded) URLs ([hreflang](https://developers.google.com/search/docs/specialty/international/localized-versions), [URL structure](https://developers.google.com/search/docs/crawling-indexing/url-structure)). Emit per-locale `LocalBusiness` JSON-LD                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| G9 Machine translation           | (a) DeepL API default + an LLM for marketing copy, with a human review gate; (b) DeepL only; (c) none                                                                                                  | **(a)**: DeepL has had Arabic (Modern Standard Arabic) since 25 Jan 2024 ([DeepL](https://www.deepl.com/en/blog/deepl-welcomes-arabic)). **Flagged:** rankings conflict. One blog puts DeepL ahead of GPT-4 ([IntlPull](https://intlpull.com/blog/llm-translation-quality-benchmark-2026)); another says LLMs match or beat it ([Blend](https://www.getblend.com/blog/which-llm-is-best-for-translation/)). No rigorous benchmark exists, so require a "Reviewed" tick before Arabic can publish, and keep a per-client glossary                                                                                                                                                                                                                                                                                                                                                                       |
| G10 RTL testing                  | (a) Playwright EN/AR × mobile/desktop in Docker, plus semantic checks and a section gallery; (b) manual QA                                                                                             | **(a)**: assert `html[dir]`/`lang`, no horizontal overflow and icon flips, so a consistently wrong layout cannot become an approved baseline ([Playwright](https://playwright.dev/docs/test-snapshots), [QASkills](https://qaskills.sh/blog/testing-rtl-layout-visual-regression))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

## Conflicting and unverified claims to keep in view

| Topic                                               | What the sources disagree on or leave unverified                                                                                                        | Treatment in this report                           |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Craft.js status                                     | A vendor blog says "maintained as of September 2026"; GitHub shows no commits since 14 Feb 2025                                                         | Treated as dormant                                 |
| ChaiBuilder i18n                                    | The BSD core shows `i18nProps`; the features page sells "multilingual" as paid                                                                          | Unresolved; verify before choosing B2              |
| GrapesJS Studio SDK tiers                           | Pricing page vs search summary disagree on session counts; one note's prices came from G2 only                                                          | Verify on the vendor site                          |
| Drizzle 1.0                                         | Blogs say stable mid-2025; GitHub shows 1.0.0-rc.4 (27 Jun 2026), stable 0.45.3                                                                         | Treated as RC                                      |
| Prisma and Directus release dates                   | Fetched pages showed 2024 dates inconsistent with the versions                                                                                          | Parsing errors; ignored                            |
| Payload 4 timing                                    | Article dated 27 May 2026 cites a September release; only canary.37 exists                                                                              | No GA date; plan a migration window                |
| Payload + Next 16.3 and payload-puck + multi-tenant | Neither verified                                                                                                                                        | Test in week one                                   |
| React2Shell fixed version                           | Advisory says 16.0.7; Vercel bulletin says 16.0.10                                                                                                      | Moot on 16.3.6+                                    |
| CVE-2026-94545                                      | Third-party attribution to the 22 Sep 2026 `next/og` flaw; the official post lists only GHSA IDs                                                        | Not relied on                                      |
| Next.js July 2026 release                           | From a search summary; page not fetched                                                                                                                 | Low weight                                         |
| Webstudio rollback and RTL mechanism                | Based on Webstudio's GitBook AI assistant, not primary pages                                                                                            | Flagged as secondary                               |
| Canva copy semantics                                | Secondary, undated blog; Canva's docs only imply it                                                                                                     | Pattern corroborated by Framer, Duda and Webstudio |
| Turnstile free hostnames                            | Docs say 10; community reports 15                                                                                                                       | Plan on 10                                         |
| `ar-AE` digits                                      | A search summary says Arabic-Indic; an empirical test and CLDR analysis say Latin                                                                       | Pin `-u-nu-latn`                                   |
| PDPL Executive Regulations                          | Law firms (Mar 2026): not issued; consultancy/SEO sites: issued                                                                                         | Treated as not issued; confirm with counsel        |
| WhatsApp UAE rates                                  | Only secondary BSP blogs; Meta rate card not fetched                                                                                                    | Confirm before quoting clients                     |
| AWS UAE outage length (~17 h)                       | Backup-vendor blog                                                                                                                                      | Directional only                                   |
| NS Cloner stats                                     | wordpress.org 6,000+ (May 2026) vs a third party's older 8K+                                                                                            | wordpress.org used                                 |
| Module effort                                       | Headline 9–13 wks vs component sum 12–17 wks                                                                                                            | Component sum used                                 |
| Data model                                          | Backend note: template = tenant; template note: immutable template versions                                                                             | D2 recommended                                     |
| Inbox placement                                     | Modules note: inside the studio app; rendering note: separate forms API                                                                                 | Separate requests service recommended              |
| Payload localization fallback                       | Backend note keeps Payload's default `fallback: true` (handy for demos) plus a pre-publish check; Arabic note says hide missing locales on public sites | Fallback off for public output                     |
| Tailwind logical utilities                          | v4.2 vs v4.3 introduction unclear                                                                                                                       | Target v4.3+                                       |
| Puck v0.22 date                                     | 24 vs 25 June 2026 across notes                                                                                                                         | Immaterial                                         |

## Conclusion: what changes from the fixed-theme SaaS plan

The pivot from one multi-tenant portal with fixed themes to a Canva-style studio sounds like more platform. The research says it is mostly a change in **what gets versioned**. In the old plan a theme was code shared live by every tenant, so every deploy was a change to every customer site. In the studio, a site is a document plus a pin to component versions plus an immutable build. The shared engine becomes a compiler whose output you choose to accept. That is also the only arrangement in which 1–2 developers can promise "your design will not change" and "you will get security fixes" in the same contract: the promise is kept by rebuild, diff and promote, not by hoping a deploy is harmless. Business owners seeing only a requests inbox makes this easier, because no customer edit path has to be merged with engine changes.

The second shift is where the risk sits. It is not in the editor choice. For every JavaScript option, the same backend, inbox and publishing work dominates the schedule. The editor decides only how module UIs get embedded. The risk sits in three thin, unproven seams: bilingual editing inside Puck, Payload's fit with Puck and multi-tenancy, and the static build pipeline. All three can be de-risked in about two weeks, before any irreversible commitment. Infrastructure cost (about €15–30 a month) is not the deciding factor against hosted builders (about US$5k–10k a year). Arabic quality, module fit and control are.

## 1. Recommended stack combination

| Layer                 | Choice (version anchor as of 29 Sep 2026)                                                                                                                              |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Architecture          | A1: own studio on an embeddable editor; sites and templates are JSON documents                                                                                         |
| Editor                | Puck `@puckeditor/core`, pinned exactly (0.23.0)                                                                                                                       |
| Framework             | Next.js 16.3.x Active LTS (16.3.6 or later), React 19.2, Node 24, TypeScript, Tailwind 4.3, shadcn/ui with `rtl: true`                                                 |
| Studio data and admin | Payload 3.x (3.90.x) on Postgres: multi-tenant plugin, R2 storage adapter, Jobs Queue, localized catalog fields; Puck tree in a jsonb field validated by Zod 4         |
| Template model        | D2: `templates` + immutable `template_versions`; `sites` + `site_drafts` + immutable `site_versions`; content-addressed media blobs with per-site metadata             |
| Versioning            | `_v` per section, upcasters, side-by-side visual versions, explicit per-site upgrade; Playwright regression gate                                                       |
| Publishing            | E2: builder worker → Next static export per version → R2 `sites/{siteId}/{versionId}/` → pointer flip; security rebuilds as new versions                               |
| Edge and TLS          | Cloudflare for SaaS (≤100 hostnames free) in front of a Caddy origin with on-demand TLS behind an `ask` endpoint; apex A record → Caddy redirect to `www`              |
| Demo links            | Separate preview domain, wildcard cert via DNS-01, noindex header, expiry and password at the edge, forms in test mode                                                 |
| Hosting               | Hetzner EU (CX33 studio + worker + Postgres; CX23 edge + requests service), Cloudflare UAE edge, R2, cross-provider backups; about €15–30/month                        |
| Modules               | Code `defineModule()` registry + `site_modules`; `requiresModules` on sections; disable ≠ uninstall                                                                    |
| Requests service      | Separate public deployment: forms API + owner inbox PWA; Better Auth email OTP + organization per site; own Drizzle schema, least-privilege role                       |
| Notifications         | Outbox → Resend or Postmark (React Email EN/AR), Web Push, `wa.me` buttons; demo-mode recipient rewrite                                                                |
| Spam                  | Honeypot + time trap, Turnstile (server-verified), `RateLimiterPostgres`, Zod 4; no uploads in v1                                                                      |
| Arabic                | Logical Tailwind, next-intl 4, `{en, ar}` props in one tree, hide missing locales, Tiptap direction, curated font pairs, `ar-AE-u-nu-latn`, DeepL/LLM with review gate |

```
staff (IP allowlist / VPN)
   └─► Studio: Next.js + Payload + Puck ──► Postgres (studio schema) + R2 media
          │ publish/demo job
          ▼
       Builder worker ──► R2 sites/{siteId}/{versionId}/ (write-once)
                                   ▲
visitors ─► Cloudflare for SaaS (UAE PoPs) ─► Caddy: host → live_version_id → files
static-site forms ─► Requests service (forms API + owner inbox PWA) ─► Postgres (requests schema)
                                                  └─► outbox → email / Web Push / wa.me
```

## 2. Two alternative combinations

**Alternative 1: "Faster to first site" (dynamic renderer first, static later).** Keep Puck, Payload, the D2 data model, the registry and the requests service. Replace E2 with E1: one **read-only** multi-tenant Next.js renderer with no write credentials. It resolves the Host header to `live_version_id` and serves version-keyed routes (`/_v/{versionId}/{locale}/…`) behind Caddy on-demand TLS, with Cloudflare optional. Demos become token-gated dynamic previews.

- **Saves:** roughly 2–4 weeks (estimate) of builder-worker, storage and edge work.
- **Costs:** every customer domain runs a Next.js server exposed to the CVE stream above, so you owe a same-day patch SLA. "Frozen" then depends entirely on component versioning plus a regression run before every engine deploy.
- **Choose it when:** one developer must put a paying site live within about 3–4 months and can commit to same-day patching.
- **Exit path:** migrate to static within 6–12 months. The snapshots are identical, so the migration is additive.

**Alternative 2: "More off-the-shelf" (WordPress Multisite).** Stack:

- an Arabic-first block theme written with logical CSS;
- block patterns as the section library;
- template subsites cloned with NS Cloner;
- Polylang Pro for EN/AR;
- WooCommerce in catalog mode with a no-payment quote plugin such as Quotes for WooCommerce ([plugin](https://wordpress.org/plugins/quotes-for-woocommerce/));
- a booking plugin with manual approval such as Bookly ([Bookly](https://support.booking-wp-plugin.com/hc/en-us/articles/212369629-Pending-Appointments));
- a small custom plugin for the owner inbox and roles;
- managed hosting with a WAF and virtual patching.

Expected effort is about 4–8 weeks plus 1–3 weeks of inbox glue (estimates).

- **Choose it when:** you need a portfolio live within about two months, the team is comfortable in PHP, and you accept these costs:
  - "frozen" covers content only, unless you copy themes per site;
  - sites have no site-level versioned rollback;
  - patching is weekly, and for exploited flaws hourly;
  - the stack leaves TypeScript/Next.js.
- **Why WordPress rather than Webstudio Cloud:** Webstudio Cloud is faster still, but it is not self-hosted and its RTL model does not fit Arabic-first work.

A variant of the recommended stack, not a third combination: swap Payload for **Drizzle 0.45 + Better Auth + shadcn/ui** (C2) if Figma's stewardship is unacceptable. It adds about 3–5 weeks (estimate) and uses one auth system for staff and owners.

## 3. Effort and timeline for 1–2 developers

No source benchmarks this scope, so **every figure below is an estimate.** The figures consolidate the research notes' judgement-based ranges and add my own where the notes had none (publishing pipeline; regression gate and hardening). Two developers compress the total by about 35–40%, not 50%, because of integration overhead (the modules note's estimate).

| Workstream                                                                                     | One developer (weeks)      | Basis                                                   |
| ---------------------------------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------- |
| Foundation: monorepo, Payload collections, tenancy, roles, R2, CI                              | 1–2                        | Backend note                                            |
| Editor: Puck integration, ~15 sections with tokens and variants                                | 2–3                        | Editor note                                             |
| Bilingual editing, RTL spike, media picker                                                     | 2–2.5                      | Editor note                                             |
| Templates: clone, save-as-template, upcasters, snapshots                                       | 1.5–2                      | Editor note + my estimate                               |
| Publishing: builder worker, version folders, pointer and rollback, demo links, domains and TLS | 3–5                        | My estimate                                             |
| Modules, form pipeline, inbox PWA, notifications, PDPL hygiene                                 | 12–17                      | Modules note component sum                              |
| Visual regression gate, backups, monitoring, hardening                                         | 1.5–2.5                    | My estimate                                             |
| **Total**                                                                                      | **~23–34 developer-weeks** | ≈ 5.5–8 months for one developer; ≈ 14–22 weeks for two |

| Phase (if work starts early October 2026) | Scope                                                                                                                                                  | One developer                                | Two developers                                 |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------- | ---------------------------------------------- |
| 0: spikes (inside phase 1)                | Puck RTL and bilingual editing; payload-puck + multi-tenant + Next 16.3; static export of one site; Caddy `ask` + Cloudflare for SaaS on a test domain | Weeks 1–2                                    | Week 1                                         |
| 1: first live site                        | Foundation, ~10 sections, templates and clone, static publish + domains + rollback, Business Display, enquiries inbox, email                           | ~16–24 wks (done late Jan to late Mar 2027)  | ~10–15 wks (done mid-Dec 2026 to mid-Jan 2027) |
| 2: full module set                        | Booking → Services/Catalog → Orders; PDPL tooling; regression gate; save-as-template polish                                                            | +7–10.5 wks (done mid-Mar to early Jun 2027) | +4.5–7 wks (done mid-Jan to early Mar 2027)    |
| 3: add-ons                                | WhatsApp Cloud API (1.5–3 wks, longer calendar time for Meta approvals); Arabic editor chrome; customer self-service                                   | As needed                                    | As needed                                      |

These calendar dates exclude holidays and client work, so treat them as best case. The platforms research note gave a coarser range of about 3–5 months to an MVP for "editor library + own CMS". That figure is also unsourced, and it is consistent with the two-developer figures here.

## 4. Key risks and mitigations

| Risk                                        | Why it matters                                                                                                | Mitigation                                                                                                                                      |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Puck pre-1.0 churn and bus factor           | Three releases with upgrade guides; npm scope move; one dominant maintainer                                   | Pin exact versions; own the data envelope; keep sections plain React so `<Render>` is replaceable; upgrade quarterly behind the regression gate |
| Bilingual editing and RTL in Puck unproven  | No content i18n; RTL undocumented; drag-and-drop reworked Jul–Aug 2026                                        | Week-one spike; fallback to custom `{en, ar}` fields; staff chrome stays English                                                                |
| Payload stewardship and v4 migration        | Figma-owned; paid premium features; v4 raises Node, Next and TypeScript floors and flips access defaults      | Adopt v4 defaults now; plain-TS services; requests data outside Payload; budget a migration window in 2027 (~1–2 wks, estimate); C2 as exit     |
| payload-puck immaturity                     | v0.9.1, single vendor; localization and multi-tenancy undocumented; needs a manual Tailwind build since 0.8.0 | Vendor it or write your own document view                                                                                                       |
| Next.js CVE cadence                         | Five release events in ~10 months; four critical RCEs                                                         | Static customer sites; studio behind an allowlist; least-privilege requests service; same-day patch SLA for public servers; advisory alerts     |
| Engine change silently alters a frozen site | Rebuilds render old JSON with new code                                                                        | Versioning policy, upcasters, regression diffs; promote only clean rebuilds; previous version one click away                                    |
| Edge and domain dependencies                | Cloudflare apex needs Enterprise or flattening; Let's Encrypt allows 5 failures per identifier per hour       | CNAME to your own hostname; Caddy fallback; verify DNS before issuance; apex redirect to `www`                                                  |
| UAE latency and regional concentration      | No budget Middle East region; AWS UAE strikes in March 2026                                                   | EU origin + Cloudflare UAE edge; cross-provider backups; UAE-resident variant per contract                                                      |
| PDPL uncertainty and cross-border transfer  | Regulations status contested; EU hosting counts as a transfer                                                 | DPA clause, notices, retention and data-subject tooling; legal review; UAE hosting option for requests data                                     |
| Notification gaps                           | Resend free caps at 100/day; iOS push needs home-screen install; magic links get pre-clicked by scanners      | Paid email tier; email always on; install onboarding; OTP instead of links                                                                      |
| Arabic machine-translation quality          | No rigorous benchmark; customers write in dialect or Arabizi                                                  | Human review gate before Arabic publishes; glossary; show originals in the inbox                                                                |
| Orders scope creep                          | Delivery zones, out-of-stock items, owner edits                                                               | Build Orders last; log every owner edit in `request_events`                                                                                     |
| Future customer self-service                | Payload admin is developer-oriented; editor chrome is English                                                 | Self-service on Puck with the dictionary and permissions API; MIT licences avoid AGPL network-use obligations                                   |

## 5. Decisions for you to make

Mark one option per row. ★ marks the recommendation.

| #     | Decision                | Options                                                                                                                                                                                                                     |
| ----- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A     | Overall architecture    | ☐ **A1 ★** Embeddable editor + own data layer · ☐ A2 Adopt/fork Webstudio, Plasmic or GrapesJS/Silex · ☐ A3 WordPress Multisite · ☐ A4 Per-customer code copies (not recommended)                                           |
| B     | Visual editor           | ☐ **B1 ★** Puck · ☐ B2 ChaiBuilder core · ☐ B3 GrapesJS core + React renderer                                                                                                                                               |
| C     | Backend / data layer    | ☐ **C1 ★** Payload 3.x (with guardrails) · ☐ C2 Custom Drizzle/Prisma + Better Auth · ☐ C3 Strapi 5 · ☐ C4 Directus 12                                                                                                      |
| D1    | Template/site model     | ☐ Template = tenant · ☐ **★** Versioned document envelope with immutable versions · ☐ Live-linked templates (defer)                                                                                                         |
| D2    | Media on clone          | ☐ Copy objects per site · ☐ **★** Shared content-addressed blobs + per-site metadata · ☐ Shared stock collection only                                                                                                       |
| D3    | Component versioning    | ☐ Upcasters only · ☐ **★** Upcasters + side-by-side visual versions + explicit per-site upgrade · ☐ Per-site engine pinning                                                                                                 |
| D4    | Regression gate         | ☐ **★** Playwright in Docker, all live sites × EN/AR × mobile/desktop · ☐ Hosted service (not evaluated) · ☐ Section gallery only                                                                                           |
| E1    | Rendering               | ☐ Multi-tenant dynamic · ☐ **★** Hybrid + Next static export per version · ☐ Hybrid + Astro 6                                                                                                                               |
| E2    | Domains / TLS           | ☐ Caddy on-demand only · ☐ **★** Cloudflare for SaaS + Caddy origin/fallback · ☐ Traefik via Coolify/Dokploy                                                                                                                |
| E3    | Demo links              | ☐ **★** Static demo build on a wildcard preview domain · ☐ Token-gated dynamic preview                                                                                                                                      |
| E4    | Hosting                 | ☐ **★** EU VPS + Cloudflare UAE edge + R2 · ☐ UAE hyperscaler · ☐ Split: UAE region for requests data only                                                                                                                  |
| F1    | Module system           | ☐ **★** Code registry + `site_modules` · ☐ Feature-flag service · ☐ Package/plugin per module                                                                                                                               |
| F2    | Inbox placement         | ☐ **★** Separate public requests service · ☐ Route inside studio app · ☐ Owners in Payload admin                                                                                                                            |
| F3    | Owner login             | ☐ **★** Email OTP (Better Auth) · ☐ Magic link · ☐ WhatsApp/SMS OTP                                                                                                                                                         |
| F4    | Notifications v1        | ☐ **★** Email + Web Push + `wa.me` · ☐ Add WhatsApp Cloud API now · ☐ Add SMS                                                                                                                                               |
| F5    | Email provider          | ☐ **★** Resend or Postmark (either fits) · ☐ Amazon SES (cheapest, UAE region, more DIY)                                                                                                                                    |
| F6    | Spam protection         | ☐ **★** Honeypot + Turnstile + Postgres rate limit + Zod · ☐ hCaptcha · ☐ Self-hosted proof-of-work (not researched)                                                                                                        |
| G1    | RTL styling             | ☐ **★** Logical-first Tailwind 4.3 + shadcn `rtl` · ☐ Physical classes + `rtl:` overrides                                                                                                                                   |
| G2    | i18n library            | ☐ **★** next-intl 4 · ☐ Paraglide JS 2 · ☐ Hand-rolled dictionaries                                                                                                                                                         |
| G3    | Bilingual content model | ☐ **★** Shared tree + `{en, ar}` props + per-locale envelope · ☐ Tree per locale · ☐ Payload localized JSON                                                                                                                 |
| G4    | Missing translations    | ☐ **★** Hide locale until complete · ☐ Fall back to English                                                                                                                                                                 |
| G5    | Arabic slugs            | ☐ **★** Shared English slugs + optional Arabic slug · ☐ Arabic slugs always                                                                                                                                                 |
| G6    | Fonts                   | ☐ **★** Curated pairs (default Alexandria + Noto Kufi Arabic; also IBM Plex pair; Cairo/Readex single family) · ☐ Free font choice                                                                                          |
| G7    | Machine translation     | ☐ **★** DeepL + LLM with human review gate · ☐ DeepL only · ☐ None                                                                                                                                                          |
| G8    | RTL testing             | ☐ **★** Playwright EN/AR matrix + semantic assertions + physical-class lint · ☐ Manual QA                                                                                                                                   |
| Stack | Overall combination     | ☐ **★** Recommended (Puck + Payload + static hybrid) · ☐ Alternative 1: faster, dynamic renderer first · ☐ Alternative 2: WordPress Multisite · ☐ Variant: recommended with custom Drizzle + Better Auth instead of Payload |
