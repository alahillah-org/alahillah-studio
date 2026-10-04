# P1-02 · Engine: design files, loader, module registry

| Field           | Value                                  |
| --------------- | -------------------------------------- |
| Phase           | 1                                      |
| Depends on      | P0-06                                  |
| Suggested model | Opus                                   |
| Size            | L                                      |
| Plan references | §4, §11, §13, §14, §17, §18.2          |
| ADRs            | ADR-0001, ADR-0007, ADR-0009, ADR-0010 |
| Reviewers       | code-reviewer                          |

## Goal

One well-tested library (`@alahillah/engine` + `@alahillah/modules`) that every app uses to:

- read, validate, upgrade and write site and template design files;
- resolve a site into a frozen snapshot;
- define modules and website types.

## Context

Design files live in `sites/<slug>/` and `templates/<name>/` (plan §11, §13.1). Every app depends on this package, so its correctness and determinism matter more than anything else in Phase 1.

## Inherited from Phase 0 (P0-06, 2026-10-04)

From the [Phase 0 findings](../../research/2026-10-04-P0-06-phase-0-findings.md) (section 5) and the spike notes it cites:

- Don't bake the spike's ASCII-only page slugs into the schemas (P0-03).
- Bilingual text is `{ en, ar }` everywhere (ADR-0007); the editor projects and merges it (ADR-0010, `apps/studio/lib/bilingual`).

## Research first

- [ ] Zod 4 (add it to the catalog): schema composition, discriminated unions, `z.infer`, error formatting, JSON Schema export (useful for editor tooling), performance.
- [ ] Puck data format of the installed version: `root`, `content`, `zones`/slots, the `migrate()` signature and `transformProps()`. Use this to design section upgrade hooks.
- [ ] Deterministic JSON serialization (stable key order) and how it interacts with Prettier formatting of `sites/**`.
- [ ] Reading the git commit SHA for the `engineVersion` in CI and locally.

## Requirements

### Must

- **Schemas** (Zod) matching plan §13.1:
  - `SiteFile`: schemaVersion, slug, companyId, status, provenance, profile (Localized), theme (tokenSchemaVersion, preset, values), modules, locales (per-locale status/reviewed), domains;
  - `PageFile`: id, slug{en,ar}, seo{en,ar}, puck data;
  - `TemplateFile` + `CatalogSeed`.
    All text uses `Localized` from `@alahillah/i18n`.
- **Loader:** `loadSite(dir)` / `loadTemplate(dir)`. Pipeline order:
  1. Puck `migrate()`;
  2. file-format upgrades (registered by `schemaVersion`);
  3. section upgrades via a `SectionRegistry` interface (implemented by `@alahillah/sections` later);
  4. validation.
     Returns typed documents plus a list of upgrades applied. It **never writes**.
- **Writer:** `writeSite(dir, doc)`. Validates first. Stable key order, one file per page, atomic write (temp file + rename). Used by the studio only.
- **Snapshot builder:** `buildSnapshot({ site, pages, catalog, engineVersion, sectionRegistry })`:
  - resolves everything into one JSON (both locales, published locales only, catalog selections resolved, theme values, `section@_v` manifest);
  - the same inputs always produce identical bytes.
- **Theme tokens:** token schema, 3 starter presets, and `themeToCssVariables(values)` producing CSS custom properties (colors, radius, font pair names).
- **Module registry** (`@alahillah/modules`):
  - `defineModule()` types per plan §17;
  - the registry;
  - website type presets from §4;
  - `validateModules(enabled)`: dependencies (booking requires services), unknown modules.
- **CLI:** `pnpm designs:validate` validates all `sites/**` and `templates/**` (it's fine if there are none yet). Add it to `pnpm verify` and to the PostToolUse hook (the hook already runs JSON parsing; extend it to call the validator when it exists, with a human approving the hook edit).

### Must not

- No I/O in the pure functions except the loader and writer. No network calls.
- No Puck imports outside the adapter layer (keep `migrate`/`transformProps` usage isolated in one file).

## Deliverables

- `packages/engine/src/**`, `packages/modules/src/**`, tests, `scripts/validate-designs.mjs` (or an engine bin), `package.json` scripts.

## Acceptance criteria

1. Schemas reject invalid files with readable error paths. Valid fixtures pass.
2. Upgrade pipeline order is proven by tests. A v1 fixture is upgraded in memory, and the file on disk is unchanged.
3. `buildSnapshot` is deterministic: the same inputs give byte-identical output (test with shuffled input key order).
4. Unpublished or incomplete locales are excluded from snapshots. Items with missing Arabic are omitted from Arabic output.
5. `validateModules` enforces dependencies, and the website type presets validate.
6. `pnpm designs:validate` is part of `pnpm verify`. `pnpm verify` passes.

## Tests to write

- Unit tests for every function above, with fixtures in `packages/engine/fixtures/`.

## Out of scope

- Section components (P1-06), studio UI (P1-07), reading from Supabase (the snapshot builder receives catalog data as input).

## Stop and ask if

- The Puck data format or migration API differs from the P0-01 findings.
