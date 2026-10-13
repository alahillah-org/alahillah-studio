# P1-19 · Visual quality pass: sections, theme tokens and demo sites

| Field           | Value                                               |
| --------------- | --------------------------------------------------- |
| Phase           | 1                                                   |
| Depends on      | P1-15, P1-17, P1-18                                 |
| Suggested model | Opus                                                |
| Size            | L                                                   |
| Plan references | §13.2, §13.3, §15.2, §15.3, §22, §27                |
| ADRs            | ADR-0007, ADR-0009, ADR-0010, ADR-0018              |
| Reviewers       | code-reviewer, rtl-i18n-reviewer, security-reviewer |

## Goal

Our sample sites and every site made from a template look **finished and trustworthy**, not like wireframes. Templates differ from each other in more than colour. This happens **before the first customer goes live**: after that, sections are frozen (CLAUDE.md rule 2) and the P1-16 screenshot gate makes every visual change expensive.

## Context

**Why now (decided 2026-10-13, after a review of the live demos):** Phase 1 ends with paying customers, and the plan says "sell first" (§27). The demo sites are the sales tool. Today only the test site is live, so sections can still change freely. P1-16 should start its regression baselines from the improved look.

**Review findings (2026-10-13, `alahillah.a-hillah.com`, `demo-cleaning`, `demo-services`; EN/AR at 1280 and 390 px). Re-check each one before planning:**

- **Placeholder photos everywhere.**
  - Every image on the sample sites is an abstract placeholder ("Sample photo, to be replaced").
  - The repair site's hero is a dark grey shape.
- **"Your business" in page titles: a bug.**
  - Browser tabs and search results show "Home and office cleaning · Your business" / "· نشاطك التجاري".
  - The template SEO titles contain the placeholder business name as literal text (`sites/demo-*/pages/*.json`, `templates/*/pages/*.json`).
  - "Use template" replaces the profile, but not the SEO text.
- **One look for every template.** All three templates use the same sequence of sections:
  1. hero;
  2. bordered service cards;
  3. four cards with a small accent bar;
  4. FAQ;
  5. call-to-action band;
  6. dark footer.

  Only the colour and font pair change.

- **Flat hierarchy.**
  - Thin-bordered white cards with 14 px text.
  - No icons, no photos in service cards, no elevation.
  - Sections are separated only by grey or white backgrounds.
- **Grid gaps.**
  - Card grids use a fixed number of columns. In `services-grid`, `about` and `testimonials` this is a `lg:grid-cols-3` or `lg:grid-cols-4` class whatever the number of items.
  - 4 items in 3 columns leave a lone card. 3 items in 4 columns leave an empty slot.
- **No trust signals on home pages.**
  - `Testimonials` exists in the library, but only `demo-base` uses it.
  - There is no numbers or ratings strip.
- **The floating WhatsApp/call button never reaches a site.**
  - `packages/sections/src/floating-contact/` exists (plan §15.3: "a site-level setting").
  - `site.json` has no setting for it, and `apps/site-renderer` doesn't render it.
- **Theme tokens fall short of the plan.** §15.2 promises presets for "colors, font pair, button style and spacing density". `themeValues` (`packages/engine/src/theme.ts`) has `primary`, `accent`, `fontPair` and `radius` only.

**What's good and must stay:**

- the bilingual and RTL quality;
- clear, honest copy;
- contrast;
- static and fast pages (the Lighthouse budget from P1-10);
- the "no free CSS" rule.

## Research first (before any code)

Write the findings to `docs/research/YYYY-MM-DD-P1-19-visual-quality.md`.

- [ ] **Re-run the review.** Screenshot every page of the three demo sites and the base template, EN/AR, 390 and 1280 px. Confirm or correct each finding above, and add any new ones.
- [ ] **Versioning for each change** (plan §13.3, `.claude/rules/sections.md`).
  - Name each change patch, minor or major.
  - Today no customer site is live, but `sites/alahillah` (P1-18) and the test site are. Check what they use.
  - Prefer optional props and tokens whose default reproduces today's look (minor). List any change that would alter a live site.
- [ ] **Theme tokens.**
  - Design `buttonStyle`, `density` and `shadow` (and any other token you propose) as closed enums in `themeValues`, with CSS variables from `themeToCssVariables`.
  - Defaults reproduce today's look.
  - Is this a `tokenSchemaVersion` change, or optional fields with defaults? Follow the file-format upgrade rules (ADR-0009).
  - Contrast checks still pass for every preset.
- [ ] **Icons for cards.**
  - Use a fixed, curated set from the already installed `lucide-react`, stored by name and not as SVG text.
  - Directional icons flip in RTL.
  - Check the bundle size per page against the P1-10 budget.
- [ ] **Photos for the demo sites.**
  - Find licensed stock photos that are free for commercial use (for example Unsplash or Pexels; check each licence).
  - They must show the kind of work, not identifiable customers.
  - Photos go into the demo company's photo folder through the studio photo picker (P1-17), never into templates. Templates keep placeholders (`clone.ts`).
  - Record each photo's source and licence in the research note.
- [ ] **Floating contact button.** How a site-level setting reaches the renderer, from `site.json` through the snapshot to the layout. Where it sits in RTL. It must not cover content or the cookie and consent UI.
- [ ] **Page titles.** How the renderer should build `<title>`: the page title plus the business name from the profile, appended once. Then the SEO title stops containing the name. How should existing files be handled? Never rewrite stored files automatically (rule 2).

## Requirements

### Must

- **Fix the title bug.**
  - The renderer adds the business name to page titles, and SEO titles no longer contain it.
  - Update the three templates and the demo sites. This is a deliberate, reviewed edit of those files, not an automatic rewrite.
  - Add a blocking check in `checkDesign` for leftover template placeholder text in a site: "Your business", "نشاطك التجاري", "Sample photo", `placeholder:` photos in a non-draft site.
- **Theme tokens owed by §15.2:**
  - button style (for example solid rounded, pill, square, with an outline variant for secondary buttons);
  - spacing density (compact, comfortable, airy);
  - shadow level (none, soft, raised).

  Each is a closed enum with today's look as the default, editable in studio site settings, and it reaches the canvas and the renderer.

- **Section upgrades.** Every one is an optional prop or variant whose default reproduces today's look:
  - **Grids:** card grids pick their column count from the number of items (1–4: one row; 5–6: 3 columns; and so on), so no lone or empty cards.
  - **Service cards:** a variant with the service photo from the catalog.
  - **Feature and step cards:** an optional icon from the curated set, and numbered steps.
  - **Hero:** a full-bleed photo variant with a readable overlay (contrast checked), and a split variant with a product or app image.
  - **Card style:** outlined or elevated (uses the shadow token).
  - **Section background:** plain, tint or soft gradient from theme colours only. No free colours.
  - **New section `TrustStrip`:** 2–4 numbers or ratings with short labels, `{en, ar}`, numbers formatted with `@alahillah/i18n`.
- **Floating WhatsApp/call button** as a site setting (on or off, which contact), rendered on every page, mirrored in RTL, hidden under reduced-motion only for its animation (if any).
- **Templates that differ.** Base, Services and Cleaning each get their own preset, button style, density, hero type, card style and section order. They must not look like recolours of one site.
- **Demo sites.** `demo-cleaning` and `demo-services` get:
  - licensed photos in hero, services and gallery;
  - testimonials;
  - a trust strip;
  - the floating button.
- **Company site (`sites/alahillah`, P1-18).**
  - A larger, clearer My Business image.
  - Preview cards with screenshots for the sample sites, instead of two buttons.
  - The grid fix.
- **Bilingual and RTL:**
  - all new text in EN and AR;
  - logical classes only;
  - icons that flip where directional;
  - Arabic typography rules (§22).
- **Accessibility:**
  - AA contrast on every preset × background × card style;
  - visible focus;
  - icons are decorative (`aria-hidden`) unless they carry meaning.

### Must not

- No free CSS, no custom colours outside theme tokens, no per-customer code (rule 1).
- No automatic rewrite of stored design files. Changes to templates and demo sites are explicit edits in this PR.
- No change to how an existing section renders unless its new prop or token is set. `sites/alahillah` and the test site must render byte-identically before their files are deliberately edited.
- No new dependency without approval (icons come from the installed `lucide-react`). No animation work: that is Phase 2.

## Deliverables

- Theme tokens and their studio settings.
- Section props and variants, and the `TrustStrip` section.
- Floating contact wiring from site setting to snapshot to renderer.
- The title fix and the placeholder check.
- Updated templates, demo sites and company site.
- Research note with photo sources and licences.
- Gallery entries for every new variant.

## Acceptance criteria

1. **No visual change by default.** With no new tokens or props set, every existing site and template snapshot is byte-identical and the section gallery screenshots are unchanged, except the gallery entries added for new variants.
2. **Titles.** No page of any template or demo site has "Your business" or "نشاطك التجاري" in its `<title>`. The new check blocks a site that still contains template placeholder text (unit tests).
3. **Grids.** With 1, 2, 3, 4, 5 and 6 items, card grids leave no lone or empty card at 1280 px (unit or gallery screenshots).
4. **Templates differ.** Side-by-side screenshots of the three templates' home pages at 1280 px differ in hero type, buttons, density and card style, not only colour (gallery evidence in the research note).
5. **Demo sites.** Both demos show real photos, testimonials, a trust strip and the floating button, in EN and AR at 360 and 1280 px (Playwright, no overflow, correct RTL). Lighthouse performance stays within the P1-10 budget.
6. **Reviews and checks.** rtl-i18n-reviewer: "Ready". security-reviewer: no High findings (photo licences, no customer data in templates). `pnpm verify` passes.

## Tests to write

- **Unit:**
  - token schemas and CSS variables;
  - the grid column rule;
  - the title builder;
  - the placeholder check;
  - snapshot stability for existing designs.
- **Gallery:** every new variant, token and section in EN/AR. Baselines come from CI.
- **Renderer E2E:** demo pages EN/AR × 360/1280, floating button present and not covering content, titles.

## Out of scope

- Motion and animation presets (Phase 2).
- Before/after gallery and other new industry sections (Phase 2, with P2-08).
- Studio and portal UI polish (separate review).
- Custom fonts beyond the approved pairs.

## Stop and ask if

- A change would alter how a live site renders without its files being edited.
- A token needs a `tokenSchemaVersion` bump or a file-format upgrade.
- A photo's licence is unclear, or a needed icon isn't in `lucide-react`.
- The Lighthouse budget can't be met with the photo variants.

## Handoff

- Update `docs/prompts/README.md`: status ✅, research note, follow-ups.
- Tell P1-16: regression baselines can now be taken from the improved look.
- List Phase 2 follow-ups:
  - motion preset;
  - before/after section;
  - more distinctive industry templates (P2-08).
