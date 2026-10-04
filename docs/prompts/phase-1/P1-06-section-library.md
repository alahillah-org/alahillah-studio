# P1-06 · Section library: Business Display + Services

| Field           | Value                                 |
| --------------- | ------------------------------------- |
| Phase           | 1                                     |
| Depends on      | P1-02, P1-03                          |
| Suggested model | Sonnet (Opus for the registry design) |
| Size            | L                                     |
| Plan references | §13.2, §13.3, §15.3, §22, §24         |
| ADRs            | ADR-0007, ADR-0009, ADR-0010          |
| Reviewers       | rtl-i18n-reviewer, code-reviewer      |

## Goal

A polished, bilingual, accessible library of about 13 website sections (plan §15.3) with variants. They're versioned, validated and visually tested, ready for the editor and the static renderer.

## Context

Sections follow the contract in plan §13.2 and `.claude/rules/sections.md`. Use `/new-section` for each one. Quality here is what customers see, so the design has to be professional and modern, suited to UAE small businesses, mobile-first, and fully correct in Arabic.

## Inherited from Phase 0 (P0-06, 2026-10-04)

From the [Phase 0 findings](../../research/2026-10-04-P0-06-phase-0-findings.md) (section 5) and the spike notes it cites:

- Text props are `ReactNode`: Puck turns inline-editable strings and rich text into elements in the editor (ADR-0010).
- **Requirement:** phone numbers, emails, URLs and `AED` amounts inside Arabic rich text must render left to right: wrap them automatically (`<bdi dir="ltr">` or Unicode isolates) at render time, with a fixture test (ADR-0010; P0-01 found `+971 4 123 4567` reversed).

## Research first

- [ ] Puck component config for the installed version:
  - fields;
  - `defaultProps`;
  - `resolveData` (and whether it's needed);
  - slots for nested layouts;
  - how custom field types map to our `{en, ar}` approach from ADR-0010.
- [ ] Modern, accessible patterns: header with mobile menu (focus trap, `aria-expanded`), accessible accordion for the FAQ, image gallery with a lightbox (keyboard + RTL swipe direction), Embla carousel RTL `direction`, map embed options without API keys (static map image or OpenStreetMap embed) and their privacy implications.
- [ ] `tel:` and WhatsApp `https://wa.me/<number>?text=` link formats. UAE phone number formatting.

## Requirements

### Must

- A section registry in `packages/sections` implementing the engine's `SectionRegistry` interface: type, versions, Puck config, schema, upgrades, `requiresModules`, palette visibility.
- Sections and variants as listed in plan §15.3:
  - Header (3);
  - Hero (3);
  - About (2);
  - ServicesGrid (2; selection rule: featured, a category or all);
  - ServiceDetail (1; page template);
  - Gallery (2);
  - Testimonials (1);
  - FAQ (1);
  - HoursContactMap (2);
  - ContactForm/QuoteForm (1; renders a form shell that posts to the api Worker; the submit logic comes in P1-10);
  - CTABand (2);
  - Footer (2);
  - the site-level floating WhatsApp/call button.
- Theme via CSS variables from `themeToCssVariables`. No hard-coded brand colors.
- Every text prop is `{en, ar}`. Missing Arabic hides the element on Arabic pages via `pickLocalized`.
- Images: photo references (`photoId`, alt `{en, ar}`, focal point) resolved to URLs by the renderer. A placeholder image set for templates.
- Accessibility:
  - semantic landmarks;
  - heading order;
  - AA contrast for all presets;
  - reduced motion respected.
- A gallery route in the studio (`/gallery`) rendering every section × variant × EN/AR with sample data.

### Must not

- Section render code never imports Puck, fetches data or reads env vars.
- No physical direction classes or inline physical styles.

## Deliverables

- `packages/sections/src/<section>/{component.tsx,schema.ts,puck.ts,upgrades.ts,*.test.ts}`, the registry, sample data, placeholder images, studio `/gallery`.

## Acceptance criteria

1. Every section has a schema, defaults, Puck config and version `_v: 1`, and is registered. Schema tests cover valid and invalid props.
2. Playwright screenshots for every section × variant × EN/AR × 360/1280 in the gallery, with no horizontal overflow and correct `dir`.
3. Keyboard navigation works for the header menu, FAQ accordion and gallery lightbox, in both directions. axe checks pass (if adopted in P1-03).
4. Missing Arabic text hides the element on the Arabic page (test).
5. `requiresModules` filters the palette (unit test with the module registry).
6. rtl-i18n-reviewer and code-reviewer: "Ready". `pnpm verify` passes.

## Tests to write

- Unit: schemas, `pickLocalized` usage, registry lookups. E2E: gallery screenshots, keyboard interactions.

## Out of scope

- Booking, product, cart and order sections (Phase 2/3). Form submission logic (P1-10).
