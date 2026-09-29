# English + Arabic (RTL) Bilingual Sites and Bilingual Content Editing: best practices and tooling (as of 29 Sep 2026)

Scope: a small UAE agency's Next.js App Router "Canva for websites" studio (Puck-style JSON section editor, React + Tailwind sections, statically generated customer sites at `/en/...` and `/ar/...`, bilingual business-owner inbox). Research date: 2026-09-29. Items older than 2025 are flagged **[pre-2025]**. Two findings come from tests I ran myself in this session and are marked **[empirical]**: Intl output from macOS JavaScriptCore (Darwin 25.6), and Google Fonts CSS2 API responses.

---

## 1. Styling: Tailwind v4 logical properties, rtl:/ltr:, dir, icons, carousels, numbers/dates, phone numbers, pitfalls, shadcn/Radix

### Takeaway
Write every section component direction-agnostic from day one. Use Tailwind logical utilities (`ms/me/ps/pe`, `inset-s/inset-e`, `rounded-s/e`, `border-s/e`, `text-start/end`) plus `dir`/`lang` on `<html>`. Keep `rtl:`/`ltr:` variants only for things CSS logical properties cannot express: transforms, directional icons, gradients, background-position. shadcn/ui has had first-class RTL since Jan 2026, and Radix needs an explicit `DirectionProvider`. In the UAE, format numbers with `ar-AE`, which gives Western digits (0–9) and the Gregorian calendar. Never use bare `ar-SA`, which gives Arabic-Indic digits and the Hijri calendar.

### Cited Findings
**Tailwind CSS (current line is v4.x; v4.0 Jan 22 2025, v4.1 Apr 3 2025, v4.3 May 8 2026)**
- Release dates: v4.0 (2025-01-22), v4.1 (2025-04-03), v4.3 (2026-05-08, "even more logical property utilities", scrollbars, new colors) — [Tailwind blog index](https://tailwindcss.com/blog)
- The inline-direction logical utilities `ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`/`end-*`, `text-start`/`text-end`, `float-start`/`float-end` and `clear-start`/`clear-end` have existed since v3.3 and map to `margin-inline-start` and similar properties, which resolve according to `dir` — [Tailwind v3.3 blog](https://tailwindcss.com/blog/tailwindcss-v3-3); [Tailwind padding docs](https://tailwindcss.com/docs/padding)
- The newer logical utilities are:
  - block-direction spacing: `pbs-*`, `pbe-*`, `mbs-*`, `mbe-*`, and the `scroll-pbs/pbe/mbs/mbe` variants
  - borders: `border-bs` and `border-be-*`
  - sizing: `inline-*`, `block-*`, `min-/max-inline-*` and `min-/max-block-*`
  - logical insets: `inset-s-*`, `inset-e-*`, `inset-bs-*` and `inset-be-*`

  **The existing `start-*`/`end-*` inset utilities are deprecated in favor of `inset-s-*`/`inset-e-*`.** The v4.3 post credits v4.2 with introducing these — [Tailwind v4.3 blog](https://tailwindcss.com/blog/tailwindcss-v4-3)
- The `tailwindcss-logical` plugin README says that since v4.2.0 (Feb 2026), Tailwind natively supports nearly everything the plugin provided. The plugin is therefore no longer needed on v4.2+ — [tailwindcss-logical on npm](https://www.npmjs.com/package/tailwindcss-logical)
- In v4, the `rtl:` variant compiles to `&:where(:dir(rtl), [dir="rtl"], [dir="rtl"] *)` and `ltr:` to the mirror selector. Tailwind notes that these variants are only useful for sites that support both directions — [Tailwind docs: hover, focus and other states (RTL support)](https://tailwindcss.com/docs/hover-focus-and-other-states)

**General RTL rules (Ahmad Shadeed's RTL Styling 101, rtlstyling.com)**
- **Flip in RTL:** directional arrows (breadcrumbs, next/prev), send/reply icons, and icons positioned beside labels.
- **Do not flip:** media play/pause (these represent tape direction, not time), checkmarks, clocks, and universal symbols.
- CSS has no logical transform. A `translateX` hover nudge needs a `[dir="rtl"]` override, and `background-position` must also be overridden manually.
- Flexbox and grid flip automatically with `dir`. Floats need logical values.
- Email and phone inputs stay LTR/left-aligned even in RTL forms.
- Never mix Arabic-Indic and Western digits on one site.
- Avoid `letter-spacing` and `word-break` on Arabic because the letters must stay connected.
- Default underlines collide with Arabic diacritics.

  — [rtlstyling.com (Ahmad Shadeed)](https://rtlstyling.com/posts/rtl-styling) *(undated evergreen guide)*

**shadcn/ui and Radix**
- **shadcn/ui RTL (changelog Jan 2026):**
  - With `rtl: true` in `components.json`, the CLI rewrites classes at install time: `left-*`/`right-*` → `start-*`/`end-*`, `ml-*`/`pr-*` → `ms-*`/`pe-*`, `text-left` → `text-start`. Directional props also become logical.
  - Supported icons get `rtl:rotate-180`, and `slide-in-from-left` animations become `slide-in-from-start`.
  - Existing projects can run `pnpm dlx shadcn@latest migrate rtl`.

  — [shadcn/ui changelog: RTL Support (Jan 2026)](https://ui.shadcn.com/docs/changelog/2026-01-rtl)
- The shadcn setup also wraps the app in `DirectionProvider direction="rtl"` and sets `dir="rtl" lang="ar"` on `<html>` — [shadcn/ui RTL docs](https://ui.shadcn.com/docs/rtl); [shadcn Direction component](https://ui.shadcn.com/docs/components/radix/direction); [shadcn RTL in Next.js](https://ui.shadcn.com/docs/rtl/next)
- Radix primitives do **not** infer direction from the document. `Direction.Provider dir="rtl"` from the `radix-ui` package makes every primitive adapt its keyboard navigation, menu positioning and sliders. `dir` has no default — [Radix DirectionProvider docs](https://www.radix-ui.com/primitives/docs/utilities/direction-provider)
- A Base UI–based shadcn variant (basecn) also documents RTL — [basecn RTL support](https://basecn.dev/docs/get-started/rtl-support)

**Carousels**
- **Embla:** `direction: 'ltr' | 'rtl'` (default `'ltr'`) must match the HTML `dir` attribute. The shadcn Carousel pattern is `<Carousel dir={dir} opts={{ direction: dir }}>`, with `rtl:rotate-180` on the prev/next buttons — [Embla options](https://www.embla-carousel.com/docs/api/options); [shadcn Carousel](https://ui.shadcn.com/docs/components/base/carousel); [shadcn discussion #9247 on full RTL in Carousel](https://github.com/shadcn-ui/ui/discussions/9247)
- **Swiper:** RTL is enabled by `dir="rtl"` on the `.swiper` container. There is an official RTL demo. Switching direction dynamically has historically needed a re-init — [Swiper RTL demo source](https://github.com/nolimits4web/swiper/blob/master/demos/350-rtl.html); [Swiper issue #3279 "Dynamic RTL change"](https://github.com/nolimits4web/swiper/issues/3279) **[pre-2025 issue]**

**Numbers, dates, currency and phone numbers**
- **[empirical]** macOS JavaScriptCore Intl, run 2026-09-29:

  | Locale | Digits | Currency (1500 AED) | Date | Calendar |
  |---|---|---|---|---|
  | `ar-AE` | `latn`: `1,234,567.89` | `1,500.00 د.إ.` | `29 سبتمبر، 2026` | Gregorian |
  | bare `ar` | `latn` (same as `ar-AE`) | same | same | Gregorian |
  | `ar-SA` | `arab`: `١٬٢٣٤٬٥٦٧٫٨٩` | Arabic-Indic digits | `١٨ ربيع الآخر، ١٤٤٨ هـ` | `islamic-umalqura` |
  | `ar-EG` | `arab` | Arabic-Indic digits | Arabic-Indic digits | Gregorian |
  | `en-AE` | `latn` | `AED 1,500.00` | `29 September 2026` | Gregorian |

  The `-u-nu-latn` extension forces Western digits on any Arabic locale.
- Unicode CLDR 33 changed `ar` to default to ASCII digits. UAE, Algeria, Libya, Morocco and Tunisia default to Latin digits, while most other Arabic regions (for example `ar_EG`) default to `arab` — [helw.net, "Arabic Numbers and Regions" (2025-05-31)](https://helw.net/2025/05/31/arabic-numbers-and-regions/). **Conflict:** a search-result summary claimed `Intl.NumberFormat('ar-AE')` returns Arabic-Indic digits ([localization.guide UAE](https://www.localization.guide/country/ae)). My empirical test and helw.net both contradict it. Results may still differ across JS engines and ICU versions, so pin `-u-nu-latn` explicitly.
- **Forms:** normalize accepted digit families to ASCII per field. Keep formatting and parsing separate, because `Number()` does not parse locales. Use `type="text"` with `inputmode="numeric"` for OTPs and IDs, `type="tel"`/`inputmode="tel"` for phones, and a maintained phone library for validation — [SultanByte, "Arabic digits in web forms" (tested 2026-09-19)](https://www.sultanbyte.com/arabic-digits-web-forms-validation); [libphonenumber-js issue #221 on numbering systems](https://github.com/catamphetamine/libphonenumber-js/issues/221) **[pre-2025]**
- **New UAE Dirham sign:** U+20C3 (UAE DIRHAM SIGN) was accepted by the Unicode Technical Committee on 2025-07-22 and shipped in Unicode 18.0 (Sep 2026). OS, keyboard and font support must still roll out, and a web-font polyfill package (`dirham`) exists meanwhile — [The National (2026-09-22)](https://www.thenationalnews.com/future/technology/2026/09/22/uae-dirham-symbol-keyboard-unicode/); [Gulf News](https://gulfnews.com/business/banking/uae-dirham-symbol-joins-unicode-clearing-path-to-phone-keyboards-1.500684903); [dirham package (GitHub)](https://github.com/pooyagolchian/dirham)

### Inferences
- **Recommended baseline for section components:**
  - Root layout renders `<html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}>` and wraps content in Radix/shadcn `DirectionProvider`.
  - Components use only logical utilities: `ms/me/ps/pe`, `inset-s/e`, `rounded-s/e`, `border-s/e`, `text-start`, and `gap` instead of physical margins between siblings.
  - `rtl:` is reserved for directional icons (`rtl:-scale-x-100` or `rtl:rotate-180`), `translate-x` animations, `bg-linear-to-r` gradients, and background-position.
  - Enforce this in code review with a grep/lint for `\b(ml|mr|pl|pr|left|right|text-left|text-right|rounded-[lr]|border-[lr])-`.
  - New code should prefer `inset-s-*` over the now-deprecated `start-*`.
- **Use shadcn/ui with `rtl: true` from the start**, so the component library is correct in both directions without per-component work. Embla (shadcn Carousel) is lower-friction than Swiper for a React + Tailwind stack because direction is a single prop.
- **Numbers:**
  - Arabic pages should use `ar-AE` (or `ar-AE-u-nu-latn` for safety) in every `Intl` call. That gives Western digits and Gregorian dates, which match UAE business convention and the UAE ccTLD audience.
  - Never let a generic `ar` default resolve to `ar-SA`, or dates will silently switch to Hijri.
  - Prices: consider `AED 1,500` or the new ⃃ sign with a font fallback. OS coverage for U+20C3 is only weeks old, so ship the symbol as SVG or icon-font, or keep the text "AED"/"د.إ", until font coverage is confirmed.
- **Phone numbers:** display them inside `<bdi dir="ltr">` or `<span dir="ltr">` so `+971 50 123 4567` does not get reordered in RTL paragraphs. Store numbers as E.164.
- **Bilingual inbox:** customer-submitted text (names, messages) can be in either script. Render each user field with `dir="auto"` or `<bdi>`, and store the submission's page locale so the owner sees what language the enquiry came from.

### Gaps
- I did not verify the exact Tailwind release (v4.2 vs v4.3) that introduced each new logical utility. The v4.3 post attributes the set to v4.2, and I did not fetch the v4.2 post itself.
- I did not verify whether Tailwind v4's `space-x-*` uses logical margins. Using `gap-*` avoids the question.
- Maps: I found no fetched source on Google Maps embed `language=ar`/`region=AE` behavior or on MapLibre's RTL text plugin requirement for Arabic label shaping. Verify separately if map sections use MapLibre/Leaflet vector tiles.
- I found no authoritative survey of UAE consumer preference between Western and Arabic-Indic digits. The CLDR default for UAE (Latin) is the best proxy found.

---

## 2. i18n library for Next.js App Router (UI strings), locale-prefixed routing, hreflang, sitemap alternates

### Takeaway
next-intl (v4.x, v4.0 released Mar 2025) remains the default choice for Next.js App Router. It provides `[locale]` routing with `localePrefix: 'always'` (matching `/en/...` and `/ar/...`), localized pathnames, typed messages, and static rendering. As of Next.js 16.3 (Aug 2026), `next/root-params` removes the need for `setRequestLocale` boilerplate, though `generateStaticParams` is still required. Paraglide JS 2.0 is a credible compiler-based alternative with smaller bundles. For hreflang, generate alternates per page from CMS publish state rather than relying on next-intl's automatic `Link` header.

### Cited Findings
- **next-intl 4.0 (2025-03-12):**
  - revamped type augmentation, strictly-typed locales (`hasLocale`) and ICU-argument types
  - ESM-only output (about 7% smaller)
  - session-only locale cookie by default (GDPR), set only when the user switches away from `accept-language`
  - `NextIntlClientProvider` inherits messages
  - stricter `domains` config
  - preparation for `ppr`, `dynamicIO` and `rootParams`

  — [next-intl 4.0 blog](https://next-intl.dev/blog/next-intl-4-0)
- **"Using next/root-params in Next.js 16.3" (2026-08-04):**
  - `next/root-params` is enabled by default in Next.js 16.3+. Earlier versions need `experimental.rootParams`.
  - `i18n/request.ts` can read `await rootParams.locale()`, so `setRequestLocale` calls in pages and layouts can be removed, and `generateMetadata` no longer needs a manual locale.
  - Remaining limits: root params do not work in Route Handlers or Server Actions (pass the locale explicitly there), and **`generateStaticParams` is still required** for static rendering.

  — [next-intl blog: next/root-params](https://next-intl.dev/blog/nextjs-root-params)
- next-intl docs describe `setRequestLocale` as a legacy API kept for backward compatibility — [next-intl routing setup](https://next-intl.dev/docs/routing/setup)
- **next-intl routing config:**
  - `localePrefix: 'always'` (default) prefixes every URL. `as-needed` and `never` are the alternatives, and `never` disables alternate links.
  - `pathnames` maps localized URLs (for example `/de/über-uns`) to one internal route. For CMS-driven slugs, localize the static part via `pathnames` and take the slug from the CMS.
  - `localeDetection` uses `accept-language` plus the `NEXT_LOCALE` session cookie.
  - `alternateLinks` makes the middleware emit an HTTP `Link` header with hreflang for **all** locales plus `x-default`. The docs say to **disable this when pages have locale-specific availability** and instead emit alternates yourself or via sitemap `alternates`.

  — [next-intl routing configuration](https://next-intl.dev/docs/routing/configuration)
- Next.js 16 renames middleware to `proxy.ts`. Community guides show the next-intl v4 + Next 16 setup with static generation — [Aniq-UI: next-intl + Next.js 16 proxy.ts, root params, caching](https://www.aniq-ui.com/en/blog/next-intl-nextjs-16-caching-root-params); [Build with Matija guide](https://www.buildwithmatija.com/blog/nextjs-internationalization-guide-next-intl-2025); [Aurora Scharff: Next.js 16 'use cache' with next-intl](https://aurorascharff.no/posts/implementing-nextjs-16-use-cache-with-next-intl-internationalization/)
- **Paraglide JS 2.0:**
  - compiles messages into typed, tree-shakable ESM functions, so only messages used in client components ship
  - supports App Router, RSC, SSR and SSG
  - v2 no longer needs the separate `@inlang/paraglide-next` adapter
  - the repo claims up to 70% smaller bundles

  — [Paraglide JS: Next.js](https://paraglidejs.com/next-js); [paraglide-js GitHub](https://github.com/opral/paraglide-js); [@inlang/paraglide-next npm (adapter deprecated for v2)](https://www.npmjs.com/package/@inlang/paraglide-next)
- A known pitfall is `[locale]` pages silently rendering dynamically instead of statically when a request API is touched. One real-world issue documents this with next-intl — [GitHub issue: "next-intl + [locale] routing: many public pages silently render dynamic instead of static/ISR"](https://github.com/Am1eza/Iron/issues/400)
- The Next.js App Router i18n guide exists as the framework baseline for `[lang]` segments and dictionaries — [Next.js docs: Internationalization](https://nextjs.org/docs/app/guides/internationalization)

### Inferences
- **Recommendation:** next-intl v4 on Next.js ≥16.3, with `localePrefix: 'always'`, locales `['en','ar']`, and `generateStaticParams` returning both locales. Only `/` needs the `proxy.ts` redirect.
  - Put studio-owned UI strings (nav labels, form labels, inbox UI, validation messages) in `messages/en.json` and `messages/ar.json`.
  - Customer content is **not** in message files. It comes from the page JSON (section 3).
- **Set `alternateLinks: false`** and emit `<link rel="alternate" hreflang>` from `generateMetadata` (`alternates.languages`) and `sitemap.ts`. Base both on which locales are actually published for each page, because per-language publish status makes the middleware's "all locales" assumption wrong.
- **Choosing a library:**
  - Paraglide is attractive for bundle size, but next-intl has deeper Next.js-specific routing helpers (`pathnames`, `getPathname`, navigation APIs) and larger adoption.
  - For under 30 mostly static sites with small UI-string sets, bundle size is not a deciding factor, so next-intl's routing ergonomics win.
- Keep the root layout per locale (`app/[locale]/layout.tsx`) rendering `<html lang dir>`. That makes `dir` correct in static HTML with no client-side flicker.

### Gaps
- I did not fetch current Lingui or i18next/react-i18next App Router docs this session, so I have no sourced 2026 status for them. They remain viable but need extra glue for RSC and routing.
- The exact latest next-intl 4.x patch version (Sep 2026) was not confirmed.

---

## 3. Content model for bilingual section data, per-language publish status, missing translations

### Takeaway
The dominant pattern among visual-editor CMSs is **field-level localization**: one shared structure with translatable fields stored as `{en, ar}` objects. Storyblok, Builder.io and Payload all offer it. They also offer a "separate tree per locale" escape hatch (Storyblok folder-level, Builder whole-entry) for markets whose structure diverges. Puck has **no built-in content localization**, only UI dictionaries (0.23, Aug 2026), so the studio must implement the model itself. Per-locale publish status is supported natively only by Payload's still-experimental `localizeStatus`. Elsewhere, model it as a per-locale status map.

### Cited Findings
**Puck**
- Puck's `dictionary` prop translates **Puck's own editor UI strings only**. There is no content localization, no multi-locale page data and no RTL guidance in the localization docs. The docs suggest resolving `react-i18next`/`next-intl` strings into the dictionary — [Puck docs: Localization](https://puckeditor.com/docs/integrating-puck/localization)
- **Changelog:**
  - Latest release is 0.23.0 (2026-08-07, "add dictionary").
  - 0.21.0 (2026-01-14) renamed the package to `@puckeditor/core` and added a built-in `richtext` field.
  - 0.22.0 (2026-06-24) added `iframe.syncHostStyles`.
  - RTL fixes: 0.18.2 (2025-01-31, "fix RTL drag-and-drop behaviour", "update styles for RTL") and 0.16.2 (2024-11-07, RTL styles in the action bar overlay).

  — [Puck CHANGELOG](https://github.com/puckeditor/puck/blob/main/CHANGELOG.md)
- In the "Multilingual Strategy" discussion, maintainer chrisvxd suggested three routes:
  - offload translations to an external CMS (`external` field)
  - custom fields that store `{ en: "Hello, world", de: "Hallo, Welt" }` and show multiple inputs toggled by tabs or buttons
  - a plugin that adds a language switcher

  The last substantive comment is from Nov 2023. There is no official roadmap for content i18n — [Puck discussion #190](https://github.com/puckeditor/puck/discussions/190) **[pre-2025]**

**Payload CMS (v3)**
- Localization config includes:
  - a `locales` array whose objects carry `code`, `label`, `rtl: true` (RTL input alignment when that locale is active) and `fallbackLocale`
  - a required `defaultLocale`
  - `fallback`, which defaults to **true**

  Fields opt in with `localized: true` and are stored as locale-keyed objects. Localizing an array or blocks field localizes all nested fields, giving a whole separate block list per locale. `filterAvailableLocales` can scope locales per tenant or user — [Payload docs: Localization](https://payloadcms.com/docs/configuration/localization)
- **Per-locale publish status:**
  - `experimental.localizeStatus: true` (config root) plus `versions.drafts.localizeStatus: true` (per collection) turns `_status` into a locale-keyed object, for example `{ en: 'published', ar: 'draft' }`.
  - This allows publishing or unpublishing single locales with locale-aware UI and version history.
  - It is flagged **experimental/beta**.

  — [Payload docs: Localization](https://payloadcms.com/docs/configuration/localization); [Payload discussion #4194 "Publish Individual Locales"](https://github.com/payloadcms/payload/discussions/4194)
- **Open bugs** show the feature is rough:
  - `locale:'all'` queries with an `_status` filter silently return 0 docs, and generated types do not reflect the per-locale shape — [Payload issue #17923](https://github.com/payloadcms/payload/issues/17923)
  - a nested Local API call with a different `locale` can write localized values into the wrong locale — [Payload issue #18246](https://github.com/payloadcms/payload/issues/18246)

**Storyblok**
- **Field-level translation:** one story, with translatable fields toggled per locale in the Visual Editor. Use it when structure is the same across languages.
- **Folder-level translation:** one content tree per language. Use it when structure differs or separate teams own markets.

  — [Storyblok: Internationalization concepts](https://www.storyblok.com/docs/concepts/internationalization); [Storyblok tutorial: field vs folder level](https://www.storyblok.com/tp/setup-field-and-folder-level-translation); [Storyblok: comparison of localization options](https://www.storyblok.com/mp/comparison-localization-options)

**Builder.io**
- Builder offers three options: inline field-level localization in the Visual Editor, whole-entry localization, and external translation-provider integrations.
- Custom component inputs can set `localized: true` (beta), which hands the component an object keyed by locale.
- Passing `locale` to `BuilderComponent` resolves localized inputs for preview and render.

  — [Builder.io: Localization intro](https://www.builder.io/c/docs/localization-intro); [Builder.io: Field-level (inline) localization](https://www.builder.io/c/docs/localization-inline); [Builder.io: Integrate localization](https://www.builder.io/c/docs/localization-integrate)
- Known footgun: localized blocks look right in the editor but render `[object Object]` when published if the locale is not passed at render time — [Builder.io forum](https://forum.builder.io/t/localized-blocks-look-correct-in-visual-editor-show-as-object-object-when-published/3463)

### Inferences
- **Recommended model for a Puck-based studio.** It combines field-level localization with a per-locale page envelope:
  ```ts
  Page {
    id, siteId, templateId,
    layout: PuckData,                 // ONE shared tree: section order, images, styles, settings
    // translatable props inside layout are stored as { en: string; ar: string }
    locales: {
      en: { status: 'draft'|'published', slug: 'services', seo: {title, description, ogImage?}, publishedAt },
      ar: { status: 'draft'|'published', slug: 'خدمات' | 'services', seo: {...}, publishedAt }
    }
  }
  ```
  Per-section escape hatch: `visibleIn: ('en'|'ar')[]`, so a section can exist in only one language without forking the tree.
- **Why not separate trees per locale (Storyblok folder-level style)?** Every layout change would have to be made twice by a 1–2 person team, and structural drift across 30 sites becomes an ongoing maintenance cost. Templates are cloned identically in both languages, which is exactly the "same structure, different words" case Storyblok recommends field-level translation for.
- **A practical Puck implementation trick (unverified design proposal, not a documented Puck feature):**
  - Keep Puck operating on plain strings. When the editor switches locale, project the localized tree into a single-locale `Data`: `{en, ar}` becomes a string for the active locale.
  - On every `onChange`, merge edited strings back into that locale's slot, and merge structural changes (add, move, delete section) into the shared tree.
  - This keeps Puck's native `text`/`textarea`/`richtext` fields and inline canvas editing working. A custom `{en, ar}` field (the maintainer's suggestion) would bypass those.
  - Mark translatable props in each component config, for example with a studio-level wrapper `t('text')`.
- **Per-language publish status:** keep `locales[lng].status` in the envelope. Static generation (`generateStaticParams`), sitemap and hreflang include only `(page, locale)` pairs that are published. This mirrors Payload's `localizeStatus` shape without depending on an experimental feature.
- **Missing translations:** for a public business site, **hide rather than fall back**.
  - An unpublished locale is not generated at all (404, or redirect to the other language's page with a notice), and it is excluded from hreflang and the sitemap.
  - Inside a published locale, block "Publish AR" until all required AR fields are filled, which is a completeness check in the editor.
  - Showing English text inside an RTL Arabic page is worse than not showing the page. Payload's default `fallback: true` is a CMS convenience, not a public-site recommendation.
  - Optional fields (for example a secondary tagline) can be omitted per locale.
- **Payload + Lexical as an alternative:** it gets field localization and RTL input alignment for free, but per-locale status is experimental with open data-integrity bugs (#17923, #18246). That is a risk for a tiny team.

### Gaps
- I found no official Puck example or plugin (as of 0.23) for field-level content localization. Community plugins may exist but none were verified.
- I did not verify how Puck's inline (canvas) text editing behaves with non-string (object) prop values. Treat the projection approach as a design proposal to prototype.
- GrapesJS and Craft.js localization and RTL support were not researched this session.

---

## 4. Editor experience: RTL canvas, locale preview, side-by-side fields, rich text (Tiptap/Lexical), mixed-direction text

### Takeaway
The editor canvas must render the page exactly as the public site does, with `lang`/`dir` on the iframe document for the active locale. Puck renders the canvas in an iframe (since 0.14) and has had RTL drag-and-drop fixes (Jan 2025). Pair it with a sidebar that shows the other language's value read-only next to the active-locale input. For rich text, Tiptap (the basis of Puck's `richtext` field) now has a built-in `setTextDirection` (`ltr`/`rtl`/`auto`). Lexical (Payload) auto-detects direction per block, but Payload's admin still has RTL gaps. For mixed Arabic/English runs, follow W3C: `dir` on known-direction spans, `<bdi>`/`dir="auto"` for unknown content, and Unicode isolates in attributes and `<title>`.

### Cited Findings
- **Puck canvas:**
  - iframe support since 0.14.0 (2024-03-28) and an `iframe.syncHostStyles` prop since 0.22.0 (2026-06-24)
  - RTL drag-and-drop fix and RTL styles in 0.18.2 (2025-01-31); RTL action-bar overlay fix in 0.16.2 (2024-11-07)

  — [Puck CHANGELOG](https://github.com/puckeditor/puck/blob/main/CHANGELOG.md). Puck exposes an `iframe` override for customizing the iframe document — [Puck docs: overrides.iframe](https://puckeditor.com/docs/api-reference/overrides/iframe)
- Puck's maintainer suggests multiple language inputs toggled via tabs or buttons in custom fields — [Puck discussion #190](https://github.com/puckeditor/puck/discussions/190) **[pre-2025]**
- **Tiptap:**
  - The core `setTextDirection` command sets `ltr`, `rtl` or `auto` on nodes at the selection, position or range. `auto` detects direction from the first strong character in each node. `unsetTextDirection` also exists.
  - There is an official text-direction/RTL example.

  — [Tiptap: setTextDirection](https://tiptap.dev/docs/editor/api/commands/nodes-and-marks/set-text-direction); [Tiptap example: Text direction & RTL](https://tiptap.dev/docs/examples/basics/text-direction). Community extensions (`tiptap-text-direction`) auto-apply `dir` per node — [tiptap-text-direction](https://github.com/amirhhashemi/tiptap-text-direction)
- **Payload/Lexical:**
  - A Payload issue reports that in the localization example the document direction stays LTR even though the Arabic locale has `rtl: true` — [Payload issue #10344](https://github.com/payloadcms/payload/issues/10344)
  - Another issue reports the Payload dashboard, admin bar and templates lack RTL support — [Payload issue #11162](https://github.com/payloadcms/payload/issues/11162)
  - A third-party issue notes Lexical emits `dir="auto"` on its top-level block and computes Arabic as RTL — [synara issue #1068](https://github.com/Emanuele-web04/synara/issues/1068) *(secondary source)*
- **W3C bidi guidance:**
  - Wrap opposite-direction phrases tightly in an element with `dir`, which fixes most problems.
  - For runtime-injected or unknown-direction text, use `dir="auto"` or `<bdi>`. Both isolate the text and use its first strong character.
  - Fix numbers and punctuation spilling over by wrapping phrases or adding `&rlm;`/`&lrm;`.
  - Where markup is impossible (`<title>`, attribute values), use RLI U+2067 / LRI U+2066 / FSI U+2068 closed with PDI U+2069.

  — [W3C: Inline markup and bidirectional text in HTML](https://www.w3.org/International/articles/inline-bidi-markup/)
- **CSS `unicode-bidi`:** `plaintext` determines direction from the element's own content (UBA rules P2/P3), ignoring the parent. `isolate` isolates content from siblings. MDN warns authors to prefer HTML `dir` and `<bdi>` over setting `unicode-bidi` directly — [MDN: unicode-bidi](https://developer.mozilla.org/en-US/docs/Web/CSS/unicode-bidi)

### Inferences
- **Editor UX recommendation:**
  1. A top-bar locale switch (EN | AR) that re-renders the Puck canvas iframe with `<html lang="ar" dir="rtl">`, loads the Arabic font, and wraps content in the same `DirectionProvider` as production. Set this via the `iframe` override on the iframe `document`.
  2. Field panel inputs get `dir` matching the active locale, and show a greyed "EN: …" reference line under each AR input (and vice versa).
  3. Per-locale completeness badges ("AR: 12/14 fields") and per-locale Publish buttons.
  4. An optional split-preview mode: two iframes side by side, EN and AR. It is cheap because sections are pure functions of data.
- **Rich text:**
  - Use Tiptap with the editor's base direction set from the active locale, and enable `setTextDirection('auto')` per paragraph so an English product name or an English paragraph inside Arabic content renders correctly.
  - Serialize `dir` attributes into the stored HTML/JSON so the public renderer reproduces them.
  - Avoid letting editors set `text-align: left/right`. Offer start, center and end only.
- **Mixed-direction content on sites:**
  - Brand names, emails, URLs, prices and phone numbers inside Arabic text go in `<bdi>` or `<span dir="ltr">`.
  - Card titles and testimonial names from data use `dir="auto"`.
  - Page `<title>` and meta descriptions in Arabic that start with a Latin brand name may need an RLI…PDI wrap to display correctly in browser tabs and SERPs. This is a low-cost utility function.
- Since Puck 0.21+ has a built-in `richtext` field (Tiptap-based per community knowledge; unverified), check whether it exposes Tiptap extensions for `textDirection`. If not, write a custom field.

### Gaps
- I did not confirm whether Puck's built-in `richtext` field is Tiptap-based or whether it exposes direction configuration.
- I did not verify which Tiptap major version introduced `setTextDirection` as a core command (likely v3, 2025).
- I found no systematic source on caret and selection bugs in contentEditable with mixed Arabic/Latin text in 2025–2026 browsers.

---

## 5. Arabic typography: fonts, pairing, next/font, variable fonts, sizing/leading, letter-spacing

### Takeaway
Use a Google Fonts Arabic family that is variable and includes a Latin subset, so one family covers both scripts consistently: Cairo, Readex Pro, Alexandria, Noto Kufi/Sans Arabic, Changa or Rubik. Otherwise pair a static Arabic family (IBM Plex Sans Arabic, Tajawal, Almarai) with a matching Latin face. The UAE federal design system uses Noto Kufi Arabic (body) plus Alexandria (headings) with Roboto/Inter for English, which is a strong, locally legitimate default. Never letter-space Arabic, give it more line-height, and size it about 10–15% up relative to Latin.

### Cited Findings
- **[empirical]** Google Fonts CSS2 API tests (2026-09-29).

  Variable-weight families that returned HTTP 200 for a weight range, all with an `arabic` subset:

  | Family | Weight range | Other subsets |
  |---|---|---|
  | Cairo | 200–1000 | latin, latin-ext |
  | Readex Pro | 160–700 | latin, latin-ext, vietnamese |
  | Alexandria | 100–900 | latin, latin-ext, vietnamese |
  | Noto Kufi Arabic | 100–900 | latin, latin-ext, math, symbols |
  | Noto Sans Arabic | 100–900 | latin, latin-ext, math, symbols |
  | Noto Naskh Arabic | 400–700 | latin, latin-ext, math, symbols |
  | Changa | 200–800 | latin, latin-ext |
  | Vazirmatn | 100–900 | latin, latin-ext |
  | Baloo Bhaijaan 2 | 400–800 | latin, latin-ext, vietnamese |
  | Rubik | 300–900 | also cyrillic, hebrew, latin |

  Static families (a range request failed with HTTP 400; discrete weights worked):

  | Family | Weights |
  |---|---|
  | IBM Plex Sans Arabic | 100/200/300/400/500/600/700 |
  | Tajawal | 200/300/400/500/700/800/900 |
  | Almarai | 300/400/700/800 |
  | Amiri, Zain | static |

  Sources: [Google Fonts: IBM Plex Sans Arabic](https://fonts.google.com/specimen/IBM+Plex+Sans+Arabic); [Fontsource: IBM Plex Sans Arabic](https://fontsource.org/fonts/ibm-plex-sans-arabic)
- **UAE Design System 2.0 (federal):**
  - English: Roboto (primary) and Inter (headings). Arabic: **Noto Kufi Arabic** (primary) and **Alexandria** (headings/titles).
  - Fonts are served via Google Fonts, with the fallback stack `font-family: "Noto Kufi Arabic", sans-serif`.
  - Type scale is 1.333 (Major Third) from a 16px base. Body line-height is at least 1.5 per WCAG 1.4.12.

  — [UAE Design System 2.0: Typography](https://designsystem.gov.ae/guidelines/typography)
- **Practitioner guidance:**
  - Noto Sans Arabic is a practical UI default, Noto Naskh Arabic suits long-form reading, and Noto Kufi Arabic suits structured headings.
  - Cairo and Tajawal are among the most widely used Arabic UI fonts.
  - IBM Plex Sans Arabic is the natural pick if Latin uses Plex.
  - Suggested pairings: Almarai + IBM Plex Sans Arabic, Changa + Noto Sans Arabic, Rubik + Readex Pro.

  — [Lahjty Arabic Font Pairer](https://www.lahjty.com/en/arabic-font-pairer) *(commercial tool page; medium reliability)*
- **Sizing:** Arabic should be about 10–15% larger than Latin for equal readability (for example 16px EN ≈ 17–18px AR), and body line-height 1.6–1.8 vs 1.4–1.5 for Latin because of diacritics above and below the baseline — [Voxire: Arabic RTL typography 2026 guide](https://voxire.com/blog/arabic-rtl-typography-web-design-2026/); [Santa Media: Arabic website UX (UAE & Saudi)](https://santa-media.co/blog/ux-design-principles-arabic-websites) *(agency blogs, 2026; practitioner opinion, not standards)*
- **Rendering rules:**
  - Remove `letter-spacing` on Arabic because it disconnects letters.
  - Test line-height so kasra and other diacritics are not clipped.
  - Default underlines overlap diacritics; consider `text-decoration-skip-ink` or a box-shadow underline.
  - Avoid translucent (rgba/opacity) Arabic text because of rendering artifacts.
  - Font fallback is per character, so pair Arabic and Latin stacks deliberately.

  — [rtlstyling.com](https://rtlstyling.com/posts/rtl-styling)

### Inferences
- **Default recommendation for templates:** define per-locale font tokens in Tailwind v4 `@theme`, for example `--font-sans` switched by `:lang(ar)`, or a `data-locale` attribute. Load fonts via `next/font/google` with `subsets: ['arabic']` for AR and `['latin']` for EN, and `display: 'swap'`. Candidate pairings:
  - (a) **Alexandria (headings) + Noto Kufi Arabic (body)** for AR, with Inter/Roboto for EN. This mirrors the UAE government design system.
  - (b) **IBM Plex Sans Arabic + IBM Plex Sans** for a corporate look.
  - (c) **Cairo or Readex Pro** alone as a single variable family covering both scripts. This is the cheapest option, with one file per subset and no weight-matching problem.
- **Offer 3–5 curated font pairs per template,** not arbitrary font choice. Arabic-Latin pairing quality (x-height versus Arabic "tooth" height, weight matching) is hard for non-specialist staff to judge.
- **Global CSS for Arabic:**
  - `:lang(ar) { letter-spacing: 0 !important; }` to kill `tracking-*` utilities that templates apply for English headings
  - `:lang(ar) { line-height: 1.7 }` for body
  - `text-transform: uppercase` is meaningless in Arabic, so do not rely on it for emphasis
  - add an Arabic size bump (around 1.1×) via a CSS variable
- Variable fonts (Cairo, Readex Pro, Alexandria, Noto Kufi) give editors a full weight range with one request. Prefer them for a "Canva-like" styling panel.

### Gaps
- I did not fetch Next.js `next/font` docs this session. `subsets: ['arabic']` validity is inferred from the Google Fonts subset data above, which is standard next/font behavior but unverified here.
- I found no type-foundry-authored (2023–2026) article with measured size or leading ratios. The 10–15% and 1.6–1.8 figures come from agency blogs.
- Licensing for "Dubai Font" (the Dubai government font) was not researched. It is not on Google Fonts.

---

## 6. Machine translation assistance for staff (DeepL, Google, LLMs) and Arabic quality

### Takeaway
DeepL has supported Arabic (Modern Standard Arabic) in the Translator and the API since Jan 2024, and added Arabic document translation for MENA businesses in Apr 2025. LLMs are competitive, especially for adapting formality and technical terms. Evidence quality on rankings is weak and mostly vendor or blog material. Offer MT as a "Draft AR from EN" button per field or per page, always marked as needing human review before the Arabic locale can be published.

### Cited Findings
- **DeepL Arabic:**
  - Released on DeepL Translator 2024-01-25, its first RTL language, with apps and **API access**.
  - It targets Modern Standard Arabic, "the official written form used across governments, media, and business."

  — [DeepL blog: DeepL Translator welcomes Arabic](https://www.deepl.com/en/blog/deepl-welcomes-arabic); [DeepL press release](https://www.deepl.com/en/press-release/deepl-expands-language-offering-through-addition-of-arabic); [DeepL: launching Arabic for 400M speakers](https://www.deepl.com/en/blog/meet-deepl-for-arabic-speakers) **[pre-2025 launch]**
- DeepL launched an Arabic Document Translation tool for MENA businesses on 2025-04-30 — [Zawya press release](https://www.zawya.com/en/press-release/companies-news/deepl-launches-arabic-document-translation-tool-to-support-businesses-across-mena-dricx2q4); [Entrepreneur Middle East](https://mena.entrepreneur.com/growth-strategies/breaking-boundaries-how-deepls-new-arabic-document/491444)
- DeepL claims its next-gen LLM outputs needed 2–3× fewer edits than Google or GPT-4 in its own blind tests. This is **a vendor claim** — [DeepL blog: next-gen language model](https://www.deepl.com/en/blog/next-gen-language-model)
- **Blog-level benchmarks (low reliability, conflicting):**
  - One ranks DeepL > GPT-4 > Claude 3.5 > Gemini 1.5 for Arabic. It says DeepL's BLEU edge comes from formal MSA, while LLMs adapt formality and technical terms better — [IntlPull LLM translation benchmark 2026](https://intlpull.com/blog/llm-translation-quality-benchmark-2026)
  - Another says modern LLMs match or exceed DeepL in blind tests — [Blend: Best LLMs for translation 2025](https://www.getblend.com/blog/which-llm-is-best-for-translation/)
  - An Arabic-focused comparison of DeepL, Google and Microsoft exists — [WA Translator: DeepL vs Google vs Microsoft Arabic 2025](https://watranslator.com/deepl-vs-google-vs-microsoft-arabic-2025/)
  - Arabic is repeatedly cited as the hardest pair because of morphology, diglossia (MSA vs dialects) and RTL formatting.
- A peer-reviewed 2025 study compares rule-based MT, NMT (Google Translate) and LLMs (ChatGPT) for Arabic–English — [MDPI Information 16(6):440 (2025)](https://doi.org/10.3390/info16060440) *(full text returned 403; results not extracted)*
- An older academic evaluation of Bard and ChatGPT on 10 Arabic varieties shows quality varies strongly by variety, with MSA strongest — [TARJAMAT (arXiv 2308.03051)](https://arxiv.org/pdf/2308.03051) **[pre-2025, 2023]**

### Inferences
- **Recommendation:** implement MT behind a small server action with a provider interface.
  - **DeepL API** as the default for straight UI and body copy (MSA, predictable, has an API).
  - An **LLM** (for example Claude or GPT via API) for marketing copy, using a system prompt that pins:
    - Modern Standard Arabic, formal business register suitable for UAE customers
    - Western digits (0–9)
    - brand, product and person names left in Latin script unless the client's glossary says otherwise
    - no dialect
    - preserve Markdown/HTML tags and `{placeholders}`
  - Store `translationSource: 'mt' | 'human'` per field and require a human "Reviewed" tick (or at least a full-page review) before `locales.ar.status` can become `published`.
- Maintain a **per-client glossary** (business name, service names, Emirate names such as دبي and أبوظبي) and feed it to either provider.
- For the **bilingual inbox**, offer an inline "translate this message" helper for owner-facing enquiries. Customers write in Gulf dialect or Arabizi, where MSA-tuned MT is weaker, so show the original text alongside.

### Gaps
- I found no rigorous, independent 2025–2026 benchmark specifically for EN→AR (MSA) marketing copy across DeepL, Google and current frontier LLMs. The available rankings are blogs or vendor claims.
- I did not verify DeepL glossary support for Arabic or Google Cloud Translation's Arabic LLM-mode quality.

---

## 7. SEO for bilingual UAE sites: hreflang codes, x-default, slugs, structured data

### Takeaway
Google accepts either language-only (`en`, `ar`) or language-region (`en-AE`, `ar-AE`) hreflang. Region-only codes are invalid. Every page must list itself and all alternates reciprocally with absolute URLs, and `x-default` is recommended for the language-neutral entry. Google encourages audience-language words in URLs (Arabic slugs percent-encoded are fine) and hyphens as separators. Google detects page language algorithmically, not from `lang`/hreflang. Generate hreflang only for locales that are actually published.

### Cited Findings
- **Google hreflang rules** (page updated 2026-09-21):
  - Language uses ISO 639-1 and optional region uses ISO 3166-1 alpha-2 (for example `en-GB`).
  - **A country code alone is not allowed.**
  - `x-default` covers unmatched languages or language selectors.
  - Each version must list itself and all others, and non-reciprocal pairs are ignored.
  - There are three methods: HTML `<link>`, HTTP `Link` headers, and sitemap `<xhtml:link>` with `xmlns:xhtml`.
  - URLs must be fully qualified (`https://…`).
  - Google does **not** use hreflang or `lang` to detect page language.

  — [Google Search Central: Localized versions (hreflang)](https://developers.google.com/search/docs/specialty/international/localized-versions)
- **Google URL structure guidance** (updated 2025-12-10): "Use words in your audience's language in the URL (and, if applicable, transliterated words)". Non-ASCII characters should be percent-encoded in links, with an Arabic example (`نعناع` → `%D9%86%D8%B9…`). Use hyphens rather than underscores — [Google Search Central: URL structure](https://developers.google.com/search/docs/crawling-indexing/url-structure)
- next-intl's automatic `Link` header lists all locales plus `x-default`. The docs advise disabling it when pages have locale-specific availability, and using `pathnames` for localized slugs — [next-intl routing configuration](https://next-intl.dev/docs/routing/configuration)

### Inferences
- **hreflang codes:** on a `.ae` ccTLD (already a strong UAE signal), use `hreflang="en"` and `hreflang="ar"`, plus `x-default` pointing at `/en/...` or at the root `/` language redirect.
  - Use `en-AE`/`ar-AE` only if a client ever runs a separate regional variant, such as a KSA version at `/ar-sa/`.
  - Language-only codes avoid excluding GCC Arabic speakers and are simpler to get right.
  - Both are valid per Google.
- **Slugs:** a pragmatic default for a small team is **English/transliterated slugs shared by both locales**, for example `/ar/services`.
  - This is simpler routing, shareable URLs survive messaging apps, and it avoids percent-encoding ugliness in WhatsApp and SMS.
  - Allow an **optional per-locale Arabic slug** (`/ar/خدمات`) for SEO-minded clients, since Google explicitly supports audience-language URLs.
  - Store `slug` per locale in the page envelope (section 3) either way. Implement with next-intl `pathnames` for static route segments and CMS slugs for dynamic ones.
- **Metadata per locale:** `generateMetadata` returns locale-specific `title`, `description`, `openGraph.locale` (`ar_AE`/`en_AE`) and `alternates.languages` computed from published locales only. `sitemap.ts` emits one `<url>` per published `(page, locale)` with `alternates.languages`.
- **Structured data:** emit a JSON-LD `LocalBusiness` on each locale's pages in that language: `name`, `description` and `address` in Arabic on `/ar`, `inLanguage: 'ar'`, and the same `@id`, telephone (E.164) and geo coordinates across both. Keep `url` pointing to the locale's own URL.

### Gaps
- I did not fetch Google's LocalBusiness structured-data docs this session. The multilingual JSON-LD recommendation is standard practice but unverified here.
- I found no UAE-specific data on whether Arabic-script slugs measurably improve rankings or CTR versus English slugs.

---

## 8. Testing RTL: visual regression in both directions

### Takeaway
Use Playwright `toHaveScreenshot()` with a locale × viewport project matrix (en/ar × mobile/desktop) per template and section. Generate baselines in a pinned Docker image, because font and OS rendering differences are the main flake source, and Arabic shaping is especially sensitive to them. Add cheap semantic assertions (`dir`/`lang`, no horizontal overflow, icon flip) so a consistently wrong layout cannot be approved as a baseline.

### Cited Findings
- **Playwright visual comparisons:**
  - The first run creates baselines. Rendering varies by host OS, version, settings, hardware, power source and headless mode, so generate baselines in an identical environment, and Docker is recommended.
  - Snapshot names include browser and platform (for example `…-chromium-darwin.png`).
  - `maxDiffPixels` tolerates noise, and `stylePath` injects CSS to hide volatile elements.
  - `--update-snapshots` refreshes baselines.

  — [Playwright docs: Visual comparisons](https://playwright.dev/docs/test-snapshots)
- **Practitioner guides:**
  - Loop tests over locales (LTR and RTL) with separate baselines, using `animations: 'disabled'` and `caret: 'hide'`.
  - Direction bugs are spatial, but pixel diffs need pairing with semantic and geometric assertions, or a tolerant threshold can approve a consistently wrong layout.

  — [QASkills: Testing RTL layouts with visual regression](https://qaskills.sh/blog/testing-rtl-layout-visual-regression); [Bug0: Playwright visual regression 2026](https://bug0.com/knowledge-base/playwright-visual-regression-testing) *(practitioner blogs)*
- A real-world issue argues RTL tests should assert pixels, not just computed styles — [BPtranslate issue #486](https://github.com/unfoldingWord-box3/BPtranslate/issues/486)

### Inferences
- **Recommended test setup for the studio:**
  1. A "section gallery" route that renders every section component with fixture data in both locales (`/en/_gallery`, `/ar/_gallery`). This is also useful as the editor's component palette.
  2. Playwright projects `en-desktop`, `ar-desktop`, `en-mobile` and `ar-mobile` using `toHaveScreenshot({ fullPage: true, animations: 'disabled' })`, run in the official Playwright Docker image with Arabic fonts self-hosted via next/font, so no network font variance.
  3. Assertions per page:
     - `html[dir]` and `lang` are correct
     - `document.documentElement.scrollWidth <= innerWidth`, since horizontal overflow is a classic RTL bug
     - the first nav item's bounding box sits on the right in AR
     - directional icons have a computed transform in RTL
  4. A static lint (grep or a custom ESLint rule) failing on physical Tailwind classes (`ml-`, `pr-`, `left-`, `text-left`, `rounded-l`, `border-r`, and so on) in `sections/**`. The `shadcn migrate rtl` codemod shows the mapping table to enforce.
  5. Per customer site, a smoke test that visits every published `(page, locale)` from the sitemap and checks for a 200 status, correct `<link rel="alternate" hreflang>` reciprocity, and no untranslated EN strings on AR pages. A simple heuristic is to flag long Latin-only text nodes in `/ar/` pages.

### Gaps
- I found no specific open-source ESLint plugin for "physical Tailwind classes" that is verified current for Tailwind v4.3.
- I did not evaluate hosted visual-testing services (Chromatic, Argos, Percy) for RTL-specific features.
