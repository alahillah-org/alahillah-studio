# @alahillah/engine

Design file formats, the load/upgrade pipeline, the writer, the snapshot builder and theme tokens (plan §13, P1-02). Every app that reads or writes `sites/` and `templates/` goes through this package.

Two entry points:

- `@alahillah/engine`: pure (schemas, snapshot builder, theme, registry types). Safe in the browser, the portal and Workers.
- `@alahillah/engine/node`: everything above plus the loader and writer, which use the file system (studio, CLI, build scripts).

| Export                                                                    | What it does                                                                                                                                                                                                    |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `siteFile`, `pageFile`, `templateFile`, `catalogSeed`                     | Zod schemas for plan §13.1. Section props are checked by the `SectionRegistry` (P1-06), not here.                                                                                                               |
| `loadSite(dir, { sectionRegistry })`, `loadTemplate`                      | Puck `migrate()` → file-format upgrades → section upgrades (slots too) → validation. In memory only; never writes. Throws `DesignError` with one readable line per problem.                                     |
| `writeSite(dir, { site, pages }, { sectionRegistry })`                    | Studio only. Runs the loader's own validation, writes canonical key order formatted by Prettier, one file per page and `site.json` last, each file atomic. Reports orphan page files, never deletes them.       |
| `buildSnapshot({ site, pages, catalog, engineVersion, sectionRegistry })` | Pure. Resolves published locales, catalog selections, theme CSS variables and the `section@_v` manifest. `serializeSnapshot` gives the bytes.                                                                   |
| `parseSnapshot(json)`, `snapshotSchema`                                   | Snapshot format 3 (P1-10): validates a snapshot read from a file (the site renderer does before building). Theme variables must equal what the theme values give. Throws `SnapshotError` listing every problem. |
| `THEME_PRESETS`, `themeToCssVariables`, `FONT_PAIRS`                      | Approved colours, font pairs and radii; no free CSS. `FONT_PAIRS` is the font registry (P1-03); `@alahillah/ui/fonts/<id>.css` self-hosts each pair.                                                            |
| `createSectionRegistry`                                                   | The interface `@alahillah/sections` implements (current version, upgrades, props schema, slots).                                                                                                                |

Snapshot format 3 (P1-10): services carry `slug` (the service id until services get slugs), `description`, `priceLabel` and `photo`, each resolved per locale like any optional element; the catalog input takes them as optional fields, so the P0-05 catalog shape (id, name, sort) still works. `profile.businessType` is an optional schema.org `LocalBusiness` subtype (`BUSINESS_TYPES`, append-only).

Locales in a snapshot: English when `ready`; Arabic when `ready` and `reviewed`. A published locale must have the site name and a home page, or `buildSnapshot` throws. Text never falls back to the other language: an item, section or page missing in a locale is left out of that locale. Any object with an `en` or `ar` key is treated as text (fail closed): non-string values count as missing and extra keys are an error.

Puck is imported only in `src/puck-adapter.ts`. Everything except the loader, writer and CLI is free of I/O.

## CLI

```bash
pnpm designs:validate
```

Loads every `sites/*` and `templates/*` through the pipeline (part of `pnpm verify` and the PostToolUse hook). With paths, it checks only the designs that contain them. Section props are checked for structure only until the CLI uses the sections registry (follow-up from P1-06: the engine cannot import `@alahillah/sections`, so the CLI must move or take the registry as input).

The package runs as TypeScript directly in Node 24 (type stripping), so source files use only erasable syntax (`erasableSyntaxOnly`) and `.ts` import extensions.

## Used by the sections (P1-06)

- `localizeSection` / `localizeSections`: one section's props in one language. Optional props (the registry's `optionalText`) missing in a language hide only that element; required text hides the section. The snapshot builder, the studio gallery and the editor canvas all use it.
- `catalogSource` / `matchesCatalogSource`: the services selection rule (all, featured, a category), shared by the snapshot builder and `ServicesGrid`.
- `contrastRatio` / `onColor`: WCAG contrast. `themeToCssVariables` adds `--color-on-primary` and `--color-on-accent`, and a theme's primary colour must reach 4.5:1 on white.
