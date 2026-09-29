# P1-15 · Templates: Base + 2 industry templates

| Field           | Value                            |
| --------------- | -------------------------------- |
| Phase           | 1                                |
| Depends on      | P1-09                            |
| Suggested model | Sonnet                           |
| Size            | M                                |
| Plan references | §4, §14, §22, §27                |
| ADRs            | ADR-0001, ADR-0007               |
| Reviewers       | rtl-i18n-reviewer, code-reviewer |

## Goal

Three ready-to-sell templates that make a strong first impression in both languages: **Base** (Business Display), **Services** (a general services business) and one industry template (**Cleaning** or **Clinic**, chosen by the team from the first leads). Each can become a customer demo in hours.

## Research first

- [ ] Review 5–10 well-regarded UAE small-business websites in each target industry (English and Arabic) for typical page structure, trust signals (licenses, reviews), calls to action (WhatsApp is dominant) and tone. Summarize patterns, and don't copy content.
- [ ] Arabic copywriting for business sites: Modern Standard Arabic tone, common phrases for services, calls to action and opening hours. DeepL drafts **must be reviewed by a fluent Arabic speaker**, so arrange that review.
- [ ] Image licensing for placeholder photos (license terms and commercial use). Prefer generated or neutral placeholders that customers replace.

## Requirements

### Must

- `templates/base/`, `templates/services/` and `templates/<industry>/`:
  - `site.json` (placeholder profile, theme preset, modules per website type);
  - pages (Home, About, Services / Service detail, Contact at minimum);
  - `catalog-seed.json` (6–10 sample services with categories, `{en, ar}` names, descriptions and price labels, marked as sample data).
- Professional default copy in English and Arabic, reviewed by a fluent Arabic speaker (record who reviewed it and when in the research note).
- Each template uses a different theme preset and font pair to show range.
- All templates pass `pnpm designs:validate` and the editor checks panel (no missing Arabic, SEO fields filled).
- Demo builds of each template are published to the preview domain for sales use.
- A `templates/README.md` catalog: name, website type, preview link, screenshot (EN/AR), best for.

### Must not

- No real customer data. No copyrighted text or images.

## Deliverables

- Template folders, placeholder images (with licensing notes), updated `templates/README.md`, research note.

## Acceptance criteria

1. Each template creates a new site through "Use template" and renders and publishes as a demo without errors.
2. Screenshots EN/AR × 360/1280 of every template page have no overflow. The rtl-i18n-reviewer says "Ready".
3. A fluent reviewer signs off the Arabic copy (documented).
4. Lighthouse mobile ≥ 90 on each template's home page (demo build).

## Tests to write

- A template validation test (engine). E2E: "Use template" for each template in the studio.

## Out of scope

- Booking and catalog templates (P2-08).
