# P1-09 · Studio visual editor (Puck)

| Field           | Value                                  |
| --------------- | -------------------------------------- |
| Phase           | 1                                      |
| Depends on      | P1-06, P1-07, P1-08                    |
| Suggested model | Opus                                   |
| Size            | L                                      |
| Plan references | §13, §15.2, §15.4, §22                 |
| ADRs            | ADR-0004, ADR-0007, ADR-0009, ADR-0010 |
| Reviewers       | rtl-i18n-reviewer, code-reviewer       |

## Goal

Developers design each page visually: add, reorder and configure sections, edit text inline in English and Arabic, preview at phone, tablet and desktop widths, and save valid design files. Problems (missing Arabic, SEO gaps) are clearly flagged.

## Context

This combines the P0-01 findings (ADR-0010 bilingual approach), the section registry (P1-06), the engine (P1-02) and the studio shell (P1-07).

## Inherited from Phase 0 (P0-06, 2026-10-04)

From the [Phase 0 findings](../../research/2026-10-04-P0-06-phase-0-findings.md) (section 5) and the spike notes it cites:

- **Reuse** `apps/studio/lib/bilingual` (project/merge and tests), `CanvasDocument` (canvas `lang`/`dir`, including the fix for Puck copying the host `<html>` attributes), the locale switch in `headerActions` and the viewports (P0-01).
- ADR-0010's conditions: derive the bilingual schema from the Puck config, `dir` on sidebar fields, the other language as a read-only reference, flush pending edits before remounting, a schema/config drift test, the pre-publish list of empty Arabic items.
- Remove the spike page `apps/studio/app/spikes/puck-rtl` once this lands (P0-06 section 4). Report the Puck bug (inline rich text nested in an object loses edits) upstream.

## Research first

- [ ] Re-read ADR-0010 and the P0-01 research note. Check for Puck releases since then and read the changelog before upgrading. The pinned version stays unless an upgrade is justified.
- [ ] Puck:
  - `overrides` (header actions, iframe, field types);
  - `permissions`;
  - `onChange`/`onPublish` handling;
  - `ui` state (viewports);
  - `resolveData` for catalog-backed sections;
  - performance with 15+ sections.
- [ ] Loading theme CSS variables and fonts into the canvas iframe.

## Requirements

### Must

- Route `/sites/[slug]/pages/[pageId]/edit`:
  - Puck configured from the section registry (palette filtered by enabled modules; deprecated section versions hidden);
  - page loaded via the engine with upgrades in memory; saved via the engine writer.
- **Bilingual editing** per ADR-0010:
  - locale switch in the header;
  - canvas iframe with `lang`/`dir`, theme variables and the font pair;
  - Arabic inputs with "EN: …" reference lines (no Translate buttons in Phase 1, ADR-0015).
- Viewports 360 / 768 / 1280.
- Header and footer locked (Puck permissions) except their settings.
- **Pages panel:** add, rename, reorder, delete pages; slugs per locale (validated, unique); SEO title and description per locale with length hints.
- **Checks panel:** missing Arabic per section, SEO gaps, module requirements unmet, broken internal links, images without alt text. Blocking vs warning levels.
- **Save:**
  - explicit Save with a dirty indicator and a guard against leaving with unsaved changes;
  - saving writes files atomically;
  - optional autosave to a local draft (`localStorage`) for crash recovery.
- **Upgrade section:** for sections using an older major visual version, an explicit action swaps in the new version for that site's draft only, after a preview.
- Catalog-backed sections preview real catalog data from Supabase (staff session).

### Must not

- No free CSS or HTML editing. No Puck imports in `packages/sections` render code.
- Never write design files except on Save.

## Deliverables

- Studio editor route and components, Puck adapter (ADR-0010 functions), checks engine (pure functions in `packages/engine`), tests.

## Acceptance criteria

1. E2E: add a section, reorder, change variant, edit EN and AR text inline, save. The files are valid, formatted and contain both languages. Reload shows the same state.
2. Switching locale never loses edits (test with rapid switches).
3. The checks panel flags missing Arabic, a duplicate slug and a missing SEO description (unit tests on the checks engine, plus E2E).
4. The canvas renders the Arabic view with `dir="rtl"` and the Arabic font. Screenshots at 360/1280.
5. "Upgrade section" changes only the targeted instance, only after confirmation (test).
6. rtl-i18n-reviewer and code-reviewer: "Ready". `pnpm verify` passes.

## Tests to write

- Unit: adapter projection and merge (from P0-01, hardened), checks engine, page management rules. E2E: the full editing flows in both locales.

## Out of scope

- Publishing (P1-11), template content (P1-15).
