# Section library UI patterns: a11y, RTL, maps, phones, bidi, contrast (P1-06)

Date: 2026-10-05 · Installed versions: react@19.3.0, next@16.3.7, tailwindcss@4.3.3. `radix-ui` / `@radix-ui/react-dialog` and `embla-carousel` are NOT installed (checked `node_modules/.pnpm`).

Evidence labels: **[verified]** fetched or read this session; **[memory]** from prior knowledge, not re-fetched (treat as unverified until checked).

## Summary (what to do)

- **Header**: disclosure pattern (button `aria-expanded` + `aria-controls`), no focus trap, no modal. Escape closes and returns focus to the button. Skip link as the first focusable element in the site layout.
- **FAQ**: native `<details>/<summary>`, zero JS. No exclusive `name` by default (optional prop). Do not rely on a heading inside `<summary>`; the section has its own `<h2>`.
- **Lightbox**: native `<dialog>` + `showModal()` (small client component). No Radix. In RTL, ArrowLeft = next, ArrowRight = previous; swipe direction flips.
- **Carousel**: CSS scroll-snap, no Embla, no autoplay. Buttons must scroll direction-aware. If a dependency is ever needed: embla-carousel 8.6.0 (MIT) supports `direction: 'rtl'`.
- **Maps**: no iframe on page load. Click-to-load OpenStreetMap embed, plus always a link-out ("Open in Google Maps / OSM"). Do not use `output=embed` Google iframes.
- **Phones**: store E.164; `tel:+97141234567`; `https://wa.me/971501234567?text=<encodeURIComponent>`; display `+971 4 123 4567` / `+971 50 123 4567`, always in `<bdi dir="ltr">`.
- **Bidi**: one shared pure function that walks text nodes (never regex on raw HTML) and wraps emails, URLs, phones and AED amounts in `<bdi dir="ltr">`.
- **Motion/contrast**: `motion-safe:` for any animation; pick foreground on theme colours by WCAG contrast (black/white crossover at relative luminance 0.179) and assert >= 4.5:1 for every preset in a unit test.
- **Floating button**: fixed at `end-4 bottom-4` plus `env(safe-area-inset-*)`, reserve bottom padding on the footer, accessible name "Chat on WhatsApp", localized.

## Verified facts

- Fact: `<details name="x">` groups details into an exclusive accordion; `<details>` implicit role is `group`; widely supported since Jan 2020 (the `name` attribute support versions were not stated on the page). Source: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/details **[verified]**
- Fact: `<dialog>` baseline since March 2022. With `showModal()`: focus goes to first focusable element (use `autofocus` to override), background becomes inert, Esc closes (`closedby` defaults to `closerequest`), `aria-modal` is implicit, `::backdrop`, `dialog:modal`, `requestClose()`, `closedby="any"` for light dismiss exist. Source: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog **[verified]**
- Fact: APG disclosure navigation: `aria-expanded` + `aria-controls` on the button; Escape closes an open dropdown and returns focus to its button; the example avoids `role="menu"` for site navigation. Source: https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/examples/disclosure-navigation/ **[verified]**
- Fact: APG carousel: auto-rotation needs a stop/start button, must stop on keyboard focus and hover; `aria-roledescription="carousel"` / `"slide"`; slides need accessible names or "3 of 10". Source: https://www.w3.org/WAI/ARIA/apg/patterns/carousel/ **[verified]**
- Fact: embla-carousel latest 8.6.0, MIT, last modified 2026-08-21, unpacked 489 KB (all files; the UMD build is 17.9 KB raw, 7.2 KB gzip, measured), dist-tag `next` = 9.0.0-rc03. `embla-carousel-react` 8.6.0, MIT, peer react `^16.8 || ... || ^19`. Types: option `direction: 'ltr' | 'rtl'`. Source: `npm view embla-carousel ...` and `package/components/Options.d.ts`, `Axis.d.ts` from `npm pack embla-carousel@8.6.0` **[verified]**
- Fact: Google Maps Embed API requires `key=API_KEY` in the iframe src; requests are free with unlimited usage. The docs do not mention a keyless `output=embed` form. Source: https://developers.google.com/maps/documentation/embed/get-started **[verified]**
- Fact: OSM tile usage policy: visible "© OpenStreetMap contributors" attribution, not hidden behind a toggle; no bulk/prefetch/offline scraping; identifiable User-Agent for apps; keep valid Referer; no SLA, may block without notice. The policy page does not address iframe embeds or `export/embed.html`. Source: https://operations.osmfoundation.org/policies/tiles/ **[verified]**
- Fact: WCAG contrast: L = 0.2126 R + 0.7152 G + 0.0722 B (linearised sRGB); ratio = (L1 + 0.05) / (L2 + 0.05); 4.5:1 for normal text. Source: https://www.w3.org/WAI/WCAG22/Techniques/general/G18 **[verified]** (large text 3:1 and UI components 3:1 / SC 1.4.11 **[memory]**).
- Fact: tailwindcss 4.3.3 ships `motion-safe` and `motion-reduce` variants. Source: `node_modules/.pnpm/tailwindcss@4.3.3/node_modules/tailwindcss/dist/lib.js` **[verified]**
- Fact: UAE PDPL = Federal Decree-Law 45/2021, in force 2 Jan 2022; Art. 22 restricts cross-border transfers (adequacy or safeguards); personal data includes "electronic identifier". Executive Regulations: sources conflict on whether published. Source: https://securiti.ai/uae-personal-data-protection-law/ , https://abspartners.ae/cross-border-data-transfers-uae-pdpl/ (secondary, search snippets only) **[weak]**
- Fact: ADR-0010 requires automatic `<bdi dir="ltr">`/isolate wrapping of phone numbers, emails, URLs, `AED` amounts at render time, shared by canvas and renderer, sanitizer allowing `<bdi dir>`, plus an Arabic fixture test. Source: `docs/adr/0010-bilingual-editing-in-puck.md` lines ~41-75 **[verified]**

## Recommended approach

### 1. Header, mobile menu, skip link

- Disclosure, not modal: a nav list is ordinary content; trapping focus is for modal dialogs. A trap is not needed or appropriate (APG nav example has none). Rules: button `aria-expanded`, `aria-controls`, localized label ("Menu"/"القائمة", not changing when toggled); Escape closes and focuses the button; close on link activation and when crossing the desktop breakpoint; Tab flows naturally; menu panel shown/hidden with `hidden`.
- Progressive enhancement: render the nav visible by default and let the client component collapse it after hydration (otherwise no-JS users get no nav). Alternative: keep desktop-style wrapping nav on mobile for 3-5 links.
- Native `<dialog>.showModal()` is an acceptable alternative only for a full-screen overlay menu: inert background, Esc, and focus handling are free, but the nav is then inside a modal (not a page landmark while open) and needs a visible close button. Not recommended for small-business sites. Focus return to the invoker on close is the spec's dialog behaviour **[memory]**; test in Safari.
- Skip link: first element in `<body>` ("Skip to main content" / "تخطّي إلى المحتوى الرئيسي"), `href="#main"`, `<main id="main" tabindex="-1">`, visible on focus (`sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4`). Belongs to the site layout, not to the Header section variants (a site may lack a Header).

### 2. FAQ

```tsx
<details name={exclusive ? "faq" : undefined} className="group border-b">
  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 [&::-webkit-details-marker]:hidden">
    {q}
    <Chevron className="shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
  </summary>
  <div className="pb-4">{a}</div>
</details>
```

- Zero JS, works in static HTML, keyboard (Enter/Space), find-in-page can open closed content in Chromium **[memory]**. Prefer it over a custom APG accordion (the APG version needs JS, ids, aria-controls, arrow-key handling that is optional).
- Caveats **[memory, unverified]**: `<summary>` exposes button semantics so heading semantics of children may be dropped by some AT; don't depend on a heading inside summary. `<h3><summary>` is invalid (summary must be a direct child of details). Screen readers announce expanded/collapsed state inconsistently but acceptably. `name` exclusivity: Baseline 2024 (Chrome 120, Safari 17.2, Firefox 130 **[memory]**); where unsupported it degrades to independent details, which is fine, so it is a progressive enhancement. Chevron is symmetric; if arrow icons are directional, flip with `rtl:`.
- Optional: FAQPage JSON-LD; Google limited FAQ rich results to authoritative gov/health sites in 2023 **[memory]**, so low value.

### 3. Lightbox

- Native `<dialog>` in one client component (`GalleryLightbox`): thumbnails are `<button>`s (accessible name = alt/"Open image 3 of 10"); `showModal()`; `aria-label` on dialog; close button with `autofocus`; `close` event returns focus to the thumbnail (native dialog restores focus to the previously focused element **[memory]**; assert in Playwright on WebKit). Light dismiss: click on `<dialog>` itself (not inner content) or `closedby="any"` where supported. Scroll lock: `body:has(dialog[open]) { overflow: hidden }` (modal dialogs do not lock scroll by themselves **[memory]**).
- Radix Dialog is not installed and not needed; adding it costs extra JS on static sites. Do not add.
- Keys: Esc (native). Arrows follow the visual direction: LTR ArrowRight = next, ArrowLeft = previous; RTL reversed (ArrowLeft = next). Read direction from `dialog.closest('[dir]')` or `getComputedStyle(dialog).direction`. This is convention (APG tabs/carousel don't define it explicitly for RTL; mark **unverified as a standard**). Home/End optional.
- Swipe: LTR swipe left (finger moves toward start-side to end-side... i.e. dx < 0) = next; RTL swipe right (dx > 0) = next. Use pointer events, threshold ~50 px, ignore mostly vertical moves, `touch-action: pan-y`.
- Prev/next buttons: prev at inline-start, next at inline-end, chevrons mirrored with `rtl:-scale-x-100`; localized `aria-label` "Previous image"/"Next image" (ar: "الصورة السابقة"/"الصورة التالية"); counter text "3 / 10" in a polite live region (`aria-live="polite"`), formatted with `@alahillah/i18n` (latin digits). Disable/hide at ends or wrap, but be consistent.
- No JS fallback: thumbnails as `<a href={fullImage}>` that the client component intercepts.

### 4. Carousel

- Recommend CSS scroll-snap (`snap-x snap-mandatory overflow-x-auto`, children `snap-start`), no autoplay, no dots required. In RTL (`dir="rtl"`) the scroll origin is at the right and snap works automatically; `scrollLeft` is zero or negative **[memory]**. Buttons must be direction-aware: use `el.scrollBy({left: dir * el.clientWidth * 0.9, behavior: reduced ? 'auto' : 'smooth'})` with `dir = rtl ? -1 : 1` for "next", or `child.scrollIntoView({inline:'start', block:'nearest'})`, which is direction-safe.
- A11y: scroller `tabindex="0"` + `role="region"` + `aria-label` (axe "scrollable-region-focusable"), `aria-roledescription="carousel"` optional; slide labels "3 of 10"; no autoplay, which avoids WCAG 2.2.2 and the APG stop/start requirement. Respect `prefers-reduced-motion` for smooth scrolling.
- Embla only if swipe-physics/loop/dots are demanded: 8.6.0, MIT, actively maintained (Aug 2026), ~7 KB gzip core; `useEmblaCarousel({ direction: 'rtl' })` and the page must also have `dir="rtl"` **[memory for usage; type verified]**. Needs a new pinned dependency (CLAUDE.md rule 10) and an ADR/PR note. Verdict: not needed for P1-06 (Testimonials, Gallery, Services can be grid or scroll-snap).

### 5. Maps

- Recommended: **click-to-load facade** (client component or no-JS link): static card with address, "Load map" button, and permanent "Open in Google Maps" / "Open in OpenStreetMap" links. On click, inject `<iframe loading="lazy" title="Map: {business}" src="https://www.openstreetmap.org/export/embed.html?bbox=W%2CS%2CE%2CN&layer=mapnik&marker=LAT%2CLON">`. URL format **[memory]**; OSM's embed includes its own attribution and "View Larger Map" link, keep it visible (policy requires visible attribution). OSM's policy page does not cover the embed iframe: treat low-traffic business use as acceptable but unverified; no SLA.
- Link-out URLs **[memory]**: Google `https://www.google.com/maps/search/?api=1&query=LAT,LON` (or `&query=<urlencoded address>`; no key needed for Maps URLs); OSM `https://www.openstreetmap.org/?mlat=LAT&mlon=LON#map=17/LAT/LON`; Apple `https://maps.apple.com/?ll=LAT,LON&q=<name>`.
- Google keyless `maps.google.com/maps?...&output=embed`: undocumented, the official Embed API requires a key (verified); do not use (ToS and stability risk). A key in a static site would be exposed (referrer-restricted keys are possible but add setup per customer); skip.
- Static map images: OSM has no official static API; generating them by pulling tiles risks policy violation (no scraping). Skip, or let the owner upload a screenshot photo as an optional fallback image.
- Privacy: any third-party iframe sends visitor IP, UA and Referer to OSMF/Google on load; IP is an identifier (GDPR: personal data **[memory]**, CJEU Breyer; PDPL "electronic identifier" **[weak]**) and the servers are outside the UAE, hence PDPL Art. 22 considerations. Click-to-load gives informed action; add one line "Loading the map shares your IP address with OpenStreetMap" (EN/AR). Legal advice is outside this note: confirm with the privacy policy owner. Send default `referrerpolicy` (strict-origin-when-cross-origin); OSM asks that Referer not be suppressed.

### 6. Phone and WhatsApp

- Store one E.164 string (`+97141234567`); validate with `^\+971(?:[2-4679]\d{7}|5[024568]\d{7})$` **[memory; prefixes 50/52/54/55/56/58 for mobile, areas 2/3/4/6/7/9 for landline; verify against TDRA before enforcing, loosen to `^\+971\d{8,9}$` if unsure]**.
- Normalise owner input: strip spaces, `-`, `()`, `.`; `00971...` -> `+971...`; `05x...` -> `+9715x...`; drop a stray `(0)` after 971.
- `href="tel:+97141234567"`; WhatsApp `https://wa.me/971501234567?text=${encodeURIComponent(msg)}` (digits only, no `+`, no leading zeros, no spaces, per WhatsApp docs **[memory]**; wa.me is for numbers with WhatsApp; landlines don't work). Add `rel="noopener"` + `target="_blank"` for WhatsApp.
- Display: landline `+971 4 123 4567` (1-digit area + 7), mobile `+971 50 123 4567` (2-digit + 7); toll-free `800 1234` is local format **[memory]**. Render the visible text in `<bdi dir="ltr">`, and inside the link: `<a href="tel:..."><bdi dir="ltr">+971 4 123 4567</bdi></a>`. Put the format helper in `@alahillah/i18n` or `packages/sections` utilities (no new dependency; libphonenumber-js is MIT but large and unnecessary).
- Message text for `?text=` should be localized per page language.

### 7. Bidi auto-wrapping

Implement `isolateLtrRuns(node, locale)` once, used by renderer and Puck canvas. Walk React children / parsed DOM, visiting **text nodes only**, skipping `bdi`, `code`, `script`, `style`, and attribute values; operate on all locales (harmless in EN) or only AR. Order of passes: URL, email, phone, amount (single combined alternation with named groups avoids double-wrapping).

Starting regexes (JS, flags `gu`; need fixture-tuning) **[my sketch, unverified]**:

```
email  /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/
url    /(?:https?:\/\/|www\.)[^\s<>"'،؛؟]+/        // then trim trailing . , ; : ! ? ) ] and Arabic ، ؛ ؟
phone  /(?<![\d+])(?:\+|00)\d{1,3}(?:[\s.-]?\(?\d{1,4}\)?){2,5}(?!\d)/   // international
       /(?<![\d+])0[2-9]\d?[\s-]?\d{3}[\s-]?\d{4}(?!\d)/                // UAE local 04 123 4567 / 050 123 4567
       /(?<![\d+])(?:800|600)[\s-]?\d{3,6}(?!\d)/                         // toll-free/shared
amount /(?<![A-Za-z0-9])(?:(?:AED|Dhs?\.?)\s?\d[\d,]*(?:\.\d+)?|\d[\d,]*(?:\.\d+)?\s?(?:AED|Dhs?\b))(?![A-Za-z0-9])/i
```

Digits class should also accept Arabic-Indic `٠-٩` and `۰-۹` for pasted text (they are also LTR runs when grouped; wrapping is harmless).

- Pitfalls: JS `\b` is ASCII-only, so use explicit lookarounds; avoid matching dates (`2026-10-05`) and plain prices as phones (require `+`/`00`/leading `0` + length); trailing punctuation must stay outside the bdi; a phone separated by a space from a following Arabic word must not swallow the space (trim); don't wrap inside `<a>` text nodes twice (wrap inside the anchor, don't create an anchor); `<bdi>` must survive the sanitizer (`dir="ltr"` allowed); Latin brand names (e.g. "Al Ahillah Studio") are not covered by these patterns: either add an explicit "brand terms" list from company data or a conservative Latin-run pass (`[A-Za-z][A-Za-z0-9&'.-]*(?:\s+[A-Za-z][A-Za-z0-9&'.-]*)*`), noting that it may wrap English words used inline (usually desirable); decide in review. Unicode isolates (U+2066 LRI..U+2069 PDI) leave invisible characters in copy/paste and in `tel:` text; prefer `<bdi>`. iOS Safari auto-detecting phone numbers can inject its own links; leave as is or set `format-detection` deliberately.
- Test: ADR-0010 fixture (Arabic paragraph with `+971 4 123 4567`, `AED 99`, a brand name, an email, a URL) asserting output HTML and Playwright visual order.

### 8. Reduced motion and contrast

- Tailwind 4: `motion-safe:animate-...` for decorative animations (opt in), `motion-reduce:transition-none` to strip; global CSS `@media (prefers-reduced-motion: reduce){ html{scroll-behavior:auto} }`. Nothing should move for more than 5 s without a pause control (WCAG 2.2.2 **[memory]**). Prefer no parallax/autoplay at all.
- Contrast helper (build/test time, pure TS):

```ts
const lin = (c: number) => {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
export const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
export const onColor = (bg: string, light = "#ffffff", dark = "#111111") =>
  contrast(bg, light) >= contrast(bg, dark) ? light : dark;
```

Crossover of pure black/white is L = 0.179; with a near-black ink token compute rather than hard-code. Use 3-digit hex expansion and validate input.

- Presets test: for each theme preset assert `contrast(onColor(primary), primary) >= 4.5` and same for accent; page background vs text >= 4.5; primary used as link/text colour on the background >= 4.5; primary vs background as a UI boundary/focus ring >= 3 (SC 1.4.11 **[memory]**). If a preset fails, fix the colour, not the test. Also check text over hero images: require an overlay scrim (check worst-case) rather than relying on the photo.
- Studio: show a warning in the theme picker if an owner-chosen colour fails (future; out of scope here).

### 9. Floating WhatsApp/call button

- Site-level component in the layout (not per page): `fixed bottom-[max(1rem,env(safe-area-inset-bottom))] end-[max(1rem,env(safe-area-inset-right))]`. `end-*` is the logical property; `env(safe-area-inset-right)` is physical, so in RTL (button at left) use `inset-inline-end` with `max(1rem, env(safe-area-inset-left))` under `rtl:`; **[unverified]** whether Tailwind 4 has a safe-area utility, so use arbitrary values and test on a notch viewport. Page needs `viewport-fit=cover` for env() to be non-zero **[memory]**.
- Size >= 44x44 px (WCAG 2.5.8 min 24; target ≥ 44 **[memory]**), `z-index` below dialogs, not covering the footer or form submit buttons: add `pb-24` (or bottom padding equal to button size) to the footer/site wrapper, and hide it while a lightbox/menu dialog is open (native modal dialog sits in the top layer, so it covers it automatically).
- Accessible name: `aria-label` "Chat on WhatsApp" / "تواصل عبر واتساب" (visible icon only, so label is required); one action per button (WhatsApp) or two stacked (WhatsApp, call); `target="_blank" rel="noopener"`; visible focus ring; no pulsing animation unless `motion-safe:`.
- Render only when the company has a phone/WhatsApp number (data-driven).

## Pitfalls / gotchas

- `<details>`: styling `::marker` and `::-webkit-details-marker`; chevron rotation uses `group-open:`; don't animate height with JS.
- Native dialog: `display` overrides can break closed state (don't set `display:flex` on `dialog` without `:open`/`[open]`); no body scroll lock by default.
- Scroll-snap in RTL: `scrollLeft` negative; never compute scroll offsets with `left` assuming LTR.
- Any new dependency (Embla, libphonenumber-js, Radix) must be pinned exactly and justified; none is required.
- Static export: client islands only for Header menu, Lightbox, Carousel buttons, map facade, floating button is plain HTML.
- `tel:` links on desktop do nothing useful; keep the number as visible text.

## Conflicts and unverified items

- Heading inside `<summary>` semantics, the `name` attribute browser versions, dialog focus-return in Safari, and RTL arrow-key convention: unverified here; check in Playwright (Chromium, WebKit) and with VoiceOver.
- OSM embed (`export/embed.html`) terms are not covered by the tile policy page; the URL format is from memory.
- Google Maps URLs (`api=1&query=`), wa.me number format, and UAE number plan (valid prefixes) come from memory; confirm against developers.google.com/maps/documentation/urls, faq.whatsapp.com, TDRA.
- PDPL: sources are secondary and disagree on Executive Regulations status; not legal advice.
- Sections regexes are a starting sketch; tune with fixtures.
- Embla docs site (emblajs.com / embla-carousel.com/api/options) was unreachable/404; `direction` verified only via the shipped type definitions.

## Sources

- https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/details
- https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog
- https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/examples/disclosure-navigation/
- https://www.w3.org/WAI/ARIA/apg/patterns/carousel/
- https://www.w3.org/WAI/WCAG22/Techniques/general/G18
- https://operations.osmfoundation.org/policies/tiles/
- https://developers.google.com/maps/documentation/embed/get-started
- https://securiti.ai/uae-personal-data-protection-law/ and https://abspartners.ae/cross-border-data-transfers-uae-pdpl/ (secondary)
- npm registry: embla-carousel@8.6.0, embla-carousel-react@8.6.0 (`npm view`, `npm pack`)
- `node_modules/.pnpm/tailwindcss@4.3.3/.../dist/lib.js`; `docs/adr/0010-bilingual-editing-in-puck.md`
