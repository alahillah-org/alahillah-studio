# @alahillah/sections

Versioned website sections for Business Display + Services sites (plan §13.2, §15.3; P1-06).

## The section contract

Each section lives in `src/<name>/`:

| File            | What it holds                                                                                                                           |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `schema.ts`     | Zod schema of the **stored** props: `id`, `_v: 1`, `variant`, text as `{ en, ar }`, photos as references (`photoId`, alt, focal point). |
| `puck.ts`       | Puck fields (type-only Puck import). Variants are `select` fields; untranslated text sets `metadata: { localized: false }`.             |
| `component.tsx` | Plain React + Tailwind. Receives props already in the page's language plus a `SectionContext`; never imports Puck or fetches data.      |
| `upgrades.ts`   | `upgrades[N]` turns `_v` N into N+1 (empty: everything is at version 1).                                                                |
| `index.ts`      | `defineSection({...})` with defaults that render a complete section in both languages, `requiresModules` and palette data.              |

`src/registry.ts` lists every section and builds:

- `sectionRegistry`: the engine's `SectionRegistry` (versions, upgrades, props validation, slots and optional props);
- `paletteFor(modules)`: sections a site can add, filtered by its modules (hidden sections stay registered);
- `localize(section, locale)` and `renderSection(section, ctx)`;
- `bilingualSpec(fields)`: which props are translated, derived from the Puck fields (ADR-0010 condition 2; condition 8 is tested).

`src/definitions.ts` (`@alahillah/sections/definitions`) is the same registry without React (type, version, schema, upgrades), for plain Node scripts such as the site renderer's snapshot CLI. A test keeps it in step with `SECTIONS` and loads it in plain Node.

## Rules

- **Missing text in a language:** an optional prop (subtitle, image, button) hides only that element; required text hides the section; a list item (FAQ question, photo) hides only that item. The engine's `localizeSection` applies this everywhere (gallery, canvas, snapshot).
- **Colours** come only from the theme's CSS variables (`--color-primary`, `--color-accent`, `--color-on-primary`, `--color-on-accent`, `--radius`). The theme guarantees AA: text colours on fills are chosen by contrast, and the primary colour must reach 4.5:1 on white.
- **Bidi:** plain text goes through `<Text>`, which wraps phone numbers, emails, URLs and AED amounts in `<bdi dir="ltr">` (ADR-0010).
- **Forms** (P1-10): `ContactForm` posts an enquiry and `QuoteForm` a quote (with an optional service) to the api Worker, as `docs/runbooks/workers.md` section 7 describes, when the host passes `ctx.forms` (the api origin and the Turnstile site key); without it, as in the studio, the form renders disabled. `contact-form/request.ts` holds the rules (clean-up, validation, the body, reading answers), tested against `@alahillah/data`'s server schema. The privacy notice is versioned (`CONSENT_TEXT_VERSION`); `consent.test.ts` pins its English and Arabic text, so changing the text means a new version.
- **Language switch:** the Header links to the same page in the site's other languages when the host passes `ctx.site.languages`.
- **Images:** a resolved image may list better formats (`sources`, AVIF first); `Photo` and the gallery then render `<picture>`, else the bare `<img>` as before.
- **JavaScript** only where needed: the header's small-screen menu, the gallery lightbox and carousel buttons, the click-to-load map and the request forms. FAQ uses native `<details>`. Without JavaScript, menu links show and thumbnails link to the photo.
- **Map:** nothing loads from OpenStreetMap until the visitor clicks "Show map" (privacy, UAE PDPL); "Open in Google Maps / OpenStreetMap" links are always there.

## Sections

Header (inline, centered, contact-bar) · Hero (split, background, centered) · About (text-image, highlights) · ServicesGrid (cards, list; `services`) · ServiceDetail (standard; `services`) · Gallery (grid, carousel) · Testimonials (cards) · FAQ (accordion) · HoursContactMap (split, stacked) · ContactForm (standard) · QuoteForm (standard; `quotes`) · CTABand (primary, tint) · Footer (simple, columns). The floating WhatsApp/call button (`FloatingContact`) is a site setting, not a section.

Template placeholder photos are in `placeholders/` (wordless SVGs, `placeholder:<name>`). The studio gallery is at `/gallery` (`/gallery/en`, `/gallery/ar`).
