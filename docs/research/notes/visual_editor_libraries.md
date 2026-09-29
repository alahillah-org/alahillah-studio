# Open-source React/TypeScript section-based visual page editors to embed in an internal "Canva for websites" studio (state as of 29 Sep 2026)

Method note: repo metadata (stars, license, last push, releases) was pulled live from the GitHub REST API and npm registry/downloads API on 2026-09-29; npm download figures cover 2026-08-29 to 2026-09-27. Anything dated before 2025 is flagged "(pre-2025, possibly outdated)".

## 1. License and commercial restrictions

### Takeaway
Only Puck (MIT), GrapesJS core (BSD-3), Craft.js (MIT), ChaiBuilder core (BSD-3), TinaCMS (Apache-2.0) and Payload (MIT) give you a free, self-hostable embeddable editor. Builder.io and Makeswift keep their editors closed and hosted. Plasmic Studio, Webstudio and Easyblocks are AGPL. GrapesJS Studio SDK, Puck AI/Cloud, ChaiBuilder "Pro" and Payload's Visual Editor are paid add-ons on top of open cores.

### Cited Findings
- **Puck**: the editor is MIT, "suitable for both internal systems and commercial applications" — [Puck README](https://github.com/puckeditor/puck). Puck Cloud (AI Copilot/API) is paid: pay-as-you-go at token cost + 20% platform fee; Launch $199/mo (BYOK, 0% fee); Growth $799/mo; Enterprise custom with on-prem/single-tenant — [Puck pricing](https://puckeditor.com/pricing). The Puck AI docs describe it as an agent that generates pages from your existing component config, sold through Puck Cloud. No self-hosted AI option is mentioned — [Puck AI overview](https://puckeditor.com/docs/ai/overview).
- **GrapesJS core**: BSD-3-Clause, free for commercial use with no per-seat fees — [GrapesJS Studio SDK search summary / grapesjs.com](https://grapesjs.com/sdk). The GitHub API reports the license as "NOASSERTION", so the SPDX detection fails, but the project is described as BSD-3 — [GitHub repo](https://github.com/GrapesJS/grapesjs); [dev.to (Feb 2025, Puck-authored)](https://dev.to/fede_bonel_tozzi/top-5-page-builders-for-react-190g).
- **GrapesJS Studio SDK** (npm license: "SEE LICENSE IN LICENSE.md") is a separate commercial product. It needs a license to run on a public domain, but "you can still use all the Studio features in localhost without a license", and the license is tied to the domains you configure — [Studio SDK Licenses doc](https://app.grapesjs.com/docs-sdk/overview/licenses). Plans: Free $0 (1,000 sessions/mo, 1 domain, 100 MB storage, Studio branding); Startup $200/mo; Business $2,000/mo; Enterprise custom — [Studio SDK pricing](https://grapesjs.com/sdk/pricing). **Conflict:** the fetched pricing page lists Startup at 20,000 sessions and Business at 50,000 sessions, but a search summary attributed 20,000 sessions to Business. Verify directly — [Studio SDK pricing](https://grapesjs.com/sdk/pricing).
- **Craft.js**: MIT — [GitHub](https://github.com/prevwong/craft.js).
- **Easyblocks**: AGPL-3.0 — [GitHub](https://github.com/easyblockshq/easyblocks).
- **Builder.io**: the SDKs (e.g. `@builder.io/sdk-react`) are MIT, but Builder.io staff say "the main things that are closed source are our APIs and our drag and drop editor", and self-hosting is "not an option we offer" (Sept 2022, pre-2025, possibly outdated; no later reversal found) — [Builder.io forum](https://forum.builder.io/t/is-builder-io-open-source-software-can-we-self-host/2634). Mitosis (MIT, 14.4k stars) is a component compiler, not a visual editor — [GitHub](https://github.com/BuilderIO/mitosis).
- **Plasmic**: the GitHub API reports MIT, but the README says "All content outside of `platform/` is licensed under the MIT license… `platform/` is licensed under the AGPL". So the Studio/server is AGPL — [Plasmic README](https://github.com/plasmicapp/plasmic). Plasmic staff (Nov 2025) confirm "You are able to self-host Plasmic Studio locally or on a remote server" — [Plasmic forum](https://forum.plasmic.app/t/is-plasmic-studio-open-source-and-can-i-self-host/11224).
- **Webstudio**: AGPL-3.0. Sites built with it don't inherit AGPL, but modifications to the builder exposed over a network must be open-sourced — [GitHub](https://github.com/webstudio-is/webstudio); [search summary of opentechhub](https://www.opentechhub.io/webstudio/).
- **Onlook**: Apache-2.0 — [GitHub](https://github.com/onlook-dev/onlook).
- **TinaCMS**: Apache-2.0 — [GitHub](https://github.com/tinacms/tinacms).
- **Payload**: MIT — [GitHub](https://github.com/payloadcms/payload). The on-page **Visual Editor** (click-to-edit, drag-to-reorder blocks on the live site) is listed as an **enterprise-only** feature — [Payload 4.0 blog, 9 Jun 2026](https://payloadcms.com/posts/blog/payload-40-admin-ui-redesign-tanstack-mcp-and-more); [DXP Scorecard](https://www.dxpscorecard.com/platform/payload-cms).
- **Makeswift**: the runtime SDK is MIT (248 stars) — [GitHub](https://github.com/makeswift/makeswift). The builder is Makeswift's hosted product. You can self-host the *Next.js site* ("custom host"), but editing happens in Makeswift — [Makeswift docs intro](https://docs.makeswift.com/product/docs/getting-started/introduction). BigCommerce acquired Makeswift in Q3 2023 — [Makeswift blog](https://www.makeswift.com/blog/makeswift-is-joining-bigcommerce); [folio3 summary](https://ecommerce.folio3.com/blog/bigcommerce-acquired-makeswift-no-code-powerhouse-joins-e-commerce-giant/).
- **ChaiBuilder**: the core (`chaibuilder/core`, "chaicore") is BSD-3-Clause — [GitHub LICENSE](https://github.com/chaibuilder/core). The site sells paid tiers: Solo $99/yr (3 domains), Studio $399/yr (unlimited domains), Agency $899/yr (custom branding), plus Enterprise — [ChaiBuilder Next.js page](https://www.chaibuilder.com/nextjs-website-builder). The paid "chaipro" extensions add "roles, revisions, multilingual, redirects, media management, advanced AI, and multi-tenancy" — [ChaiBuilder features](https://www.chaibuilder.com/product/features).

### Inferences
- For a 1–2 dev agency wanting zero licensing risk, Puck and GrapesJS core are the cleanest. Payload (as a backend) is also clean.
- AGPL (Plasmic Studio, Webstudio, Easyblocks) is legally workable for an internal-only tool, where no network exposure to third parties means no source disclosure. It becomes a concern once customer self-service arrives, because customers would then be using the modified software over a network.
- ChaiBuilder's "open core" puts multilingual (critical for EN/AR) and revisions in the paid tier, so the "free" path may not cover this use case. The paid tiers are cheap, though ($399/yr unlimited domains).
- The GrapesJS Studio SDK free tier (1 domain, Studio branding, 1,000 sessions) might technically cover one internal studio domain. Anything white-label costs $200+/mo.

### Gaps
- The definition of a GrapesJS Studio SDK "session", and whether license validation needs ongoing connectivity to GrapesJS cloud, were not stated on the pages fetched.
- Whether ChaiBuilder paid tiers are required for its `i18nProps` feature (shown in the BSD core README) vs. the "multilingual" pro extension was not resolved. The two sources appear to conflict (see Q6/Q8).
- Makeswift pricing was not retrieved.

## 2. Maintenance activity and maturity (as of Sep 2026)

### Takeaway
Puck is the most actively developed React-native, embeddable, section-oriented editor: 13.4k stars, ~800k monthly downloads on the new `@puckeditor/core` scope, and releases roughly every 1–2 months through Aug 2026. GrapesJS is the most widely used overall. Craft.js (last release Feb 2025) and Easyblocks (last push Aug 2024) are effectively dormant.

### Cited Findings
- **Puck**: 13,388 stars; last push 2026-09-29; 199 open issues — [GitHub](https://github.com/puckeditor/puck). Release history: v0.18.0 (2025-01-22, new DnD engine), v0.19.0 (2025-06-05, Slots API), v0.20.0 (2025-08-14, inline text editing), v0.21.0 (2026-01-14, AI page generation, rich text, Plugin Rail, move to `@puckeditor` npm scope), v0.22.0 (2026-06-25, theming), v0.23.0 (2026-08-07, new DnD behaviours, draggable outline, Dictionary API) — [Puck releases](https://github.com/puckeditor/puck/releases). Still pre-1.0.
- **Puck downloads**: `@puckeditor/core` 803,977/month; the old `@measured/puck` (deprecated: "Puck has moved. Please use @puckeditor/core") still gets 629,662/month — [npm @puckeditor/core](https://www.npmjs.com/package/@puckeditor/core); [npm @measured/puck](https://www.npmjs.com/package/@measured/puck).
- **Puck bus factor**: the top contributor is chrisvxd with 1,696 contributions, next FedericoBonel with 135 — [GitHub contributors](https://github.com/puckeditor/puck/graphs/contributors). Puck Cloud (AI, versioned page datastore, multiplayer) is the commercial backing — [search summary / puckeditor.com](https://puckeditor.com/). No named production customers were found on the Puck pricing or blog pages fetched — [Puck pricing](https://puckeditor.com/pricing).
- **GrapesJS**: 26,281 stars; v0.23.6 released 2026-08-26 (weekly-to-biweekly patch cadence in Jul–Aug 2026); `grapesjs` 1,321,213 downloads/month; `@grapesjs/studio-sdk` 40,652/month, latest 1.2.1 (2026-08-27) — [GitHub releases](https://github.com/GrapesJS/grapesjs/releases); [npm grapesjs](https://www.npmjs.com/package/grapesjs); [npm studio-sdk](https://www.npmjs.com/package/@grapesjs/studio-sdk).
- **Craft.js**: 8,755 stars; last release `@craftjs/core@0.2.12` on 2025-02-14 (the last commit that day was "feat: add support for react 19"). No commits on any branch since — [GitHub](https://github.com/prevwong/craft.js). 228 open issues; still 246,036 downloads/month — [npm](https://www.npmjs.com/package/@craftjs/core). A 2026 article claims Craft.js is "still being maintained as of September 2026" — [gjs.market](https://gjs.market/craftjs-alternative). This is **contradicted** by the GitHub data (19 months without a commit).
- **Easyblocks**: 580 stars; no GitHub releases; last push 2024-08-15; `@easyblocks/core` 1,113 downloads/month — [GitHub](https://github.com/easyblockshq/easyblocks).
- **Builder.io SDKs**: `@builder.io/sdk-react@5.2.15` released 2026-09-29; 95,693 downloads/month — [GitHub](https://github.com/BuilderIO/builder).
- **Plasmic**: 7,049 stars; pushed 2026-09-29; `@plasmicapp/loader-nextjs` 33,694 downloads/month — [GitHub](https://github.com/plasmicapp/plasmic).
- **Webstudio**: 9,000 stars; 0.302.0 released 2026-09-28 (several releases a week) — [GitHub releases](https://github.com/webstudio-is/webstudio/releases).
- **Onlook**: 26,831 stars; last tagged release v0.2.32 (2025-07-17); last commit 2026-07-22. README (2026): "This is the open-source visual editor that started Onlook (Next.js + Tailwind). The hosted product we're building next… is in early access via the waitlist" — [GitHub](https://github.com/onlook-dev/onlook).
- **TinaCMS**: 13,813 stars; `tinacms@3.14.1` released 2026-09-23; 225,428 downloads/month — [GitHub](https://github.com/tinacms/tinacms).
- **Payload**: 45,020 stars; v3.90.2 released 2026-09-23; v4.0.0-canary.37 (2026-09-24); v4 beta line started 2026-04-22 — [GitHub releases](https://github.com/payloadcms/payload/releases); [buildwithmatija](https://www.buildwithmatija.com/blog/payload-4-0). The 4.0 blog says "Payload and Figma are becoming more connected" — [Payload blog, 9 Jun 2026](https://payloadcms.com/posts/blog/payload-40-admin-ui-redesign-tanstack-mcp-and-more).
- **Makeswift**: 248 stars; `@makeswift/runtime@0.28.9` (2026-08-14); 17,772 downloads/month — [GitHub](https://github.com/makeswift/makeswift).
- **ChaiBuilder**: the old `chaibuilder/sdk` repo is archived. `@chaibuilder/sdk` is at 4.0.0-beta.51 (2026-03-16) with 3,281 downloads/month — [npm](https://www.npmjs.com/package/@chaibuilder/sdk). Active development moved to `chaibuilder/core` (483 stars, pushed 2026-09-28). It is consumed via **git subtree**, not npm: `chaicore` was not found on the npm registry — [GitHub core](https://github.com/chaibuilder/core).

### Inferences
- Puck's cadence and download growth make it the "safe default" React editor in 2026. Its main maturity risks are pre-1.0 breaking changes (0.19, 0.20 and 0.21 each came with upgrade guides) and concentration on one lead maintainer.
- Craft.js and Easyblocks should be treated as abandoned for a greenfield 2026 build.

### Gaps
- GitHub commit-activity stats endpoints returned empty (still computing), so exact 52-week commit counts are unavailable.
- No independent list of Puck production users was found. Earlier Puck was built by the UK agency Measured (repo previously `measuredco/puck`), but no source fetched in this session confirms the current corporate entity or funding.

## 3. Data model: serializable JSON, deep-copy/clone, versioning

### Takeaway
Puck, Craft.js, GrapesJS (project JSON), ChaiBuilder (blocks in DB) and Easyblocks all store the page as a serializable tree. Puck's `{root, content, zones}` JSON with typed props is the simplest to deep-copy for "Use template" and "Save as template". Tina (Markdown/MDX in git), Onlook (source code) and Webstudio/Plasmic (their own platform DBs) are poorer fits.

### Cited Findings
- **Puck**: "You own your data and there's no vendor lock-in" — [Puck README](https://github.com/puckeditor/puck). Pages export as JSON "with a clean, easy-to-migrate schema" — [opensourcealternatives.to](https://www.opensourcealternatives.to/item/puck). v0.19 added `walkTree` "for recursively traversing and updating the entire data payload, or just a single ComponentData node", plus a Metadata API — [Puck v0.19.0 release](https://github.com/puckeditor/puck/releases/tag/v0.19.0). `onPublish(data)` / `onChange(data)` callbacks hand you the JSON to persist — [Puck component API](https://puckeditor.com/docs/api-reference/components/puck). v0.16 added history injection (`initialHistory`) — [Puck v0.16.0 release](https://github.com/puckeditor/puck/releases/tag/v0.16.0) (pre-2025). Puck Cloud sells a "versioned page datastore", so OSS Puck has no built-in storage or versioning — [search summary of puckeditor.com](https://puckeditor.com/); [dev.to (Feb 2025)](https://dev.to/fede_bonel_tozzi/top-5-page-builders-for-react-190g) ("no built-in storage").
- **GrapesJS**: with the React renderer plugin, "Projects can be saved as JSON and later rendered wherever needed" — [GrapesJS blog, 10 Jul 2025](https://grapesjs.com/blog/react-renderer-release). GrapesJS "exports to HTML/CSS" — [dev.to (Feb 2025)](https://dev.to/fede_bonel_tozzi/top-5-page-builders-for-react-190g).
- **ChaiBuilder core**: stores content in SQLite/Postgres via its Next.js server layer, with LibSQL, D1 and better-sqlite3 adapters. Renders "blocks" with `RenderChaiBlocks` — [ChaiBuilder core README](https://github.com/chaibuilder/core); [ChaiBuilder site](https://www.chaibuilder.com/nextjs-website-builder). Revisions are a paid "chaipro" feature — [ChaiBuilder features](https://www.chaibuilder.com/product/features).
- **TinaCMS**: content is Markdown/MDX files in git, under a `/content` folder defined in `tina/config.ts` — [Tina App Router docs](https://tina.io/docs/frameworks/next/app-router).
- **Onlook**: edits the Next.js + Tailwind source code directly ("Craft websites… with AI in Next.js + TailwindCSS") — [Onlook README](https://github.com/onlook-dev/onlook).
- **Builder.io**: content lives in Builder's hosted API and is "retrievable via API but not portable in a clean format" — [Dualite blog (2026)](https://dualite.dev/blogs/builder-io-alternatives).

### Inferences
- With Puck, "Use template" can be as simple as `structuredClone(templateData)`, then regenerating component `id`s with `walkTree` and writing a new row. "Save as template" is the reverse. Versioning is an append-only `page_versions` table (or Payload's built-in versions, if Payload is the backend).
- Onlook's code-as-document model makes cloning a git/file-copy operation. It doesn't fit a DB-backed template library.

### Gaps
- The exact Puck `Data` schema shape (root/content/zones vs. slot-based nesting after 0.19) was not re-verified in this session; see [data model docs](https://puckeditor.com/docs/api-reference/data-model/data).
- GrapesJS project JSON includes CSS rules and component trees. The difficulty of diffing it for versioning was not assessed.

## 4. Custom component support, drag/drop, nested zones/slots, inline editing, field panels

### Takeaway
Puck gives the most complete out-of-the-box section-builder UX for your own typed React components: a component config with typed fields, slots for nesting, inline text and rich-text editing on canvas, a draggable outline, permissions, and a plugin rail. ChaiBuilder core is comparable and Tailwind-native, but has a smaller community. GrapesJS needs more UI work unless you pay for Studio SDK. Craft.js requires building the whole UI yourself.

### Cited Findings
- **Puck features by version**:
  - v0.15 `resolveFields` for dynamic fields; `AutoField` for custom fields (2024, pre-2025) — [v0.15.0](https://github.com/puckeditor/puck/releases/tag/v0.15.0).
  - v0.16 permissions API (toggle drag, duplicate, delete) and ActionBar overrides (2024) — [v0.16.0](https://github.com/puckeditor/puck/releases/tag/v0.16.0).
  - v0.18 new DnD engine "with native support for CSS grid and flexbox" — [v0.18.0](https://github.com/puckeditor/puck/releases/tag/v0.18.0).
  - v0.19 `slot` field type "to nest components using fields", usable with `defaultProps` and `resolveData` — [v0.19.0](https://github.com/puckeditor/puck/releases/tag/v0.19.0).
  - v0.20 inline editing of `text`, `textarea` and `custom` fields "directly in the canvas", FieldTransforms API, custom overlays, resizable sidebars — [v0.20.0](https://github.com/puckeditor/puck/releases/tag/v0.20.0).
  - v0.21 `richtext` field "edited inline in the canvas or in the sidebar", Plugin Rail, `Puck.Layout` — [v0.21.0](https://github.com/puckeditor/puck/releases/tag/v0.21.0).
  - v0.22 editor theming via CSS custom properties; `iframe.syncHostStyles`; root data in `resolveData` — [v0.22.0](https://github.com/puckeditor/puck/releases/tag/v0.22.0).
  - v0.23 DnD `behavior` ("auto" | "static" | "fluid") to reduce layout shift; outline supports reorder, duplicate and delete — [v0.23.0](https://github.com/puckeditor/puck/releases/tag/v0.23.0); [Puck 0.23 blog](https://puckeditor.com/blog/puck-023).
- **Puck with Tailwind**: an official tutorial covers building a page builder with Puck and Tailwind v4 — [Puck blog](https://puckeditor.com/blog/how-to-build-a-react-page-builder-puck-and-tailwind-4). The editor ships a ready UI, unlike GrapesJS where you build much of the UI — [opensourcealternatives.to](https://www.opensourcealternatives.to/item/puck); [dev.to (Feb 2025)](https://dev.to/fede_bonel_tozzi/top-5-page-builders-for-react-190g).
- **ChaiBuilder core**: `registerChaiBlock(Component, { type, label, group, props: registerChaiBlockProps({...}), i18nProps: [...], aiProps: [...] })` registers React components "with typed props schemas". It also has containers via `wrapper: true`, `dataProvider` for async data, slots/sidebar panels/hooks, and RJSF widgets for fields. Requires Next.js ≥15.3, React ≥19, Tailwind 4 — [ChaiBuilder core README](https://github.com/chaibuilder/core).
- **GrapesJS**: the React Renderer plugin (10 Jul 2025) lets you visually edit your own React components. It "can be installed as a plugin into the Open Source version of GrapesJS" — [GrapesJS blog](https://grapesjs.com/blog/react-renderer-release); [Studio SDK React docs](https://app.grapesjs.com/docs-sdk/plugins/custom-renderer/react). GrapesJS weaknesses: "time-consuming setup, complex API, JavaScript-focused (not React-native)" — [dev.to (Feb 2025, Puck-authored, biased)](https://dev.to/fede_bonel_tozzi/top-5-page-builders-for-react-190g).
- **Craft.js**: a React framework for building editors that "requires you to implement yourself" many features GrapesJS provides — [gjs.market (GrapesJS-ecosystem vendor, biased)](https://gjs.market/craftjs-alternative).
- **Easyblocks**: the editor handles "drag&drop, nested selections, inline rich text, responsive styling fields" via "No-Code Components" — [Easyblocks README](https://github.com/easyblockshq/easyblocks) (last updated 2024).
- **Payload blocks + Live Preview**: editing happens in admin-panel forms with a live iframe preview. On-canvas click-to-edit and drag-reorder are in the enterprise Visual Editor only — [Payload 4.0 blog](https://payloadcms.com/posts/blog/payload-40-admin-ui-redesign-tanstack-mcp-and-more); [DXP Scorecard](https://www.dxpscorecard.com/platform/payload-cms). A community plugin also exists — [pemedia/payload-visual-editor](https://github.com/pemedia/payload-visual-editor).
- **TinaCMS**: editors "click on text directly on their live page and edit it in a sidebar that updates the preview in real time" — [Lucky Media review 2026](https://www.luckymedia.dev/insights/tina-cms).

### Inferences
- For a *section-based, not freeform* editor, Puck maps directly. Each section becomes a Puck component with typed fields, variant is a `select`/`radio` field, and `permissions`/`resolvePermissions` lock down what staff can do. Slots can be kept off the page root (or restricted to specific sections) to stay "section-only". The 0.23 outline gives drag-to-reorder of sections outside the canvas.
- ChaiBuilder and GrapesJS lean toward Tailwind-class/CSS styling per block, which is more freeform than wanted. You would need to disable style panels.

### Gaps
- Puck's `allow`/`disallow` restrictions for slot/root children were not re-verified in this session.
- A ChaiBuilder inline text editing UX demo was not reviewed.

## 5. Responsive handling

### Takeaway
Puck does not do per-breakpoint visual editing. Responsiveness comes from your components (Tailwind responsive classes), and the editor gives viewport-switch previews. That is exactly the "responsive automatically" model the brief wants. GrapesJS, Webstudio, ChaiBuilder and Easyblocks expose breakpoint/style editing, which adds freedom and complexity.

### Cited Findings
- **Puck** `viewports` prop defaults: Small 360px, Medium 768px, Large 1280px, plus full-width "100%" — [Puck component API](https://puckeditor.com/docs/api-reference/components/puck). The preview renders in an iframe by default (`iframe.enabled: true`), with host styles mirrored in (`syncHostStyles: true`) — [Puck component API](https://puckeditor.com/docs/api-reference/components/puck).
- **Easyblocks** offers "responsive styling fields" — [Easyblocks README](https://github.com/easyblockshq/easyblocks).
- **ChaiBuilder** styles blocks with Tailwind classes (`stylesProp("rounded-md p-4 bg-blue-50")`) and has site-wide design tokens and a theme system — [ChaiBuilder README](https://github.com/chaibuilder/core); [ChaiBuilder features](https://www.chaibuilder.com/product/features).

### Inferences
- The iframe preview matters for RTL and Tailwind: Tailwind `rtl:`/logical utilities (`ps-*`, `ms-*`) need `dir="rtl"` on an ancestor inside the iframe. With Puck you would set `dir`/`lang` on the root component's wrapper, or via the `iframe` override, which gives access to the iframe document (added v0.16) — [v0.16.0](https://github.com/puckeditor/puck/releases/tag/v0.16.0).

### Gaps
- Whether ChaiBuilder exposes per-breakpoint class editing to end users could not be confirmed.

## 6. RTL/Arabic support (editor UI and canvas) and editor-UI i18n

### Takeaway
No candidate documents first-class RTL for the editor chrome. Puck has the strongest concrete record: RTL drag-and-drop and styling fixes shipped in Jan 2025 after an Arabic-context bug report, and a Dictionary API (v0.23, Aug 2026) now translates the editor UI. Its docs still don't mention `dir`/RTL, and the DnD engine was reworked again in July–Aug 2026, so RTL must be tested. GrapesJS and Payload have open or historical RTL bugs. Tina fixed RTL field labels in 2023.

### Cited Findings
- **Puck**:
  - Issue #595 "RTL support" (opened 2024-09-03) asked for `-inline` logical CSS properties — [#595](https://github.com/puckeditor/puck/issues/595).
  - Issue #844 (2025-01-27): with `dir=rtl`, DnD worked in 0.17 but broke in 0.18.1 — [#844](https://github.com/puckeditor/puck/issues/844).
  - PR #861 "Fix RTL support" (closed 2025-01-30): "Account for rtl in directional dnd… Address general RTL styling issues", closing #844 and #595 — [#861](https://github.com/puckeditor/puck/pull/861).
  - Issue #529 (drawer should drop to the right when `dir=rtl`) closed 2025-07-17 — [#529](https://github.com/puckeditor/puck/issues/529).
  - Issue #1316 (Sept 2025) requested i18n for teams needing "German, Polish, Arabic" and to "opt into RTL layout" — [#1316](https://github.com/puckeditor/puck/issues/1316).
  - This led to PR #1718 "Add dictionary" (closed 2026-07-02) — [#1718](https://github.com/puckeditor/puck/pull/1718). It shipped in v0.23 (2026-08-07) as a `dictionary` prop "to translate or reword every string in the editor UI and switch languages at runtime" — [v0.23.0](https://github.com/puckeditor/puck/releases/tag/v0.23.0).
  - The localization docs say "Puck's default UI uses US English". There are no built-in language packs, integration with react-i18next/next-intl is supported, and component and field labels are translated via config. The docs contain no reference to RTL or `dir` — [Puck localization docs](https://puckeditor.com/docs/integrating-puck/localization). The `<Puck>` API also has no `dir` prop — [Puck component API](https://puckeditor.com/docs/api-reference/components/puck).
  - The 0.23 release post has no RTL/Arabic mention — [Puck 0.23 blog](https://puckeditor.com/blog/puck-023).
  - DnD was reworked in PR #1735 (closed 2026-07-10) and v0.23 (new "static"/"auto" behaviours) — [#1735](https://github.com/puckeditor/puck/pull/1735).
- **GrapesJS**: issue #1122 "[Feature request] Support RTL" (2018, pre-2025) — [#1122](https://github.com/GrapesJS/grapesjs/issues/1122). Issue #4015 "Drag and drop not working well in case of RTL" (2021, closed; pre-2025) — [#4015](https://github.com/GrapesJS/grapesjs/issues/4015). No 2025–26 RTL issues surfaced.
- **Craft.js**: the GitHub search for "rtl" returned no relevant issues — [GitHub search](https://github.com/prevwong/craft.js/issues?q=rtl).
- **Webstudio**: open issue #5335 (2025-07-29) "Use logical properties for padding and margin", i.e. the builder style panel still uses physical properties — [#5335](https://github.com/webstudio-is/webstudio/issues/5335).
- **TinaCMS**: PR #4408 "add rtl support for field labels and descriptions" (Dec 2023, pre-2025) — [#4408](https://github.com/tinacms/tinacms/pull/4408). Issue #621 "Add RTL support" (2020) — [#621](https://github.com/tinacms/tinacms/issues/621).
- **Payload**: issue #9482 "localization drop down isn't respecting RTL layout in arabic" — [#9482](https://github.com/payloadcms/payload/issues/9482). Issue #11162 "Add rtl support to dashboard some elements" — [#11162](https://github.com/payloadcms/payload/issues/11162). Issue #10344: the localization example keeps LTR even when `rtl: true` for Arabic — [#10344](https://github.com/payloadcms/payload/issues/10344). Payload offers an opt-in to right-align input fields when the current locale is RTL — [Payload localization docs](https://payloadcms.com/docs/configuration/localization); [Payload i18n docs](https://payloadcms.com/docs/configuration/i18n).
- **ChaiBuilder**: no RTL mention found on its features page or docs searched — [ChaiBuilder features](https://www.chaibuilder.com/product/features).

### Inferences
- Canvas-side RTL is mostly your responsibility in every option. Because Puck renders your own components in an iframe, `dir="rtl"`/`lang="ar"` on the page wrapper plus Tailwind logical utilities gives correct Arabic rendering. The editor chrome can stay LTR/English for internal staff, which is lower risk.
- Budget 1–3 dev-days for an RTL spike on Puck 0.23. Test drag-and-drop in an RTL canvas (new "auto"/"static" behaviours), the inline richtext caret/selection with Arabic text, and outline ordering. File upstream issues if needed, since the maintainer has previously fixed RTL within ~3 days (#844→#861).
- If Arabic editor chrome is needed later (customer self-service), Puck's dictionary covers strings. Mirroring the editor layout (sidebars left/right) is undocumented and may need CSS overrides via the v0.22 theming variables.

### Gaps
- No source confirms whether Puck's editor chrome renders correctly when the *host page* is `dir="rtl"` after the 0.23 DnD rewrite.
- No RTL evidence at all for Plasmic, Makeswift, Builder.io or ChaiBuilder.
- Not researched: Sanity Presentation and Storyblok RTL. Both are proprietary SaaS in any case; Storyblok is described as proprietary/vendor lock-in in [dev.to (Feb 2025)](https://dev.to/fede_bonel_tozzi/top-5-page-builders-for-react-190g).

## 7. Next.js App Router / RSC integration and rendering saved JSON without shipping the editor

### Takeaway
Puck and ChaiBuilder core both explicitly split an RSC-safe render entry from a client-only editor, so public sites ship only your components. GrapesJS's React renderer supports SSR. Tina needs a server/client split with `useTina` for visual editing.

### Cited Findings
- **Puck**: `<Render>` and `resolveAllData` are RSC-safe. "All other Puck APIs, including the core `<Puck>` component, cannot run in an RSC environment". The recommended pattern is a separate server config without editor-only fields, rendering saved JSON with server `<Render>` — [Puck RSC docs](https://puckeditor.com/docs/integrating-puck/server-components). The official `next` recipe uses App Router and static generation — [Puck README](https://github.com/puckeditor/puck). React 19 has been supported since v0.17 — [v0.17.0](https://github.com/puckeditor/puck/releases/tag/v0.17.0).
- **ChaiBuilder core**: "RSC rendering: `RenderChaiBlocks`, `ChaiPageCSS`, JSON-LD, draft preview". "Never import `chaicore` (the editor entry) from Server Components — it throws. Use `/server` and `/render` on the server" — [ChaiBuilder core README](https://github.com/chaibuilder/core).
- **GrapesJS React renderer**: "supports both client-side rendering and server-side rendering… ideal for Next.js, Remix". RSC specifics are not covered — [GrapesJS blog](https://grapesjs.com/blog/react-renderer-release).
- **TinaCMS**: splits the page into a server component (SSG via `generateStaticParams`) and a client component using `useTina` for the visual editor, and warns about Vercel Data Cache needing `revalidate` — [Tina App Router docs](https://tina.io/docs/frameworks/next/app-router). The Tina backend can be self-hosted on Next.js — [Tina self-hosted backend docs](https://tina.io/docs/reference/self-hosted/tina-backend/nextjs).
- **Easyblocks**: "Fully compatible with… next.js or Remix, but can also render to pure HTML/CSS" (2024) — [Easyblocks README](https://github.com/easyblockshq/easyblocks).

### Inferences
- A Puck architecture fits neatly: the studio app mounts `<Puck>` in a client route, while customer sites (same monorepo or separate deployment) import only the shared component library plus `<Render>` and fetch JSON by domain/slug. Component code is shared through a workspace package.

### Gaps
- Bundle-size figures for Puck `<Render>` vs. the editor were not found.

## 8. Localization of content (per-field EN/AR)

### Takeaway
None of the embeddable editors except ChaiBuilder offer built-in per-field content localization, and ChaiBuilder's may sit in the paid tier. With Puck you design it yourself: either `{en, ar}` field objects with a locale toggle, or one document per locale. Payload has mature field-level localization if used as the backend.

### Cited Findings
- **Puck**: the maintainer's suggested strategies (Nov 2023, pre-2025) were:
  - offload translations to an external CMS via `external` fields;
  - custom fields storing `{ en: "Hello, world", "de": "Hallo, Welt" }` with a language toggle;
  - a plugin adding a language switcher.
  No official best practice was set — [Puck discussion #190](https://github.com/puckeditor/puck/discussions/190). Current docs cover only UI translation, not content — [Puck localization docs](https://puckeditor.com/docs/integrating-puck/localization).
- **ChaiBuilder**: blocks declare `i18nProps: ["message"]` in the BSD core README — [ChaiBuilder core README](https://github.com/chaibuilder/core). The features page lists "multilingual" as a paid chaipro extension — [ChaiBuilder features](https://www.chaibuilder.com/product/features). **These two appear to conflict.**
- **Payload**: built-in field-level localization — [Payload localization docs](https://payloadcms.com/docs/configuration/localization). Live Preview with localized relationships showed default-locale values in issue #5026 — [#5026](https://github.com/payloadcms/payload/issues/5026) (date not checked, possibly pre-2025).

### Inferences
- Recommended Puck pattern for EN/AR: keep **layout shared and text localized**. Create a custom `localizedText`/`localizedRichtext` field type storing `{en, ar}`, plus a root-level "editing locale" toggle (Puck `metadata` or a plugin in the Plugin Rail) that switches which key inline editing writes to. Then use FieldTransforms or render-time selection to pick the locale. `<Render>` receives `locale` and sets `dir`.
  - Alternative: a separate Puck document per locale, cloned from EN. This is simpler but lets layouts drift.
- Estimated extra effort for the shared-layout approach: roughly 3–6 dev-days (an inference, not sourced).

### Gaps
- No public Puck plugin for per-field content localization was found in this session.

## 9. Estimated effort (1–2 devs, ~15 sections) and verdict: best 2–3 fits

### Takeaway
**Recommended: Puck (primary), with a small custom backend or Payload for storage, auth, media and versions.** ChaiBuilder core is the credible Tailwind-native runner-up if you accept a small vendor and possibly pay for Pro multilingual. GrapesJS core with the React renderer is the fallback if you need its maturity and are willing to build more UI. Everything else is either dormant (Craft.js, Easyblocks), closed/hosted (Builder.io, Makeswift, Storyblok, Sanity), not embeddable (Webstudio, Onlook), or a different paradigm (Tina, Payload Live Preview, Plasmic).

### Cited Findings
- Puck: MIT, active through v0.23 (Aug 2026). It has slots, inline and rich-text canvas editing, an outline, permissions, a dictionary, and an RSC `<Render>` — [Puck releases](https://github.com/puckeditor/puck/releases); [Puck RSC docs](https://puckeditor.com/docs/integrating-puck/server-components).
- Puck's pitch includes "gentle learning curve", with weaknesses "no built-in storage, pre-1.0 version status, lacks collaboration features" (Puck-authored, Feb 2025) — [dev.to](https://dev.to/fede_bonel_tozzi/top-5-page-builders-for-react-190g).
- ChaiBuilder core: BSD-3, Next ≥15.3, React 19, Tailwind 4, typed block registry, RSC render, AI via Vercel AI SDK/OpenRouter. 483 stars, git-subtree distribution — [ChaiBuilder core](https://github.com/chaibuilder/core).
- GrapesJS: BSD-3 core, 1.3M downloads/month; the React renderer can be installed into OSS GrapesJS; Studio SDK white-label starts at $200/mo — [GrapesJS blog](https://grapesjs.com/blog/react-renderer-release); [Studio SDK pricing](https://grapesjs.com/sdk/pricing).
- Payload's on-canvas Visual Editor is enterprise-only; OSS Payload offers blocks and Live Preview (form-based) — [Payload 4.0 blog](https://payloadcms.com/posts/blog/payload-40-admin-ui-redesign-tanstack-mcp-and-more).
- Webstudio: "Self-hosting the Builder in production is more difficult and currently not recommended" — [Webstudio self-hosting docs](https://docs.webstudio.is/university/self-hosting).

### Inferences
Comparison summary (fit for this agency; ✓ good / ~ partial / ✗ poor):

| Candidate | License | Active 2026? | JSON doc you own | Own typed React/Tailwind sections | On-canvas inline edit | RSC public render | RTL evidence | Content i18n built-in | Fit |
|---|---|---|---|---|---|---|---|---|---|
| **Puck** | MIT (AI = paid cloud) | ✓ v0.23 Aug-26 | ✓ | ✓ | ✓ (0.20/0.21) | ✓ | ~ fixed Jan-25, undocumented | ✗ (DIY) | **Best** |
| **ChaiBuilder core** | BSD-3 (+paid Pro) | ✓ | ✓ (DB blocks) | ✓ | likely | ✓ | ✗ undocumented | ~ (`i18nProps` / Pro) | Runner-up |
| **GrapesJS + React renderer** | BSD-3 (SDK paid) | ✓ | ✓ project JSON | ~ via plugin | ✓ | ~ SSR | ~ old bugs | ✗ | Fallback |
| Craft.js | MIT | ✗ since Feb-25 | ✓ | ✓ | DIY | DIY | ? | ✗ | Avoid |
| Easyblocks | AGPL | ✗ since Aug-24 | ✓ | ✓ | ✓ | ✓ | ? | ✗ | Avoid |
| Builder.io | Editor closed | ✓ | ✗ hosted | ✓ | ✓ | ✓ | ? | hosted | Not OSS |
| Plasmic | SDK MIT / Studio AGPL | ✓ | ✗ platform DB | ✓ | ✓ | ✓ | ? | ? | Heavy |
| Webstudio | AGPL | ✓ | ✗ | ✗ | ✓ | n/a | ~ | ? | Not embeddable |
| Onlook | Apache-2.0 | ~ | ✗ code | n/a | ✓ | n/a | ? | ✗ | Wrong paradigm |
| TinaCMS | Apache-2.0 | ✓ | ~ MD/JSON in git | ✓ templates | ~ sidebar | ~ client split | ~ 2023 fix | ~ | Content-first |
| Payload blocks + Live Preview | MIT (Visual Editor enterprise) | ✓ | ✓ | ✓ | ✗ (OSS) | ✓ | ~ open bugs | ✓ field-level | Good backend, weak editor |
| Makeswift | Runtime MIT, builder SaaS | ✓ | ✗ hosted | ✓ | ✓ | ✓ | ? | ? | Not self-hosted |

Effort estimates (inference, for 1–2 experienced React/Next devs):
- **Puck**:
  - Working editor with ~15 section components (typed fields, variants, theme tokens via root props or CSS variables): ~2–3 weeks.
  - Persistence, template library clone/save-as-template, and version history: +1 week.
  - EN/AR shared-layout localization plus the RTL spike: +1–1.5 weeks.
  - Media picker (external field or custom field) and publishing: +1 week.
  - Total: roughly 5–7 weeks to production-usable internal tool.
- **ChaiBuilder core**: faster start, since the DB, render, AI and Tailwind styling are built in (~3–5 weeks). There is extra risk from a small vendor and git-subtree upgrades, and you may need Pro ($99–$899/yr) for multilingual and revisions.
- **GrapesJS + React renderer**: ~6–10 weeks. You configure blocks, traits and the UI, and suppress freeform CSS editing to keep it section-based. Studio SDK cuts UI work but adds licensing ($200+/mo for white-label).
- **Craft.js**: 8–12+ weeks, because you build the entire editor UI on an unmaintained core.

Suggested stack: Next.js App Router monorepo, with a shared `@agency/sections` package (Tailwind, logical utilities) used by both the studio (`<Puck>`) and customer sites (`<Render>` in RSC). Store site documents as JSON (Postgres jsonb, or Payload collections with versions and localization). Treat Puck AI/Cloud as optional later.

### Gaps
- No hands-on benchmark or third-party case study (2025–26) comparing Puck vs. ChaiBuilder vs. GrapesJS for Arabic/RTL sites was found.
- Effort figures are reasoned estimates, not sourced.
- Sanity Presentation, Storyblok and Directus Visual Editor were not researched in depth. They are proprietary or source-available SaaS and outside the OSS/self-host requirement.
