# P1-06 summary: section library

Date: 2026-10-05 · Prompt: [P1-06](../prompts/phase-1/P1-06-section-library.md) · Detailed notes: [Puck config](2026-10-05-P1-06-puck-config.md), [section patterns](2026-10-05-P1-06-section-patterns.md).

## Decisions (approved 2026-10-05)

1. **Missing text granularity:** an optional prop missing in a language hides only that element; required text hides the section; list items hide individually. Implemented once in the engine (`localizeSection`, registry `optionalText`), so the snapshot, the gallery and the canvas agree. Refines ADR-0007's "hides the item".
2. **Map:** click-to-load OpenStreetMap embed with a privacy notice, plus permanent Google Maps / OpenStreetMap links. The embed URL format (`/export/embed.html?bbox=…&layer=mapnik&marker=…`) was checked on 2026-10-05 (HTTP 200, "OpenStreetMap Embedded").
3. **Screenshot baselines** come from the CI e2e workflow ("Rewrite screenshot baselines"), because Docker isn't installed on May's laptop.

## Findings while building

- No new dependency: CSS scroll-snap instead of Embla; native `<details>` for the FAQ; native `<dialog>` for the lightbox; `lucide-react` (already approved) for icons.
- Puck fields are plain data typed with a type-only import, so `puck.ts` files never load Puck. The render adapter (Puck slot components → content) belongs to the studio editor (P1-09).
- `bilingualSpec` adds an `object` kind (photos and buttons hold `{ en, ar }` alt and labels inside objects). The studio's `lib/bilingual` projection needs the same kind in P1-09.
- Every optional prop counts for missing-text hiding, not only bare optional text: otherwise an image whose alt text lacks Arabic would hide a whole hero.
- axe can't decide contrast for text over a photo (the background hero). The overlay (`slate-950` at 65%) is proven by a unit test to keep white text above 4.5:1 even over a white photo; axe checks contrast on every other gallery item in English (it skips Arabic text, P1-03).
- axe found two real issues, now fixed: `<dt>`/`<dd>` wrapped in an extra element inside `<dl>`, and `role="region"` on the carousel's `<ul>` (it removed the list semantics).
- The module registry's section names (P1-02 placeholders) now match the real section types; a test keeps them in step.
- The site renderer still renders the P0-03 spike sections; P1-10 switches it to this package (and to the engine snapshot v2).

## Review fixes (2026-10-05)

- code-reviewer (Major): a background hero whose photo is hidden in a language kept white text on the plain layout. White text now needs the photo; regression test in `hero.test.tsx`.
- security-reviewer (Medium): the map iframe is sandboxed (`allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox`, `allow=""`, `referrerpolicy="no-referrer"`); the E2E test checks it and that nothing reaches OpenStreetMap before the click (listening from page load).
- Theme contrast now also checks the primary colour on its 6% tint and that white or dark text reaches 4.5:1 on the accent (`themeContrastProblems`).
- Smaller fixes: keyboard focus moves to the map when it loads; the small-screen menu renders collapsed from the start with a `<noscript>` fallback (no layout shift, a real `<nav>` box); logos use `object-contain`; array items get an `id` when added in the editor (`defaultItemProps`); ServicesGrid renders nothing when no service matches; the footer address isolates LTR runs; the lightbox swipe surface is `touch-pan-y`; placeholder SVGs are served with `nosniff` and a CSP; Arabic copy uses one form of address and «د.إ» for prices.

## Follow-ups

- **P1-10 (forms, from the security review):** a versioned privacy notice with `consent_version` in the payload and `consent_at` stamped by the Worker; the form type from the route, never a hidden field; `formAction` from build config only (test the origin); reject submissions without a Turnstile token; `maxLength` mirroring the server limits; a honeypot that password managers won't fill.
- **P1-10 (renderer):** switch to these sections and snapshot v2; copy the placeholders into builds with the same headers; the image resolver returns same-origin variant paths only; never accept uploaded SVG; keep owner text within the 5000-character limit that bounds the bidi regex (or add a length guard).
- **`designs:validate`** still checks section props for structure only: the CLI must get the sections registry (the engine can't import `@alahillah/sections`).
- **`sites/p0-05-test`** stores spike sections (`Hero` without `variant`, `TextBlock`): move it to the new schemas as an explicit, recorded step before P1-10 renders it with this registry.
- **P1-09:** the studio projection (`lib/bilingual`) needs the `object` kind that `bilingualSpec` emits; a photo picker (`custom` field) must add its alt text to the spec.
- The "Photo 1 of 6" counter is concatenated from two labels; an ICU message would keep word order translatable.
- Phone and email inputs (`dir="ltr"`) align to the left in Arabic forms; decide whether they should sit at the inline start.
- The Arabic term for "Business Display" and the default copy should get a native-speaker review before templates ship.

## Unverified

- WhatsApp's `wa.me` format and UAE number prefixes follow common documentation, not an official WhatsApp or TDRA source fetched this session.
- The arrow-key convention in RTL lightboxes (← = next) is a convention, not a standard.
