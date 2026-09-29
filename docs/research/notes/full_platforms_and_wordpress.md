# Adopt/Fork a Full Website-Builder Platform (Webstudio, GrapesJS/Silex, Plasmic, Builder.io, others) vs WordPress Baseline vs Build

Research date: 2026-09-29. Repo stats come from the GitHub REST API and npm registry, pulled live on 2026-09-29. Anything older than 2025 is flagged **[pre-2025]**. Findings drawn from AI-generated doc answers (GitBook "ask") or third-party summaries are flagged as such.

---

## Q1. License and commercial-use / fork implications

### Takeaway
Only GrapesJS core (BSD-3), Puck (MIT), the Plasmic/Builder.io/Makeswift SDKs (MIT) and Onlook (Apache-2.0) are permissive. Webstudio and Silex are AGPL. So is the Plasmic Studio itself (`platform/`). Webstudio stands out because its published-site runtime packages are also AGPL: every customer site would ship AGPL code, and any changes the agency makes to that runtime would have to be offered as source to site visitors. Builder.io's and Makeswift's editors are proprietary SaaS. GrapesJS "Studio SDK" is a paid, license-keyed product and is not open source.

### Cited Findings
- **Webstudio builder** is AGPL: "Webstudio Builder is distributed under the AGPL license"; "Webstudio Builder is open source, while the overall Webstudio Platform adopts an Open Core model." — [Webstudio FAQ](https://docs.webstudio.is/basics/faq); repo license AGPL-3.0 — [GitHub LICENSE](https://github.com/webstudio-is/webstudio/blob/main/LICENSE)
- Webstudio's self-hosting doc says "both the Builder and the generated site are open-source" — [Webstudio Self-Hosting](https://docs.webstudio.is/university/self-hosting)
- Webstudio's **site runtime packages are AGPL-3.0-or-later** on npm: `@webstudio-is/react-sdk`, `@webstudio-is/sdk` and `@webstudio-is/sdk-components-react` (all v0.302.0), plus `@webstudio-is/cli` (v0.94.0). `@webstudio-is/sdk-components-animation` is **"LicenseRef-Webstudio,Inc-Proprietary"** — [npm registry: @webstudio-is/react-sdk](https://www.npmjs.com/package/@webstudio-is/react-sdk), [npm: @webstudio-is/sdk-components-animation](https://www.npmjs.com/package/@webstudio-is/sdk-components-animation)
- The FAQ says use without modification is allowed under AGPL, and that AGPL "requires any modified versions of the software to be released under the same license when it is used to provide services" — [Webstudio FAQ](https://docs.webstudio.is/basics/faq)
- **GrapesJS core** is BSD-3-Clause (npm `grapesjs` 0.23.6: "BSD-3-Clause"; LICENSE: "Copyright (c) 2017-current, Artur Arseniev") — [npm grapesjs](https://www.npmjs.com/package/grapesjs), [GrapesJS packages/core/LICENSE](https://github.com/GrapesJS/grapesjs/blob/dev/packages/core/LICENSE). GitHub's API reports the license as "NOASSERTION" only because the LICENSE file sits in `packages/core`.
- **GrapesJS Studio SDK** (commercial layer): "A license is essential for running the Studio on a public domain (you can still use all the features locally without it)". Licenses are tied to the deploy domain — [GrapesJS Studio SDK Licenses](https://app.grapesjs.com/docs-sdk/overview/licenses). A third-party aggregator lists session-based tiers: Free (1,000 sessions/mo), Startup $200/mo, Business $2,000/mo, Enterprise custom. I did not verify these prices on grapesjs.com — [G2 Grapes Studio SDK pricing](https://www.g2.com/products/grapes-studio-sdk/pricing)
- **Silex** is AGPL: "Free forever — always free software (AGPL), all features included, no premium tier" — [Silex README](https://github.com/silexlabs/Silex)
- **Plasmic** uses a split license: "All content outside of `platform/` is licensed under the MIT license… `platform/` is licensed under the AGPL" — [plasmicapp/plasmic README](https://github.com/plasmicapp/plasmic). The GitHub API shows "MIT" because it reads only the root LICENSE.md. `@plasmicapp/loader-nextjs` is MIT on npm — [npm @plasmicapp/loader-nextjs](https://www.npmjs.com/package/@plasmicapp/loader-nextjs)
- **Builder.io**: the open repo "houses all of the various SDKs, usage examples, starter projects, and plugins" under MIT. The visual editor is a hosted service that needs an account ("Sign up for a free account"). Nothing in the repo shows the editor is open source or self-hostable — [BuilderIO/builder](https://github.com/BuilderIO/builder). Mitosis (Builder's component compiler) is open source — [Mitosis overview](https://mitosis.builder.io/docs/overview/)
- **Makeswift**: `@makeswift/runtime` is MIT (0.28.9). The repo covers "Makeswift Code Components" (runtime and SDK), not the visual builder — [makeswift/makeswift](https://github.com/makeswift/makeswift), [npm @makeswift/runtime](https://www.npmjs.com/package/@makeswift/runtime)
- **Onlook** is Apache-2.0 — [onlook-dev/onlook](https://github.com/onlook-dev/onlook). **Puck** is MIT — [puckeditor/puck](https://github.com/puckeditor/puck). **Reka** is MIT — [prevwong/reka.js](https://github.com/prevwong/reka.js)

### Inferences
- **Webstudio AGPL exposure has two layers.** (a) If the agency modifies the builder and runs it for its own staff, the AGPL network clause applies only to people who use it over a network, so the practical duty is to offer source to staff. That burden is low. (b) Published customer sites embed the AGPL runtime (`react-sdk`, `sdk-components-react`). If the agency forks or modifies those packages, for example to add proprietary catalog, booking or cart components, the modified source arguably has to be offered to site visitors. A proprietary "secret sauce" component library inside a Webstudio fork is therefore not viable. Business logic should live in separate services or APIs, reached through Webstudio Resources, Webhook Forms or HTML Embed, where the AGPL boundary is clearer. This needs legal review. It is not settled law.
- **Plasmic's AGPL covers only the Studio (`platform/`).** Its MIT loaders and SDKs mean published Next.js sites carry no copyleft. For a code-first Next.js agency, that is a friendlier license shape than Webstudio's.
- **WordPress** (GPLv2+; not re-verified this session) is well understood. Its copyleft is triggered by distribution, so hosting customer sites creates no source-offer duty, and premium builders such as Elementor and Bricks are commercial GPL plugins.
- For a proprietary internal studio, the permissive options are GrapesJS core, Puck, or Plasmic's MIT parts combined with the agency's own editor. The "adopt a full AGPL platform" route costs either openness of modifications or architectural discipline.

### Gaps
- No formal legal opinion was found on whether a Webstudio-generated site's own content or custom embeds count as AGPL "derivative works".
- The Webstudio pricing page returned 403, so it is unverified whether Content mode and other Pro features are paywalled in the self-hosted builder or only on Webstudio Cloud.
- GrapesJS Studio SDK prices come from G2 only, not from the vendor.

---

## Q2. Maintenance activity and maturity (2025–2026)

### Takeaway
Webstudio, GrapesJS, Plasmic, Builder.io SDKs, Puck and Silex are all actively maintained in September 2026. Webstudio ships very frequent 0.x releases. Onlook has pivoted to a hosted, waitlisted product, and its last OSS release was July 2025. Reka looks dormant: last push January 2025. Several core projects are still "0.x", which signals API instability for anyone forking.

### Cited Findings (GitHub REST API / npm, retrieved 2026-09-29)
| Project | Stars | License (repo) | Latest release / activity |
|---|---|---|---|
| [Webstudio](https://github.com/webstudio-is/webstudio) | ~9,000 | AGPL-3.0 | 0.302.0 on 2026-09-28; last push 2026-09-29 |
| [GrapesJS](https://github.com/GrapesJS/grapesjs) | ~26,281 | BSD-3 (packages/core) | v0.23.6 on 2026-08-26; push 2026-09-21 |
| [Silex](https://github.com/silexlabs/Silex) | ~2,989 | AGPL-3.0 | v3.10.0-canary.3 on 2026-09-22 |
| [Plasmic](https://github.com/plasmicapp/plasmic) | ~7,049 | MIT + AGPL `platform/` | no GitHub releases (npm); push 2026-09-29 |
| [Builder.io SDKs](https://github.com/BuilderIO/builder) | ~8,856 | MIT | @builder.io/sdk-vue@5.2.15 on 2026-09-29 |
| [Onlook](https://github.com/onlook-dev/onlook) | ~26,831 | Apache-2.0 | last release v0.2.32 on **2025-07-17**; push 2026-08-25 |
| [Makeswift](https://github.com/makeswift/makeswift) | ~248 | MIT | @makeswift/runtime@0.28.9 on 2026-08-14 |
| [Reka](https://github.com/prevwong/reka.js) | ~807 | MIT | last push **2025-01-16** (dormant) |
| [Puck](https://github.com/puckeditor/puck) | ~13,388 | MIT | v0.23.0 on 2026-08-07 |

- Silex is "maintained by Silex Labs, a non-profit… No investors, no exit strategy, transparent finances (Open Collective)" and is "GrapesJS-based" — [Silex README](https://github.com/silexlabs/Silex)
- Onlook README: "This is the open-source visual editor that started Onlook (Next.js + Tailwind). The hosted product we're building next, for AI-native designers, is in early access via the waitlist" — [Onlook README](https://github.com/onlook-dev/onlook)
- Plasmic self-hosting got attention in 2025. The 2025-09-04 newsletter says the team "significantly improved the manual setup process" and fixed Docker so users can "spin up Plasmic in a container with a single CLI command" — [Plasmic Substack, Sep 4 2025](https://plasmic.substack.com/p/qol-improvements-and-self-hosting). A Plasmic staff member (2025-11-27) wrote: "You are able to self-host Plasmic Studio locally or on a remote server" and "the steps for deploying to a remote server are absolutely the same as for the local environment" — [Plasmic forum](https://forum.plasmic.app/t/is-plasmic-studio-open-source-and-can-i-self-host/11224)
- **WordPress core cadence:** WordPress 7.0 "Armstrong" shipped 2026-05-20 after slipping from an April 9 target. Real-time collaboration, the headline feature, was pulled on 2026-05-08 over stability concerns. 7.0 adds an AI Client/Abilities API, Visual Revisions, a responsive Grid block and new Breadcrumbs/Icons blocks — [DreamHost WP 7.0](https://www.dreamhost.com/blog/wordpress-7-0/), [InMotion WP 7.0 date](https://www.inmotionhosting.com/support/edu/wordpress/wordpress-news/wordpress-7-0-release-date/)
- In 2025 WordPress first cut back to one major release, blaming reduced corporate contributions during the WP Engine dispute. It later scheduled 6.9 for 2025-12-02 — [The Repository: one major release in 2025](https://www.therepository.email/wordpress-scales-back-to-one-major-release-in-2025), [The Repository: 6.9 confirmed](https://www.therepository.email/wordpress-6-9-confirmed-for-late-2025-with-roadmap-on-the-way). Automattic announced reduced sponsored contributions on 2025-01-09 — [Automattic blog](https://automattic.com/2025/01/09/aligning-automattics-sponsored-contributions-to-wordpress/)

### Inferences
- Webstudio's pace (release 0.302 and pushes every day) is good for the upstream but expensive for a fork. Rebasing a customized AGPL fork against a codebase that moves this fast is a continuing cost for 1–2 developers.
- GrapesJS is the most mature and most-starred editor core, but it remains 0.x after ~9 years. Its commercial energy has visibly moved to the proprietary Studio SDK.
- Onlook and Reka should be treated as not viable foundations for a production site factory in 2026.

### Gaps
- Contributor counts and bus-factor for Webstudio or Plasmic were not collected.
- Plasmic's funding and backing status in 2026 was not verified.
- The craft.js repo was not found at `craftjs/craft.js` (404), so its current location and status are unverified.

---

## Q3. Feature fit per platform: templates/clone/save-as-template, section editing, custom components, module toggles, EN/AR RTL, custom domains + SSL, versioning/rollback, forms/inbox

### Takeaway
**Webstudio (Cloud)** comes closest to the desired workflow out of the box. It has project cloning via share links, a marketplace of section/page templates, Content mode with "Content Blocks" of designer-made section templates, custom domains with automatic DNS through Entri, a staging subdomain that is auto-noindexed, and webhook forms. The gaps that matter:
- the self-hosted builder is "not recommended" for production;
- no custom React component types;
- RTL is only a per-element CSS `direction` property, with logical properties still an open issue;
- no documented one-click publish rollback;
- no requests inbox.

**WordPress Multisite** covers clone and save-as-template (NS Cloner), native domain mapping, mature RTL and plugin-based modules. But shared theme and plugin code breaks the "frozen delivered site" requirement unless it is managed, and security upkeep is heavy. **Plasmic** is strongest on custom React components with a Next.js output, but it is an app/UI builder, not a multi-site agency factory. **GrapesJS/Silex** are HTML/CSS editors that need most of the platform built around them.

### Cited Findings — Webstudio
- **Self-hosting scope:** the builder can be self-hosted, but "self-hosting the Builder in production is more difficult and currently not recommended". Published projects export through the CLI (static, or dynamic Remix/React Router) or a download button (static only). Deploy targets: Netlify, Vercel, Docker (Flightcontrol/AWS, Coolify on DigitalOcean or Hetzner), Cloudflare Pages and GitHub Pages — [Webstudio Self-Hosting](https://docs.webstudio.is/university/self-hosting). The "VPS with Docker" guide covers a *built site* (`webstudio build --template docker`) behind Nginx with Let's Encrypt, not the builder — [VPS with Docker](https://docs.webstudio.is/university/self-hosting/vps-with-docker). "CMS and Resources are available when self-hosting the builder and exporting the projects" — [Webstudio FAQ](https://docs.webstudio.is/basics/faq)
- **Cloning / templates:** share links with View permission or higher let recipients "click the Clone button… The project is copied to their account". The docs suggest using this to "build a template marketplace". Share-link types are View (free), Content (paid), Build (free) and Admin (paid) — [Share links](https://docs.webstudio.is/university/foundations/share-links). The Marketplace offers Page, Section and Integration templates inserted into a project, handles token conflicts, and accepts free or paid community contributions — [Marketplace](https://docs.webstudio.is/university/marketplace). Page templates are private to a project, and "Pages created from a template are independent copies. Updating the template later does not update pages that were already created from it" — [Page templates](https://docs.webstudio.is/university/foundations/page-templates)
- **Section-based client editing:** "Content Block enables adding new content… specifically inserting new instances predefined in Templates. Designers can create a library of templates, from little cards to fully built sections, and editors can insert instances of these pre-styled templates." Editors get no Style Panel. Content mode share links are a Pro feature — [Content Block](https://docs.webstudio.is/university/core-components/content-block), [Share links](https://docs.webstudio.is/university/foundations/share-links)
- **Custom components:** "Webstudio does not currently provide a visual workflow for defining new reusable component types; use Slots for reusable project content and HTML Embed for custom code" — [Webstudio Intro](https://docs.webstudio.is/basics/intro)
- **Custom domains/SSL (Cloud):** add the domain in the Publish dialog, then add CNAME and TXT records manually or automatically via Entri. Verification "may take up to 24 hours". Pre-publish checks block errors. Every project gets a `*.wstd.io` subdomain usable as staging, and it is "automatically no-indexed if you add a custom domain" — [Publishing & custom domains](https://docs.webstudio.is/university/foundations/publishing-and-custom-domains)
- **Rollback:** Webstudio's GitBook AI assistant said the docs confirm the CLI and MCP can inspect or list publish jobs and unpublish, but found nothing on publish-history backups or one-click rollback: "rollback would require bringing the Project back to the older state and publishing again". This is an AI-generated doc answer citing [CLI](https://docs.webstudio.is/university/cli) and [Publishing](https://docs.webstudio.is/university/foundations/publishing-and-custom-domains).
- **Forms:** "Webhook Forms enable form submissions to get sent to an email address and optionally third-party services like Airtable, n8n, or Zapier" — [Webhook Form docs (index)](https://docs.webstudio.is/university/core-components/webhook-form)
- **RTL/Arabic:** the GitBook AI answer says RTL is handled through Style Panel → Typography → **Direction**, set per element. Page language is set in Page settings (`lang`), and hreflang alternates are added manually via Head Slot. No built-in locale/translation system is described. This is an AI-generated answer citing [Style panel](https://docs.webstudio.is/university/foundations/style-panel), [Page settings](https://docs.webstudio.is/university/foundations/page-settings) and [Head Slot](https://docs.webstudio.is/university/core-components/head-slot). Issue #5335, "Use logical properties for padding and margin", was opened 2025-07-29 by @kof (Webstudio's founder). It argues logical properties "help pave the way forward for accessibility and for RTL user agents". It is still **open, unassigned, priority 2, no linked PR** — [webstudio#5335](https://github.com/webstudio-is/webstudio/issues/5335). A GitHub search for "arabic" in the webstudio repo returns 0 issues (API, 2026-09-29).

### Cited Findings — GrapesJS / Silex
- Silex is a "GrapesJS-based visual editor" with "Static HTML output", "CMS integration — bind components to WordPress, Strapi, Squidex, or any GraphQL API", 11ty compatibility, a plugin system, and self-hosting via "Docker, Node.js, or one-click deploy on CapRover". The online version "requires a GitLab account for storage" — [Silex README](https://github.com/silexlabs/Silex)
- GrapesJS RTL history **[pre-2025]**: "[Feature request] Support RTL" #1122 (2018, closed) and "BUG: Drag and drop not working well in case of RTL" #4015 (2021, closed) — [grapesjs#1122](https://github.com/GrapesJS/grapesjs/issues/1122), [grapesjs#4015](https://github.com/GrapesJS/grapesjs/issues/4015). Silex "RTL text" issue #177 dates from 2014 — [Silex#177](https://github.com/silexlabs/Silex/issues/177)

### Cited Findings — Plasmic, Builder.io, Makeswift, Onlook
- Plasmic: "You can register your own arbitrary custom React components for use as building blocks within Plasmic Studio". It pitches "Deploy/host/export anywhere" and an "Open-source platform that you can always fork and control" — [Plasmic README](https://github.com/plasmicapp/plasmic)
- Builder.io's editor is hosted SaaS. The SDKs connect a codebase to it — [BuilderIO/builder](https://github.com/BuilderIO/builder)
- Onlook is now a "visual-first code editor" for Next.js + Tailwind codebases, positioned against Bolt/Lovable/v0, and its hosted product is waitlisted. It is not a multi-site builder — [Onlook README](https://github.com/onlook-dev/onlook)

### Cited Findings — WordPress
- **Domain mapping** is native: "In WordPress 4.5+, domain mapping is a native feature." SSL: install it for the primary domain and "use SERVER NAME INDICATION (SNI) for all other domains". A login cookie fix (`COOKIE_DOMAIN`) may be needed. No plugin is required — [WP Advanced Admin: Multisite domain mapping](https://developer.wordpress.org/advanced-administration/multisite/domain-mapping/)
- **Cloning / save-as-template:** NS Cloner v4.4.9.2 was last updated 2026-05-04 and is "tested up to" WP 7.0.6. It has 6,000+ active installs and a 4.7/5 rating from 279 reviews. It clones posts, pages, CPTs, taxonomies, media, menus, widgets, options, theme and plugin settings. "Users and roles are not copied in the free version". The free version is Multisite only. Pro adds WP-CLI, search-replace, user cloning and presets. "Theme and plugin files aren't copied since they're shared across multisite networks" — [NS Cloner on WordPress.org](https://wordpress.org/plugins/ns-cloner-site-copier/). A third-party listing says 8K+ installs and an update of 2025-02-05 (tested 6.7.2), which conflicts with and is older than the wordpress.org data — [InstaWP listing](https://instawp.com/plugin/ns-cloner-site-copier/). Its stated use case includes "template-based sites inside WordPress Multisite networks" — [same](https://instawp.com/plugin/ns-cloner-site-copier/)
- **RTL:** WordPress has loaded `rtl.css` automatically for RTL locales since v3.0. It also generates RTL versions of block CSS, and best practice is to use logical properties — [rtCamp handbook: i18n & RTL](https://rtcamp.com/handbook/developing-for-block-editor-and-site-editor/i18n-rtl-support/), [Jetpack: WordPress RTL](https://jetpack.com/resources/wordpress-rtl/)
- **Bilingual EN/AR in one site:** Polylang Pro has supported the Site Editor (template parts and navigation translation) since 3.2. Polylang is "fully tested in a multisite environment, activated at site level" and "not so well tested" when network-activated — [Polylang FAQ](https://polylang.pro/documentation/support/faq/), [Polylang 3.2 release](https://polylang.pro/its-official-polylang-3-2-is-available/) **[3.2 is pre-2025]**, [Polylang navigation in Site Editor](https://polylang.pro/documentation/support/guides/multilingual-navigation-site-editor/)
- **Versioning:** WP 7.0 added Visual Revisions, which work per content item — [DreamHost WP 7.0](https://www.dreamhost.com/blog/wordpress-7-0/)

### Inferences — fit matrix (my assessment from the cited facts above)
| Requirement | Webstudio Cloud | Webstudio self-hosted fork | Plasmic self-hosted | GrapesJS core / Silex | WordPress Multisite + block theme |
|---|---|---|---|---|---|
| Template library + "Use template" clone | Yes (share-link clone, marketplace) | Partial (clone logic exists; multi-tenant ops yours) | Partial (project duplication; not agency-oriented) | Build it | Yes (NS Cloner from template subsites) |
| Save any site as template | Yes (clone any project) | Same | Partial | Build it | Yes (clone any subsite into the "templates" set) |
| Delivered sites frozen | Yes (independent projects) | Yes | Yes | Build it | **Content yes; code no**: theme and plugin files are shared network-wide, so updates hit all sites unless themes are versioned per site |
| Section-based editing, variants, theme tokens | Strong (Webflow-class CSS; Content Blocks; tokens) | Same | Strong (components + variants) | Block-level, HTML/CSS-centric | Patterns, synced patterns, theme.json styles (native); Elementor/Bricks for a richer UX |
| Custom React components | **No** (HTML Embed + Slots only) | Only by modifying the AGPL runtime | **Yes** (registerComponent) | Custom GrapesJS components (not React-native) | PHP/React blocks |
| EN + AR with RTL | Weak: per-element `direction`; no logical properties (#5335 open); no i18n model | Same, unless you build it | Unverified | Historic RTL bugs; not verified in 2026 | **Mature**: core RTL, Arabic locale, Polylang/WPML |
| Custom domains + SSL | Yes (CNAME/TXT + Entri) | You build it (per-site deploy + TLS automation) | You build it | You build it | Native domain mapping; SSL via host/SNI |
| Demo link noindex + expiry | Staging `wstd.io` auto-noindexed; no expiry | Build expiry | Build | Build | Per-site "discourage search engines"; expiry is custom |
| Versioned publishes + rollback | Not documented | Build it | Build it | Build it | Not site-level; needs backups or static-export snapshots |
| Forms / requests inbox | Webhook forms to email/Zapier/n8n; no inbox | Build inbox | Build | Build | Form plugins + Woo orders + booking plugin admin; a unified owner inbox is custom |

- The "frozen delivered sites" requirement cuts against WordPress Multisite most. Cloned subsites keep their own DB content and global styles, but they share the network's theme and plugin versions. Real freezing would need per-site theme copies or version pinning, which Multisite does not do natively. It maps naturally onto Webstudio and Plasmic, where each project is independent.
- Webstudio's RTL gap is serious for a UAE agency. Arabic sites need mirrored layouts: padding, margins, flex order, icons. With physical properties and a per-element `direction`, each Arabic page or section would have to be styled separately or duplicated. Staff effort per site doubles, and variants drift.

### Gaps
- No 2025–2026 hands-on reports were found testing Arabic sites built in Webstudio, Plasmic or GrapesJS.
- I did not verify whether Plasmic self-hosting includes Plasmic's hosting and custom-domain feature, or its project duplication and template features. A "Self hosted limitations" forum thread exists but was not read — [Plasmic forum: Self hosted limitations](https://forum.plasmic.app/t/self-hosted-limitations/8904)
- I could not confirm whether Webstudio Cloud has any publish history UI. The finding rests on an AI doc answer.
- I did not verify the RTL quality of Elementor, Bricks or Breakdance. A search summary claimed Bricks "supports RTL", but no primary source was confirmed. The same goes for their current licensing and pricing in 2026.
- MultilingualPress (a separate subsite per language on Multisite) was not researched as an alternative to Polylang.

---

## Q4. What still has to be built for business modules (catalog with search/filter, booking requests with manual confirmation, order requests/cart without payment, owner requests inbox)

### Takeaway
None of the OSS builders ships these modules. With Webstudio, Plasmic or GrapesJS the agency builds a backend API, the per-site module toggles and the owner inbox itself, then wires them in through Resources, forms, embeds or custom components. WordPress is the only option where catalog, quote/order request and booking-with-approval exist as off-the-shelf plugins. Even there, a single simple "requests inbox" for business owners across orders, bookings and enquiries still needs customization.

### Cited Findings
- Webstudio integrations: Resources (for example Airtable, Notion, Ghost, Baserow) drive data-bound pages. Integration templates ship "preconfigured Resources" — [Marketplace](https://docs.webstudio.is/university/marketplace). Forms post to email or webhooks (Airtable, n8n, Zapier, Pabbly) — [Webstudio docs index](https://docs.webstudio.is/llms.txt)
- Silex binds components to external CMSs (WordPress, Strapi, Squidex, GraphQL) and outputs static HTML — [Silex README](https://github.com/silexlabs/Silex)
- **WordPress order requests without payment:** "Quotes for WooCommerce" does "not [take] payment at checkout for quote requests" and works with Catalog Mode — [WordPress.org: Quotes for WooCommerce](https://wordpress.org/plugins/quotes-for-woocommerce/). CatalogX can "hide prices, remove the 'Add to Cart' button" and adds enquiry and quote buttons — [WordPress.org: CatalogX](https://wordpress.org/plugins/woocommerce-catalog-enquiry/). NP Quote Request's RFQ Checkout mode "saves cart items as an order with RFQ status" — [WordPress.org: NP Quote Request](https://wordpress.org/plugins/woo-rfq-for-woocommerce/)
- **WordPress booking with manual confirmation:** Bookly's pending appointments feature lets you "manually confirm all new appointments created via the booking form" — [Bookly Help Center](https://support.booking-wp-plugin.com/hc/en-us/articles/212369629-Pending-Appointments). In BookingPress, pending appointments "need to be manually approved from the admin panel" (tied to the "On Site" payment option) — [BookingPress docs](https://www.bookingpressplugin.com/documents/appointments-settings/). Simply Schedule Appointments has a pending-bookings workflow — [SSA guide](https://simplyscheduleappointments.com/guides/manage-pending-bookings/). WooCommerce Bookings supports request, then approval, then payment — [PluginHive KB](https://www.pluginhive.com/knowledge-base/woocommerce-bookings-confirmation-payment-on-approval/)

### Inferences
- **For any JS/OSS builder path**, the build list is roughly the same:
  - a multi-tenant data model (site, module config, catalog items, requests);
  - a catalog API with search and filter, rendered either by builder data binding (Webstudio Resources) or by custom components (Plasmic);
  - booking request and order request endpoints with status workflows (pending, confirmed, rejected) plus email/WhatsApp notifications;
  - a business-owner inbox web app with auth, roles and per-site scoping;
  - an admin UI for per-site module toggles.

  That is most of the "business" value, and it is the same work whether the editor is Webstudio, Plasmic, Puck or GrapesJS. The editor choice mainly changes how module UIs get embedded.
- **With Webstudio specifically**, having no custom component types means catalog grids, filters, carts and booking widgets must be built either as data-bound Webstudio structures, which are fine for listing and filtering pages, or as HTML Embed "client only" widgets, which are opaque to the visual editor and not themeable through its tokens. Cart state across pages would be embed JS.
- **With WordPress**, the modules are mostly there, but you end up assembling 3–5 plugins per site (WooCommerce + quote plugin + booking plugin + forms + Polylang), each with its own admin UI. Building the "owner sees only a requests inbox" experience means a custom role/capability setup plus a custom admin page, or a small plugin that aggregates Woo orders, bookings and form entries. That is about 1–3 weeks of custom PHP/React (estimate).

### Gaps
- I did not verify which of these WordPress plugins handle Arabic/RTL front ends and Arabic email notifications well, or how they behave with Polylang.
- No OSS "requests inbox" product for small businesses was found that could be reused across builders.

---

## Q5. Effort estimate for 1–2 developers and operational/security burden (vs "build on editor library + CMS")

### Takeaway
My estimates, reasoning from the cited capabilities:
- **Webstudio Cloud + own backend:** fastest to a demo-able studio (~4–8 weeks for modules and inbox). It is not self-hosted, and the RTL weakness is structural.
- **Webstudio self-hosted fork:** probably the highest effort and risk. You productionize a builder the vendor calls "not recommended", then add multi-tenant publishing, domains/TLS and rollback, then carry the AGPL rebase burden (~3–6 months before modules).
- **WordPress Multisite:** fastest fully self-hosted path to all features (~4–8 weeks including an Arabic-first block theme, a pattern library, cloning and inbox glue). It carries the heaviest continuing security and patching load and fits the "frozen" requirement poorly.
- **Editor library + own CMS** (for example Puck + Next.js + Payload, covered by other researchers): about 3–5 months for an MVP, but you get full control, RTL-first design and a permissive license.

### Cited Findings
- Webstudio says production self-hosting of the builder is "more difficult and currently not recommended" — [Webstudio Self-Hosting](https://docs.webstudio.is/university/self-hosting)
- Custom domains on Webstudio Cloud rely on the vendor's publishing infrastructure. The docs' "Worker not found" error appears if you publish before domain verification — [Publishing & custom domains](https://docs.webstudio.is/university/foundations/publishing-and-custom-domains)
- **WordPress security load, per Patchstack's 2026 report:**
  - 11,334 new WordPress-ecosystem vulnerabilities in 2025, up 42% on 2024, with 91% in plugins and 9% in themes;
  - "about half of high-impact vulnerabilities are exploited within 24 hours";
  - 46% were not patched by disclosure time;
  - 1,983 vulnerabilities were in premium/freemium components.

  Sources: [Patchstack State of WordPress Security in 2026](https://patchstack.com/whitepaper/state-of-wordpress-security-in-2026/) (figures via search summary and [The Repository coverage](https://www.therepository.email/patchstacks-2026-wordpress-security-report-faster-attacks-stealthier-malware-inadequate-hosting-defences) and [wp-content.co](https://wp-content.co/patchstack-wordpress-security-report-2026-vulnerabilities-rises-hosting-defenses-struggles/)). Example: a backup-plugin flaw exposed 3.25M sites with active exploit code (2026-09-03) — [TechTimes](https://www.techtimes.com/articles/326402/20260903/wordpress-backup-plugin-flaw-325-million-sites-exposed-exploit-code-active.htm)
- Plasmic can run in Docker "with a single CLI command" (Sept 2025) — [Plasmic Substack](https://plasmic.substack.com/p/qol-improvements-and-self-hosting)

### Inferences (effort ranges for 1–2 devs; my estimates, not sourced)
| Path | Time to MVP studio (all requirements) | Ongoing ops/maintenance | Notes |
|---|---|---|---|
| **Webstudio Cloud (hosted builder) + own modules backend/inbox** | ~4–8 wks for backend, inbox and embeds | Low for the builder (vendor); medium for your API | Not self-hosted; per-site plan costs; RTL workarounds are a per-site tax; Content-mode clients need Pro |
| **Webstudio self-hosted fork** | ~3–6 mo platform hardening (builder prod-hosting, multi-tenant publish via CLI to Docker/Cloudflare, per-domain TLS, rollback via stored builds), then +1–2 mo modules/inbox, +RTL work (logical properties across the style engine ≈ the "medium, up to 1 week" issue #5335 plus editor mirroring) | High: rebase against a very active 0.x upstream; AGPL compliance | Worst of both worlds for a tiny team unless you contribute upstream and stay close to vanilla |
| **Plasmic self-hosted** | ~2–4 mo to productionize the Studio + build site factory, domains and inbox | Medium–high (large AGPL Studio codebase to operate) | Best custom React component story; MIT output; unclear agency multi-site ergonomics |
| **GrapesJS core / Silex** | ~3–5 mo (you build templates, tenancy, publish, domains, modules) | Medium | HTML/CSS model, not React/Next-native; RTL history is patchy; Studio SDK adds paid, non-OSS polish |
| **WordPress Multisite + block theme (+Polylang Pro, NS Cloner, Woo quote + booking plugins)** | ~4–8 wks (Arabic-first block theme with logical CSS, pattern library as "sections", template subsites, domain mapping, inbox role/page) | **High**: weekly plugin patching, WAF/virtual patching, backups; one compromised plugin affects the whole network | Most "done" features; weakest fit for React/Next preference, for "frozen" delivered sites and for site-level versioned rollback |
| **Build: editor library (Puck/GrapesJS) + headless CMS + Next.js** (other researchers) | ~3–5 mo MVP | Medium, and all of it yours | Full control over RTL, templates-as-JSON-snapshots (freezing and rollback are trivial), permissive licenses |

- A key structural point: with a JSON-document editor you build yourself, "Use template → independent copy", "save as template", "frozen delivered sites" and "versioned publishes with rollback" all come down to copying or snapshotting a JSON document plus a build artifact. In the adopted platforms these are the hardest parts to retrofit (Webstudio self-host, WordPress).
- For fewer than 30 sites, WordPress Multisite's operational burden is manageable with managed hosting and virtual patching. The Patchstack exploit-timing data, though, implies patching within hours rather than weekly, which is hard for 1–2 people without a managed WAF.

### Gaps
- No published case studies were found of small agencies running self-hosted Webstudio or Plasmic in production for multiple client sites.
- The cost of hosting self-hosted Webstudio or Plasmic infrastructure was not researched.

---

## Q6. Risks: abandonment, license changes, customization ceilings, ecosystem governance (incl. WordPress/WP Engine)

### Takeaway
- **Webstudio:** customization ceiling (no custom components), an RTL ceiling, open-core drift (the proprietary animation package already exists), and AGPL on the runtime.
- **Plasmic:** a VC-style company with an AGPL Studio. License-change risk is moderate, and forks remain possible for current code.
- **Builder.io / Makeswift:** SaaS lock-in, not self-hostable.
- **Onlook / Reka:** pivoted or dormant.
- **WordPress:** plugin security debt and continuing governance turbulence. The WP Engine v. Automattic litigation is still active in 2026, and core release cadence slowed in 2025. The code base itself remains GPL and forkable.

### Cited Findings
- Webstudio is explicitly open core, and one runtime package is proprietary — [Webstudio FAQ](https://docs.webstudio.is/basics/faq), [npm sdk-components-animation](https://www.npmjs.com/package/@webstudio-is/sdk-components-animation)
- There is no custom component type workflow in Webstudio — [Webstudio Intro](https://docs.webstudio.is/basics/intro)
- GrapesJS's commercial layer (Studio SDK) needs a domain-bound license for public deployments — [GrapesJS SDK Licenses](https://app.grapesjs.com/docs-sdk/overview/licenses)
- Onlook shifted to a hosted product with a waitlist — [Onlook README](https://github.com/onlook-dev/onlook). Reka's last push was 2025-01-16 — [prevwong/reka.js](https://github.com/prevwong/reka.js)
- **WordPress governance:**
  - WP Engine v. Automattic (N.D. Cal. 4:24-cv-06917) is still active — [CourtListener docket](https://www.courtlistener.com/docket/69221176/wpengine-inc-v-automattic-inc/).
  - In a third amended complaint filed in early 2026, WP Engine alleges Automattic planned to target 10 competitors with trademark royalty fees — [TechCrunch, 2026-02-12](https://techcrunch.com/2026/02/12/automattic-planned-to-target-10-competitors-with-royalty-fees-wp-engine-claims-in-new-filing/).
  - A judge reversed an earlier dismissal, reinstating WP Engine's antitrust claims that Automattic used control of WordPress.org to "raise prices, degrade quality, and force competitors to pay for access" — [The Repository](https://www.therepository.email/wp-engines-antitrust-claims-against-automattic-are-back-on-after-judge-reverses-earlier-dismissal). The article returned 403 when fetched. A search summary dated the reversal to late September 2026, but I have not verified that date.
  - A preliminary injunction ordered Automattic to restore WP Engine's WordPress.org access — [365i](https://www.365i.co.uk/news/2025/12/11/wordpress-court-ruling-automattic-wp-engine/). The injunction was first granted in December 2024 **[pre-2025]**, and the article's URL date (2025-12-11) was not reconciled.
  - A mid-2026 recap says there is still no trial date or settlement — [WebSight Design, 2026-06-30](https://websightdesign.com/blog/web-development/the-wordpress-vs-wp-engine-saga-continues-what-happened-next). Timeline aggregator: [wpvswpe.report](https://wpvswpe.report/)
- WordPress release cadence was cut in 2025 because of reduced contributions, and 7.0's headline RTC feature was pulled — [The Repository](https://www.therepository.email/wordpress-scales-back-to-one-major-release-in-2025), [DreamHost](https://www.dreamhost.com/blog/wordpress-7-0/)

### Inferences
- For a UAE agency self-hosting its own network, the WordPress governance fight is mostly an **indirect** risk. It shows up as plugin-directory and ACF-style ecosystem shocks and slower core velocity. It is not a threat to running self-hosted sites. The larger concrete WordPress risk is plugin vulnerabilities.
- The biggest risk in forking Webstudio is not abandonment, since the project is very active. It is **divergence**: every agency-specific change (RTL mirroring, custom components, multi-tenant publishing) must be maintained against a fast upstream, and AGPL keeps runtime changes public.
- License-change risk: Webstudio and Plasmic could relicense *future* versions (both are company-backed). AGPL code already released stays AGPL and is forkable. BSD/MIT options (GrapesJS core, Puck) carry the lowest license risk.

### Gaps
- There is no public statement from Webstudio or Plasmic about future licensing intentions.
- I did not verify any 2025–2026 changes to wordpress.org plugin-directory governance, such as ACF/SCF follow-ups, beyond the lawsuit coverage.

---

## Q7. Reference point: hosted white-label builders (Duda, Wix Studio) cost for ~30 sites

### Takeaway
Hosted agency builders would cost about **US$5k–10k per year for 30 sites** before e-commerce and booking add-ons. That sets the ceiling a self-built or self-hosted studio has to beat on cost. It is out of scope as a solution because they are proprietary and not self-hosted.

### Cited Findings
- **Duda** (official pricing page): Agency $52/mo annual ($624/yr), or $69 monthly, includes 4 sites, with extra sites at $17/mo or $168/yr. White Label is $149/mo annual ($1,788/yr), or $199 monthly. Multilingual is listed across plans. "See our pricing for eCommerce & Bookings sites" means commerce and booking cost extra — [Duda Pricing](https://www.duda.co/pricing)
- **Wix Studio** (third-party summaries, unverified against Wix): site plans run about $19–$159/mo. The basic Studio plan is $19/mo annual or $27 monthly; the next tier is $29 annual or $36 monthly; Business Elite is about $159/mo — [WebsiteBuilderExpert](https://www.websitebuilderexpert.com/website-builders/wix-pricing/), [Folio3](https://ecommerce.folio3.com/blog/wix-studio-website-costs-guide/)

### Inferences
- Duda Agency for 30 sites: $624 + 26 × $168 = **$4,992/yr**, about $416/mo. White Label: $1,788 + $4,368 = **$6,156/yr**. Both exclude e-commerce and booking upgrades.
- Wix Studio for 30 sites at $19–29/mo each: about **$6.8k–10.4k/yr**, excluding commerce tiers.

### Gaps
- I did not verify Duda's and Wix's Arabic/RTL editor quality or the cost of e-commerce and booking add-ons.
- Wix Studio pricing was not confirmed on wix.com.
