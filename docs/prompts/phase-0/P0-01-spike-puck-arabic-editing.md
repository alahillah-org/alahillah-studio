# P0-01 · Spike: Puck + Arabic editing

| Field           | Value                                       |
| --------------- | ------------------------------------------- |
| Phase           | 0                                           |
| Depends on      | —                                           |
| Suggested model | Opus                                        |
| Size            | M                                           |
| Plan references | §13, §15, §22                               |
| ADRs            | ADR-0004 (Puck), ADR-0007 (bilingual model) |
| Reviewers       | rtl-i18n-reviewer, code-reviewer            |

## Goal

Prove (or disprove) that Puck 0.23 lets our staff edit **bilingual EN/AR sections with right-to-left layout** comfortably, and choose how bilingual text is stored and edited.

## Context

Puck has no content localization and its RTL support is undocumented. Drag-and-drop was reworked in July–August 2026. This is the riskiest unknown in the editor. Work on the branch `spike/p0-01-puck-arabic`. Code may be reused later, but correctness of findings matters more than polish.

## Research first

- [ ] Installed `@puckeditor/core` version and its API. Read the README and `*.d.ts` of the installed package, plus puckeditor.com docs, for:
  - `Config` and component definitions;
  - fields, including custom fields;
  - `slot`;
  - inline editing on the canvas (which prop types support it);
  - the `richtext` field (what editor it uses, and whether it has bidi or direction support);
  - `overrides.iframe` (setting `lang`/`dir` and styles inside the canvas iframe);
  - viewports;
  - `permissions`;
  - the UI dictionary/localization API;
  - `migrate()`, `transformProps()`;
  - `<Render>` in React Server Components.
- [ ] GitHub issues and PRs about RTL, Arabic, `dir`, bidi, drag-and-drop direction (including PR #861), and anything opened since July 2026.
- [ ] Next.js 16.3 App Router + Puck integration (client component boundaries). Read `apps/studio/node_modules/next/dist/docs/` for client/server component rules.
- [ ] Add `@puckeditor/core` to the pnpm catalog (exact version) with license and maintenance notes.

## Requirements

### Must

- A spike page in the studio (`/spikes/puck-rtl`) with 3 sample sections:
  - Hero: title and subtitle, 2 variants;
  - FeatureList: an array of items;
  - FAQ: question and answer rich text.
    All text is `{ en, ar }`.
- A locale switch (EN/AR). The canvas iframe gets the matching `lang` and `dir`, and sections render with logical classes.
- Build and compare **two bilingual editing approaches**:
  - **A. Custom field:** a `{en, ar}` field with two inputs (Arabic input `dir="rtl"`) and an "EN: …" reference line under the Arabic input.
  - **B. Projection:** load the stored document, project it to single-locale props for the active locale, let Puck edit normally (including inline editing), and merge changes back into `{en, ar}` on change. Pure `project()` and `merge()` functions with unit tests.
- Test and record results for each approach:
  - drag-and-drop reorder in RTL;
  - inline editing of Arabic text;
  - rich text with mixed Arabic, English and numbers (phone number, price);
  - undo/redo;
  - switching locale mid-edit without data loss;
  - preview widths 360/768/1280;
  - copy/paste of Arabic text.
- Record what breaks, with exact steps to reproduce.

### Must not

- No persistence to files or a database (in memory plus a JSON preview panel is enough).
- Don't import Puck inside section render code. Sections stay plain React.

## Deliverables

- Spike code on the branch (studio route, sample sections, approach A and B).
- `docs/research/YYYY-MM-DD-P0-01-puck-arabic-editing.md`: findings per test case (✅/⚠️/❌), screenshots, a recommendation.
- `docs/adr/0010-bilingual-editing-in-puck.md`: the chosen approach and its consequences. If Puck fails badly, a proposal to revisit ADR-0004.

## Acceptance criteria

1. Both approaches run in the studio, with a working EN/AR switch and correct `lang`/`dir` in the canvas iframe.
2. The findings table covers every test case listed above for both approaches.
3. `project()` and `merge()` (approach B) have unit tests: round-trip keeps both languages, and editing AR never changes EN.
4. ADR-0010 records the decision, and ADR-0004 stays valid (or a follow-up is raised).
5. `pnpm verify` passes on the spike branch.

## Tests to write

- Unit: projection and merge functions (round trip, missing locale, nested arrays and slots).
- Manual: the test-case table is the main evidence. Add a Playwright smoke test that loads the spike page in EN and AR.

## Out of scope

- Real section library, saving, theme tokens, catalog data.

## Stop and ask if

- Neither approach supports reliable Arabic editing. Present the evidence and the options (patch Puck, or an alternative editor) before any further work.

## Handoff

- Research note + ADR-0010. Update the README status. List reusable code for P1-09.
