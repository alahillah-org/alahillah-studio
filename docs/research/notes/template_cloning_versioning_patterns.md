# Template cloning, site duplication, "save as template" and section/component versioning: how commercial builders do it, and data-model patterns for a small agency's "Canva for websites" studio

Research date: 2026-09-29. Sources are primary docs (vendor help centers and developer docs) unless noted. Sources dated before 2025, or undated, are flagged. Several vendor help centers (Duda support, Webflow help) returned HTTP 403 to direct fetches. For those, the notes rely on search-result snippets of the official pages and say so.

---

## 1. Canva: "Use this template" (copy or link?), Brand Kits, template publishing, public writing on the document model

### Takeaway
In Canva, using a template makes an independent copy. The template owner's original is never edited through a template link. Republishing a Brand Template replaces the template, and Canva's docs say nothing about changing designs already made from it; in practice it's a "frozen copy" model. Consistency comes from Brand Kits (colors, fonts, logos) and element locks, not from live links. I found no public Canva engineering write-up of the document or data model beyond a statement that designs are collections of positioned elements.

### Cited Findings
- Designers can share a design as a "Template link". Per the help center, "anyone can view and use it as a template". Template links need a paid or education/nonprofit plan. Recipients on the creator's work email domain must also be on a paid plan. — [Canva Help: Share your design as a template link](https://www.canva.com/help/share-template-link/)
- People using a shared template can't overwrite the original. They are "prompted to create a copy". The original Brand Template stays usable while copies exist. — [Brenda Cadman blog: Brand Templates vs Template Links](https://brendacadman.com/creating-templates-in-canva-brand-templates-vs-template-links/) (secondary source, undated. Canva's own help page doesn't state the copy semantics explicitly.)
- Brand Template editing: "Changes will only be visible to others after you publish the updated Brand Template" and "Once updated, your previous Brand Template design will be replaced." Only brand designers and admins can publish changes. The page doesn't say whether designs already created from the template change. — [Canva Help: Edit Brand Templates](https://www.canva.com/help/update-brand-templates/)
- Brand Templates can carry locks: "If the elements in the templates can't be moved around, locks may have been applied to keep your designs on brand." Brand Kits hold approved "logos, colors, and fonts". — [Canva Help: Design with Brand Kits and Brand Templates](https://www.canva.com/help/using-brand-templates/)
- Brand Templates can be added to a Brand Kit so Canva AI generates on-brand designs. Users can switch between multiple Brand Kits. — [Canva Help: Generate on-brand designs with Brand Templates and Brand Kits](https://www.canva.com/help/create-on-brand-designs/) (via search snippet)
- Canva engineering says "Canva designs consist of a collection of positioned elements, but what users see are pixels." — [Canva Engineering: How we see groups in design](https://www.canva.dev/blog/engineering/how-we-see-groups-in-design/) (June 2024, pre-2025, possibly outdated)

### Inferences
- The Canva mental model the agency wants works like this. "Use template" deep-copies the document into a new, independently owned design, and the template keeps its own publish lifecycle. Brand consistency sits in a separate object (the Brand Kit) that is applied at edit time, not bound live. For the studio, that means per-site theme tokens are copied values, and a template's token preset is just the starting value.
- Canva can freeze designs easily because its renderer draws positioned primitives (text, image, shape) whose meaning rarely changes. A website studio renders higher-level React sections whose code changes constantly. That's why the studio needs explicit component versioning, which Canva doesn't document.

### Gaps
- I found no official Canva statement that republishing a Brand Template leaves existing designs unchanged. It's strongly implied by copy semantics but not confirmed in Canva's docs.
- I found no public Canva engineering post on its document schema, schema migrations, or renderer versioning.

---

## 2. Duda (agency-focused): templates, Save as Template, duplication, widget versioning, Content Library

### Takeaway
Duda uses copy semantics for sites and templates: a site created from a template is independent, and a saved template lives only in the agency account. It separates layout from data through a per-site Content Library. Templates are "connected", meaning widgets bind to Content Library fields, so a new site is personalized by filling its Content Library, often via API. For custom widgets, Duda has a versioning system (version notes, preview, rollback, diff). On republish, the developer chooses whether to push the update to existing widget instances on live sites. This is the closest commercial analogue to the agency's "engine keeps evolving" problem, and Duda's answer is an explicit opt-in, per-release push, not silent updates.

### Cited Findings
- "Save As Template" is in the site's three-dot menu on the dashboard. Saved templates are available only on the account they were saved in. A template can be applied to an existing site by resetting that site and choosing the template. — [Duda Support: Custom Site Templates](https://support.duda.co/hc/en-us/articles/26519405893655-Custom-Site-Templates) (via search snippet. Direct fetch returned 403.)
- Connected templates: "A template becomes a connected template by connecting the widgets in the template to the Content Library." Each site created from it fills connected elements from that site's own Content Library. — same source (search snippet)
- The Content Library holds Business Info (name, phone, address, email), Business Text (overview, about us, custom blocks), Business Images (logo, hero image) and Collections ("any repeating data sets"). "A single Content Library field can be connected to multiple widgets". A new site "will inherit the full design and all Content Library connections from the template". The customer data is then pushed to the site's Content Library via API, and "every connected element on the site will reflect the new content automatically." — [Duda Developer Docs: Setting up a custom template with connected data](https://developer.duda.co/docs/setting-up-a-custom-template-with-connected-data)
- API endpoints: `POST /api/sites/multiscreen/templates/fromsite` (create a template from a site, with `site_name` and `new_template_name`), `.../templates/fromtemplate` (template from template), `POST .../templates/{template_id}` (update the template name. Updating a Duda-owned template returns "Access is Forbidden"), plus Create Site from a template. — [Duda API: Create From Site](https://developer.duda.co/reference/templates-create-from-site); [Duda API: Update Template](https://developer.duda.co/reference/templates-update-template); [Duda API: Create From Template](https://developer.duda.co/reference/templates-create-from-template) (via search snippets)
- Custom Sections: teams can save rows or full pages as sections and share them from a Custom Sections dashboard. — [Duda: Asset sharing / team collaboration](https://www.duda.co/features/asset-sharing) (via search snippet)
- Widget Builder versioning. On republish, a modal asks for "a version note" and "whether or not you want to push the update to existing widgets". Each republish saves a version automatically, under Settings → Versions, with "Preview", "Restore & Edit" (rollback) and "Compare Versions" (a side-by-side diff described as resembling "a standard `git diff`"). — [Duda Developer Docs: Publishing & Versioning](https://developer.duda.co/docs/publishing-versioning)
- Auto-update announcement: "new widget versions are pushed effortlessly to all live websites". Developers should "make sure the change doesn't break the widget, as it affects live sites". Duda also added the ability to "change field types while preserving field values" (for example toggle → checkbox). — [Duda product update: Widget Builder Auto-Update](https://www.duda.co/product-updates/boost-customized-widget-consistency-quality-with-auto-update) (dated June 10, 2018, pre-2025 and possibly outdated. The current dev docs above describe the per-republish choice.)

### Inferences
- Duda's split between template (design and bindings) and Content Library (per-site business data) maps directly onto "Save as template". If business facts (name, phone, WhatsApp, address, hours, logo, EN/AR names) sit in a per-site `site_profile` object, and sections reference them through bindings instead of hard-coded text, then turning a finished customer site into a template mostly means swapping the profile for placeholder data. The section tree doesn't need scrubbing.
- Duda's "push to existing widgets?" choice is the opt-in migration pattern. Each component release declares whether it is safe to apply to existing instances. If it isn't, old instances stay on the old version.
- The Duda docs don't say what happens to instances when a developer declines the push, which suggests Duda keeps per-instance version pins internally (not confirmed).

### Gaps
- I couldn't fetch the Duda help center to confirm exactly what "Save As Template" copies (e-commerce, dynamic pages, collections, site settings) or whether media is copied or referenced.
- I found no public detail on how Duda versions its own built-in widgets across existing customer sites.

---

## 3. Webflow: templates, cloning sites, components, shared Libraries (2024–2026), how published sites stay stable

### Takeaway
Webflow offers both models side by side. Duplicating or cloning a site gives an independent copy, with site-wide settings reset. Libraries share components, variables and assets across a workspace's sites, but updates are pulled: each site, or a bulk update, explicitly accepts a new library version, and conflicts can be converted to site-specific items. Published sites don't change until someone publishes. Backups and restores are separate from publishing, and restoring doesn't auto-publish.

### Cited Findings
- "A Library is a shared collection of components, styles, and assets you can install across multiple sites in a Workspace." Updates can be pulled into every site that installed it. Libraries are managed through a "Manage libraries" modal from the Components or Variables panels. — [Webflow Glossary: Library](https://university.webflow.com/glossary/library); [Webflow Updates: Libraries](https://webflow.com/updates/libraries) (via search snippets. Direct fetch failed.)
- Webflow markets "change management workflows that let each site decide when to accept updates from the shared library." — [Webflow: Shared Libraries feature page](https://webflow.com/feature/shared-libraries) (via search snippet)
- Accepting updates: a blue dot appears on the Libraries icon when updates are available. Only Workspace admins, owners or Designers can review and accept them. Updates can be applied manually site by site or in bulk. When installed and updated Library items conflict, they can be converted to site-specific items. — [Webflow Help: Libraries](https://help.webflow.com/hc/en-us/articles/33961343551763-Libraries) (via search snippet. Direct fetch returned 403.)
- Since July 2026, Libraries also carry a site's Google, Custom and Adobe fonts along with the components that use them. "Agent Instructions" can also be shipped as a Library resource. — [Webflow Updates: Libraries](https://webflow.com/updates/libraries) (via search snippet)
- Only one master library per workspace. — [Lavkush blog, 2025](https://www.lavkushmaurya.com/blog/webflow-library-adventures-2025-one-master-library-to-rule-them-all-and-its-quirky-side) (third-party and unverified. Treat with caution.)
- Duplicating a site resets site-wide configuration: "form notification settings, form submissions, form settings, reCAPTCHA keys, backup versions, site members, comments, and billing will be reset to default." — [Webflow Help: Duplicate a site](https://help.webflow.com/hc/en-us/articles/33961282299411-Duplicate-a-site) (via search snippet)
- Backups: one source says restore points are created on every 50th auto-save and on restore. Another says every 20 Designer changes. Restoring first backs up the current state and does not publish automatically. — [Webflow Help: Save and restore backups](https://help.webflow.com/hc/en-us/articles/33961244069395-Save-and-restore-backups) (50th auto-save); contradicted by [thecssagency blog](https://www.thecssagency.com/blog/webflow-backups) (20 changes). Both via search snippets.
- Detaching a nested component makes it independent but keeps its structure. — [Webflow Help: Components overview](https://help.webflow.com/hc/en-us/articles/33961303934611-Components-overview) (via search snippet)

### Inferences
- Webflow separates three things: (a) an editable draft, (b) backups or restore points of the draft, and (c) what's published. The studio should do the same: `site_drafts` (mutable), `site_versions` (immutable snapshots), and a `live_version_id` pointer.
- Library updates in Webflow are pulled per site. That's the right default for shared design assets. A 1–2 dev agency probably shouldn't build linked libraries in v1 at all (see section 10), but if it does, it should copy Webflow: explicit accept, per site or in bulk, with "convert to local" on conflict.

### Gaps
- I couldn't confirm from primary docs whether duplicating a Webflow site copies asset files or references the same CDN objects.
- I found no Webflow engineering write-up on how the platform versions its generated HTML/CSS, i.e. whether Webflow runtime changes can alter already-published sites.

---

## 4. Framer: templates, Remix, components, updates

### Takeaway
In Framer, templates and Remix links always create an independent project copy with no ongoing link to the creator. Shared components are the only linked mechanism. Projects pull updates with an explicit "Update" button, detached instances never update, and updates can be undone.

### Cited Findings
- Templates are copied to your workspace as independent projects: "Once a template has been copied to your workspace, you can edit its content, styling, layout, and components just like any other Framer project." Paid templates are delivered as a remix link: "Open the link and copy the project to your workspace." — [Framer Help: Using templates](https://www.framer.com/help/articles/how-templates-work/)
- A Remix link "adds a duplicate to the recipient's workspace without giving them access to your source project". The link doesn't change when the source is updated, so later remixes get the latest version. — [Framer Help: How to create a remix link](https://www.framer.com/help/articles/how-to-create-a-remix-link/); [Framer Dictionary: Remix Link](https://www.framer.com/dictionary/remix-link) (via search snippets)
- Shared components: you add a component to the workspace library from the Assets panel. Projects using instances pull changes: "Click the 'Update' button in the Assets panel to apply changes to individual components." Detached instances don't receive updates, and "You can also undo updates if needed." — [Framer Help: Sharing Components](https://www.framer.com/help/articles/sharing-components/). One third-party blog claims updates are "automatically applied to all projects", which contradicts Framer's own help page. The primary source (manual Update) is preferred.

### Inferences
- Framer confirms the pattern: templates are snapshot copies at the moment of use, and later template edits only affect future copies. That's the same as "Use template → independent site" in the brief.
- Framer's per-component "Update" button with undo is a cheap UX the studio could offer later: "Upgrade this section to Hero v3", previewed in the draft and undoable before publish.

### Gaps
- I found no documentation on how Framer versions its own runtime or components under already-published sites.

---

## 5. Wix Studio: templates, duplicate site, design libraries

### Takeaway
Wix Studio design libraries store color palettes, typography and designed sections/elements for reuse across a workspace. Assets applied from a library stay on sites even if the library is deleted, which points to copy semantics. I couldn't verify in primary docs whether library edits propagate to sites.

### Cited Findings
- "Every library contains a single set of color and typography styles, and unlimited space for designed assets." Public libraries let teammates reuse assets "on any site in the workspace". Private libraries are creator-only. Only teammates with "Manage Library" permission can edit. When a library is deleted, "if you already applied assets from this library, they stay on the relevant Studio Editor site(s)." — [Wix Help: Studio Editor: Creating and Managing Design Libraries](https://support.wix.com/en/article/studio-editor-creating-and-managing-design-libraries)
- Saved design assets can be reused "whether it's on another page or a different Studio Editor site". — [Wix Help: Studio Editor: Saving and Reusing Design Assets](https://support.wix.com/en/article/studio-editor-saving-and-reusing-design-assets)

### Inferences
- The library's shape (one token set of colors and typography, plus a bag of saved sections) is a useful model for the studio's "template theme preset + section presets".

### Gaps
- One search snippet said duplicated Wix sites/pages "retain your SEO, design, and apps, but they don't share live updates". I couldn't find this sentence on the Wix pages I fetched, so it's unverified.
- I found no Wix documentation on how Wix versions its own element components under existing sites.

---

## 6. Shopify Online Store 2.0: JSON templates, section schema, settings_data.json, theme updates vs merchant customizations, theme versioning

### Takeaway
Shopify is the best-documented analogue. Code (Liquid sections with a `{% schema %}`) is kept separate from merchant data (JSON templates plus `settings_data.json`). Merchant data refers to sections and settings by stable IDs. A theme update swaps the code and carries the merchant's JSON across. Shopify enforces semver rules on what counts as breaking: renaming or removing setting IDs, changing setting types or ranges, removing sections or blocks. A breaking update is never applied in place. Instead it becomes an "Updated copy of …" draft theme that the merchant reviews and publishes, and code edits may not carry over.

### Cited Findings
- JSON templates have `sections` (keyed by section ID, each with `type`, `settings`, `blocks`), `order`, and per section `block_order`. Optional attributes are `layout`, `wrapper`, and `disabled` (a hidden section that stays editable). Limits are 25 sections per template and 50 blocks per section. "Merchant customizations in JSON templates follow the same format as `settings_data.json`", including a platform-controlled `custom_css`. — [Shopify Dev: JSON templates](https://shopify.dev/docs/storefronts/themes/architecture/templates/json-templates)
- Section schema attributes: `name`, `tag`, `class`, `limit` (1 or 2 per template), `settings`, `blocks` (each with `type` and `name`), `max_blocks`, `presets` (prefilled settings and blocks for merchants to add), `default` (static sections only), `locales`, and `enabled_on`/`disabled_on`. Theme and app blocks are referenced as `@theme` and `@app`. — [Shopify Dev: Section schema](https://shopify.dev/docs/storefronts/themes/architecture/sections/section-schema)
- `settings_schema.json` defines the global theme settings and `settings_data.json` stores their values under `current`. `presets` holds up to five theme style presets from the same code base. Choosing a preset only overwrites "presentational settings" (colors, fonts, checkboxes, visibility) and leaves content settings alone. The file size limit is 1.5 MB. — [Shopify Dev: settings_data.json](https://shopify.dev/docs/storefronts/themes/architecture/config/settings-data-json)
- Automatic updates only happen if "all theme files, except `settings_data.json` and any JSON files in the `/templates` directory, are in their original state". An update needs manual review when it alters or removes setting IDs, changes setting types, changes range limits, or removes sections or blocks. Developers must not reduce section or block `limit`s or add `enabled_on`/`disabled_on` restrictions, because these "can break and invalidate existing themes". Themes use semver: major for removing settings or sections, minor for "adding a section or block", patch for bug fixes and security. A `release-notes.md` has Added, Changed, Removed, Security and Fixes sections. — [Shopify Dev: Updating your theme](https://shopify.dev/themes/store/success/updates)
- "If you change an existing setting so that the merchant's value is no longer valid, then the merchant's value will be reset to the default." Changing section or CSS class names can invalidate merchants' custom CSS. — [Shopify Dev: Updating your theme](https://shopify.dev/themes/store/success/updates) (via search snippet)
- Merchant side: an update is added as an unpublished draft named "Updated copy of …". Theme-editor changes are kept: settings, adding, reordering, removing or hiding sections, section and block settings, new templates, and app embeds. Code edits may not transfer ("code edits could not be included"). Updates only exist for Theme Store themes. — [Shopify Help: Updating themes](https://help.shopify.com/en/manual/online-store/themes/managing-themes/updating-themes)

### Inferences
- These Shopify ideas carry over directly:
  1. **Stable IDs as the contract.** Section `type` and prop keys are an API. Never rename or remove them in place. Add new keys with defaults that reproduce the old look.
  2. **Schema-validated values.** Per-section prop schemas, like Shopify's `settings`, drive both the editor form and load-time validation.
  3. **Classify every engine release** as patch (no visual change), minor (additive, defaults preserve the look) or major (breaking: needs a migration or a new component version).
  4. **Breaking upgrades never mutate a live site.** They produce a new draft ("Updated copy") that is previewed and then published. In the studio that means a new `site_version`.
  5. **Theme tokens are schema plus values plus presets.** A token schema in code, per-site token values in the database, and template-level presets. Applying a preset only touches presentational tokens, never content.
- Shopify's silent "reset to default" when a value becomes invalid is exactly the behavior to avoid for frozen sites. Upcasters (section 9) should map old values explicitly.

### Gaps
- I didn't find Shopify documentation on how Shopify versions its platform-rendered pieces (checkout, app blocks) under existing themes.

---

## 7. WordPress: block patterns (synced vs unsynced) and block deprecations

### Takeaway
WordPress offers both copy and reference. Unsynced patterns are copied into the post. Synced patterns (`wp_block` posts) are inserted as a `core/block` reference with a `ref` ID, and Pattern Overrides allow per-instance content inside a synced layout. For evolving components under frozen content, the key mechanism is block deprecations. Each block keeps an array of its previous versions (old attribute schema plus old `save` plus an optional `migrate`), newest first. The editor tries them in order until one validates the stored markup, then migrates the attributes forward. Old content never breaks, and old serializers are kept in code forever.

### Cited Findings
- Deprecations are an array of previous block versions "in reverse chronological order" so the editor can "apply the most recent and likely deprecations first, avoiding unnecessary and expensive processing." If the current `save` produces invalid output, deprecations are tried in order. When one validates, its parsed attributes and innerBlocks go to the current `save`. "If a deprecation's `save` method does not produce a valid block then it is skipped completely, including its `migrate` method." — [WordPress Block Editor Handbook: Deprecation](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-deprecation/)
- Each deprecation object needs `attributes`, `supports` and `save`. Optional fields are `migrate(attributes, innerBlocks)`, which returns new attributes or `[attributes, innerBlocks]`, and `isEligible()`, which forces migration even when the markup is valid. — same source
- Synced patterns are stored as `wp_block` posts. Inserting one writes `core/block` with a `ref` attribute pointing to that post ID. Unsynced patterns only affect the copy being edited, and an unsynced copy keeps `"metadata":{"patternName":…}` as provenance even after the source is deleted. — [WPVibes: Synced, Unsynced and Partial Sync](https://wpvibes.com/blog/wordpress-patterns-synced-unsynced/); [create-block-theme issue #872](https://github.com/WordPress/create-block-theme/issues/872) (via search snippets. Secondary.)
- Pattern Overrides: "You can customize specific content in synced block patterns … without changing the original pattern for other uses." Overridable blocks include Paragraph, Heading, Image and Button. Layout and styling stay synced. There's a per-block "Reset". — [WordPress.com Support: Override content in synced patterns](https://wordpress.com/support/wordpress-editor/block-pattern/pattern-overrides/). Pattern Overrides shipped in WordPress 6.5 ([Gutenberg issue #53705](https://github.com/WordPress/gutenberg/issues/53705)). WordPress 7.0 reportedly extends overrides to custom blocks (search snippet, unverified).

### Inferences
- WordPress stores serialized HTML plus attributes in `post_content`. That's why it needs `save`-validation. Because the studio stores JSON (Puck data) and renders at request or build time, it doesn't need markup validation. It still needs the same two ideas:
  (a) an ordered list of old versions plus `migrate` functions, i.e. upcasters, and
  (b) keeping old render code for any version whose look must stay frozen.
- The deprecation order (newest first) and `isEligible` map onto an explicit version field. With `props._v` stored, there's nothing to guess; you run the migrations from `_v` up to the current version.
- Unsynced patterns with `patternName` metadata are a good precedent for provenance: when a section preset is copied into a site, store `presetId@version` on the section.

### Gaps
- None critical. Gutenberg's internal block-validation algorithm wasn't researched because it only applies to HTML-serialized storage.

---

## 8. Puck editor: data shape, `migrate`, `transformProps`, component versioning

### Takeaway
Puck stores a page as JSON: `{ root: { props }, content: ComponentData[], zones? }`, where each `ComponentData` is `{ type, props: { id, ... } }`, and nesting now uses slot fields instead of the deprecated DropZones. Puck provides `migrate()` for its own data-format changes and `transformProps()` for user-defined prop changes per component. It treats renaming or removing props as breaking. I found no first-party component versioning, so the studio has to add its own version field and upcaster registry on top.

### Cited Findings
- Data shape: `content` is an array of `ComponentData`. `root` holds a `props` object. `zones` "will soon be deprecated, as DropZones have been replaced by `slot` fields". `ComponentData` is `{ type, props: { id, …component props } }`. — [Puck Docs: Data](https://puckeditor.com/docs/api-reference/data-model/data)
- Signature `migrate(data, config?, migrationOptions?)`. It handles (1) moving root-level props into `root.props` and (2) converting DropZones to slots. It needs `config` for slot migration, and has a `migrateDynamicZonesForComponent` option for components whose zones don't match slot definitions. — [Puck Docs: migrate](https://puckeditor.com/docs/api-reference/functions/migrate)
- Signature `transformProps(data, transforms, config?)`, where `transforms` is keyed by component type, `root` is a reserved key, and `config` is needed to transform inside slots. Example: `HeadingBlock: ({ title, ...props }) => ({ heading: title, ...props })`. "Consider that data may include both components with old data and new data, and write your transform accordingly." — [Puck Docs: transformProps](https://puckeditor.com/docs/api-reference/functions/transform-props)
- Renaming or removing props passed to components are breaking changes, and existing payloads using them "will be unable to render". Puck recommends backwards-compatible props first and prop migration via `transformProps` second: "You may choose to run this transform every time you render your content, or perform a batch operation against your database." Its examples wrap both `<Puck>` and `<Render>` with the transform. — [Puck Docs: Data Migration](https://puckeditor.com/docs/integrating-puck/data-migration)
- The prop-migration mechanism came from GitHub issue #41, which proposed both inline and batch transforms and flagged TypeScript typing across versions as the hard part. It was closed after PR #263. — [puckeditor/puck issue #41](https://github.com/puckeditor/puck/issues/41)
- Recent releases: v0.21.0 moved all packages to the `@puckeditor` npm scope (with an upgrade guide) and added rich text, AI page generation and `Puck.Layout`. v0.21.2 (Apr 1) reported a 99% performance improvement for large payloads. v0.22.0 (Jun 25) added theming via CSS variables. v0.23.0 (Aug 7) added a Dictionary API for UI translation. — [Puck GitHub Releases](https://github.com/puckeditor/puck/releases) (the releases page shows month and day only. The year is inferred as 2026 from ordering. The 0.21.0 date wasn't captured.)
- Puck follows semver, and "Major releases may introduce breaking changes." — [Puck Docs: Data Migration](https://puckeditor.com/docs/integrating-puck/data-migration)

### Inferences
- **Two layers of versioning are needed on top of Puck:**
  1. *Document format version* (`doc.schemaVersion`) for Puck's own format changes (root props, zones → slots) and the studio's envelope changes. Handled by `migrate()` plus the studio's document-level upcasters.
  2. *Component version* per `ComponentData`, stored as `props._v` (or encoded in `type`, e.g. `HeroV2`). Handled by a per-type chain of upcasters run through `transformProps`, or a custom tree walk that also descends into slots.
- Puck's `type` is just a key into `config.components`, so versions can be registered side by side (`Hero`, `HeroV2`) with no framework change. Old versions can be hidden from the insert palette (for example by leaving them out of `categories`) while staying renderable. This is the frozen-component escape hatch for changes that are visual, not just structural. (The exact API for hiding components from the drawer wasn't verified in this session. Check the Puck `categories` docs.)
- Puck's "transform on every render or batch" choice matches the event-sourcing upcasting literature (section 9). The recommendation: **upcast on read for immutable published snapshots, never rewrite them. Upcast and persist for drafts when a draft is opened and saved.**
- Pin `@puckeditor/core` to exact versions. Puck is pre-1.0 and has moved packages and data formats (DropZones → slots, npm scope change) within about a year.

### Gaps
- I found no Puck docs or discussion recommending a per-component version field or side-by-side registration. The patterns above are my own inference, not Puck guidance.
- I didn't verify `resolveData` or `metadata` behavior in this session. If sections use `resolveData` to pull live module data (Services, Products), the resolved output must be frozen into publish snapshots or it will drift (see section 9).

---

## 9. General patterns: schemaVersion and upcasters, version pinning, copy-on-write vs reference, media, provenance, immutable publish snapshots, visual regression

### Takeaway
Across the products above and the schema-evolution literature, the robust pattern for "frozen sites on an evolving engine" has five parts:
1. Store versioned JSON, not HTML.
2. Upgrade old data on read with a chain of pure N→N+1 upcasters, leaving stored bytes untouched.
3. Keep old renderers registered for versions whose look must be preserved, WordPress-deprecation style.
4. Make publish an immutable snapshot plus a movable pointer, so rollback is instant (Vercel model).
5. Prove frozen sites didn't change by running pixel-diff visual regression of every live site on every engine change, in a pinned environment.

### Cited Findings
- Upcasting "transform[s] old event versions into newer versions at read time". Upcasters take revision x and output revision x+1 and are chained. — [AxonIQ Reference: Event Versioning](https://docs.axoniq.io/axon-framework-reference/4.11/events/event-versioning/) (via search snippet)
- Upcasting can be done "on the fly each time the event is read" with raw-JSON or typed transformations. Projections then only need to handle the latest schema. — [Marten: Events Versioning](https://martendb.io/events/versioning.html); [Event-Driven.io: Event Versioning with Marten](https://event-driven.io/en/event_versioning_with_marten/) (via search snippets)
- Upcasters change events "when they're read, not when they're stored, keeping the original bytes untouched." — [DEV Community: Event Versioning With Upcasters](https://dev.to/gabrielanhaia/event-versioning-with-upcasters-schema-evolution-that-does-not-break-replay-4b45) (secondary, via search snippet)
- Instant Rollback "works by assigning your domains to an existing deployment, rather than doing a complete rebuild", and traffic reroutes in about a second. Caveat: a rolled-back deployment's configuration and environment variables may be stale. — [Vercel Docs: Instant Rollback](https://vercel.com/docs/instant-rollback) (via search snippet)
- Playwright `toHaveScreenshot()` creates baseline "golden files" and compares new runs with pixelmatch. Baselines are updated with `--update-snapshots`, and `maxDiffPixels` sets tolerance. Snapshot filenames include browser and platform. "Browser rendering can vary based on the host OS, version, settings, hardware…", so run tests "in the same environment where the baseline screenshots were generated" (e.g. Docker). — [Playwright Docs: Visual comparisons](https://playwright.dev/docs/test-snapshots)
- WordPress keeps old `save` implementations indefinitely as deprecations, so old content renders and migrates (section 7). Shopify keeps merchant JSON across code updates and pushes breaking updates into a reviewable copy (section 6). Duda asks at each widget republish whether to push to existing instances (section 2). Webflow and Framer make linked-library updates an explicit per-site "accept/Update" (sections 3 and 4).

### Inferences
**Copy vs reference: the decision table for the studio**

| Thing | On "Use template" / "Save as template" | Rationale |
|---|---|---|
| Pages and section tree (Puck data) | Deep copy with new IDs | Frozen semantics (Canva, Framer, Duda) |
| Theme token values | Copy values | A site's look must not follow template edits |
| Theme token schema | Reference (code) | Versioned with the engine |
| Business/profile data (EN/AR) | Copy placeholder profile, then replace | Duda Content Library pattern |
| Module config (Services, Products, Booking, Orders) | Copy config and seed rows | Independent data per site |
| Media binaries | Reference immutable, content-addressed blobs | Copying bytes is wasteful. Blobs never mutate, so sharing is safe |
| Media metadata (alt EN/AR, focal point, caption) | Copy the row per site | Editing alt text on one site mustn't leak to another |
| Section React code | Reference by `type` + `_v` | Engine is shared, the version pin freezes behavior |

- **Media:** store blobs under a content hash (e.g. `media/sha256/<hash>.<ext>`) and never overwrite. The `media_assets` table holds the per-owner metadata row. Clone by inserting new metadata rows that point at the same blob. Garbage-collect blobs only when no row references them. Deleting a template then never breaks a site.
- **Provenance:** `sites.template_id`, `sites.template_version_id` and `sites.cloned_at`. `template_versions.source_site_id` and `source_site_version_id`. Per-section `props._origin = { templateVersionId, sectionId }` is optional. These enable "where did this come from" reporting and future opt-in "compare with template" diffs without creating a live link.
- **Publish snapshot contents:** store the fully resolved JSON document (all pages, both locales, theme token values, module data as rendered, and any `resolveData` output), `engineVersion` (renderer git SHA or semver), `docSchemaVersion`, and the list of `type@_v` used. Optionally store a prerendered HTML/asset bundle in object storage.
  - Serving from JSON + the current engine lets security and bug fixes reach old versions.
  - Serving pure HTML freezes everything, including vulnerabilities.
  - Recommended hybrid: serve from the JSON snapshot with the current engine, and archive the HTML render at publish time as an audit and diff baseline and an emergency fallback.
- **Rollback** = set `sites.live_version_id` to an older `site_versions.id` and revalidate the cache. Pointer move, no rebuild, like Vercel.
- **Visual regression budget:** about 30 sites × about 8 pages × 2 locales (EN/LTR, AR/RTL) × 2 viewports ≈ 960 screenshots. That's feasible in CI on every engine PR, in Docker with pinned Chromium and fonts. The baseline is each site's live `site_version`, rendered by the previous engine build. Also mask dynamic regions (dates, booking slots) and freeze module data from the snapshot.

### Gaps
- I found no public engineering write-up from Duda, Webflow, Wix or Framer describing how they visually regression-test existing customer sites against engine changes. The approach above is inferred from general practice (Playwright docs).

---

## 10. Design tokens / theme per site and per template; recommended data model and versioning policy for the studio (synthesis)

### Takeaway
Treat the studio like a tiny Shopify with Canva copy semantics:
- The engine (section components, token schema and upcasters) is versioned code.
- Templates are immutable versioned snapshots.
- Sites are deep copies with provenance.
- Publishing creates immutable versions with pointer rollback.
- Components evolve under a strict semver policy: additive with defaults means auto-upcast, visual change means a new side-by-side version, and every change is verified by visual diffs of all live sites.

Build no live-linked templates or libraries in v1.

### Cited Findings
- Shopify splits token definitions (`settings_schema.json`) from values (`settings_data.json` → `current`) and supports up to five style `presets`. Applying a preset changes presentational settings only. — [Shopify Dev: settings_data.json](https://shopify.dev/docs/storefronts/themes/architecture/config/settings-data-json)
- Wix Studio libraries carry "a single set of color and typography styles" plus designed assets. — [Wix Help: Design Libraries](https://support.wix.com/en/article/studio-editor-creating-and-managing-design-libraries)
- Canva Brand Kits hold approved logos, colors and fonts, applied while designing. — [Canva Help](https://www.canva.com/help/using-brand-templates/)
- Webflow Libraries now carry fonts along with the components that use them (July 2026). — [Webflow Updates: Libraries](https://webflow.com/updates/libraries) (via search snippet)
- Puck v0.22.0 introduced theming via CSS variables for the editor UI. — [Puck Releases](https://github.com/puckeditor/puck/releases)
- Shopify semver guidance: major = remove settings or sections, minor = add sections or blocks, patch = bug fixes and security, plus release notes. — [Shopify Dev: Updating your theme](https://shopify.dev/themes/store/success/updates)

### Inferences

**A. Recommended PostgreSQL model (minimal, 1–2 devs)**

```sql
-- Templates: logical template + immutable versions
templates(id, slug, name_en, name_ar, category,        -- 'base','clinic','restaurant'
          current_version_id, status, created_at)
template_versions(id, template_id, version int,         -- 1,2,3… immutable once created
          document jsonb,                               -- {docSchemaVersion, pages[], theme, modules, profilePlaceholder}
          engine_version text, component_manifest jsonb,-- ["Hero@2","Services@1",…]
          source_site_id null, source_site_version_id null,
          thumbnail_media_id, notes, created_by, created_at)

-- Sites: independent copies with provenance
sites(id, customer_id, name, locales text[] default '{en,ar}', default_locale,
      template_id null, template_version_id null, cloned_at,
      live_version_id null, domain, created_at)
site_drafts(site_id pk, document jsonb, doc_schema_version int,
      updated_at, updated_by, lock_version int)         -- one mutable working copy
site_versions(id, site_id, version int, document jsonb,  -- immutable publish snapshot (fully resolved)
      doc_schema_version int, engine_version text, component_manifest jsonb,
      html_bundle_key text null,                         -- optional archived render in object storage
      published_at, published_by, note)
site_profile … (can live inside document.profile)       -- business name/phone/address EN+AR, logo, hours

-- Media: shared immutable blobs, per-owner metadata
media_blobs(sha256 pk, storage_key, mime, bytes, width, height)
media_assets(id, owner_type ['site','template','agency'], owner_id, sha256 fk,
             alt jsonb /* {en,ar} */, focal_point, created_at)
```

- "Use template": in one transaction, read `template_versions.document`, regenerate every section `props.id`, copy the `media_assets` rows referenced (new IDs, same `sha256`), rewrite media IDs in the document, then insert `sites` + `site_drafts` with `template_id`/`template_version_id`. Keep each section's current `_v` as-is. The site inherits the template's exact component versions, then upcasters bring it forward on first open.
- "Save as template": pick a `site_versions` row (prefer the published one), deep-copy it the same way, swap `profile` for placeholder data (Duda Content Library idea), strip customer-only module rows (orders, bookings), and insert `templates` + `template_versions(version=n+1)` with `source_site_version_id`. Editing a template means editing a draft site that belongs to the template and then cutting a new `template_version`. Existing sites never change.
- **Document envelope** (in `document`):
  `{ docSchemaVersion, theme: { tokenSchemaVersion, preset, values }, profile: {…EN/AR}, modules: { services:{enabled,…}, booking:{…} }, pages: [{ id, slug:{en,ar}, seo:{en,ar}, puck: { root, content } }] }`
- **Bilingual text:** localize at the prop level (`title: { en, ar }`) within one section tree per page. EN and AR then share the layout and can't drift structurally. Direction and fonts are handled by the engine (`dir="rtl"`, CSS logical properties, separate Latin and Arabic font tokens). This is my inference. No studied product documents its bilingual storage.

**B. Component and section versioning policy**

- Each section in the registry has `type` plus a current version, a `schema` (zod or similar) per version, an `upcast[v→v+1]` pure function, and render components.
  - `props._v` is written on insert.
  - Missing `_v` means v1.
- **Patch** (bug or security fix, no intended visual change): edit the render code in place. The visual-regression run must show zero diff on all live sites, or the diff must be reviewed.
- **Minor** (new optional prop, new variant, new token): add the prop with a default that reproduces the old look exactly. No `_v` bump needed, or a bump with a trivial upcaster that fills the default. The Shopify minor rule.
- **Major, structural** (rename, reshape, split): bump `_v` and write an upcaster. The renderer only understands the latest shape, as long as the look is unchanged. Visual regression proves it. The Shopify rule: never let an old value become invalid or silently reset.
- **Major, visual** (new design): register `HeroV2` (or `Hero` with `_v: 2` and a version-switching renderer) next to the old one. The old version is frozen: hidden from the insert palette, receiving only security and bug fixes. Offer an explicit per-site "Upgrade section" action that runs a v1→v2 mapper in the draft, which is then previewed and published (Framer "Update" / Shopify "Updated copy" / Duda "push to existing?").
- **Load pipeline:** `puck.migrate()` → document-level upcasters → per-component upcaster chain (walking slots) → schema validation → render.
  - For published snapshots this runs in memory and snapshots are never rewritten.
  - For drafts, the migrated result is saved back, with a before/after `site_versions`-style backup.
- **Engine version recording:** stamp `engine_version` on every `site_version`. With fewer than 30 sites, run a single shared engine deployment for all sites rather than per-site engine pinning. Per-site pinning means separate builds and deployments per version. Only consider it if a customer contract demands byte-identical output, and then use the archived `html_bundle_key` as the fallback.
- **CI gate:** unit tests for each upcaster (golden JSON in, golden JSON out, and idempotency), render snapshot tests per `type@_v` fixture, and a Playwright visual diff of every live site × pages × {en, ar} × {mobile, desktop} in Docker on every engine PR. The engine semver bump comes from the result (zero diff → patch).

**C. Theme tokens**

- Token schema is in code, versioned (`tokenSchemaVersion`) with its own upcasters. Examples: `color.primary`, `color.surface`, `font.latin.heading`, `font.arabic.heading`, `radius`, `spacing.scale`, `button.style`.
- Per-site values live in `document.theme.values`. Each template version carries its own values plus optional named presets ("Clinic Calm", "Restaurant Warm"). Applying a preset only overwrites presentational tokens (Shopify rule).
- New tokens must have defaults that reproduce the previous look.
- The engine emits CSS custom properties per site at render time. Sections consume only tokens, never raw template colors, so re-theming a cloned site is a values edit.

**D. What NOT to build in v1**

- Live-linked templates, synced sections, or shared libraries (Webflow Libraries, WordPress synced patterns, Framer shared components). They bring accept/conflict workflows and break the "frozen" promise. If a truly shared element is ever needed (e.g. a legal footer), model it like WordPress Pattern Overrides: synced layout, per-site overridable fields, explicit per-site accept.
- Storing rendered HTML as the source of truth. That forces WordPress-style markup validation and freezes security bugs.

### Gaps
- None of the vendors publicly document how many historical component versions they keep, or when they retire old renderers. A retirement policy is my own suggestion: retire a frozen version only when no `site_version` within the rollback window uses it, and upcast all drafts first.
- I found no public benchmark for storing whole-site JSON snapshots per publish in Postgres. At fewer than 30 sites this is very unlikely to matter (JSONB, with TOAST compression for large values), but it's unmeasured here.
