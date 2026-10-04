# @alahillah/engine

Design file formats, the load/upgrade pipeline, the writer, the snapshot builder and theme tokens (plan §13, P1-02). Every app that reads or writes `sites/` and `templates/` goes through this package.

Two entry points:

- `@alahillah/engine`: pure (schemas, snapshot builder, theme, registry types). Safe in the browser, the portal and Workers.
- `@alahillah/engine/node`: everything above plus the loader and writer, which use the file system (studio, CLI, build scripts).

| Export                                                                    | What it does                                                                                                                                                                                              |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `siteFile`, `pageFile`, `templateFile`, `catalogSeed`                     | Zod schemas for plan §13.1. Section props are checked by the `SectionRegistry` (P1-06), not here.                                                                                                         |
| `loadSite(dir, { sectionRegistry })`, `loadTemplate`                      | Puck `migrate()` → file-format upgrades → section upgrades (slots too) → validation. In memory only; never writes. Throws `DesignError` with one readable line per problem.                               |
| `writeSite(dir, { site, pages }, { sectionRegistry })`                    | Studio only. Runs the loader's own validation, writes canonical key order formatted by Prettier, one file per page and `site.json` last, each file atomic. Reports orphan page files, never deletes them. |
| `buildSnapshot({ site, pages, catalog, engineVersion, sectionRegistry })` | Pure. Resolves published locales, catalog selections, theme CSS variables and the `section@_v` manifest. `serializeSnapshot` gives the bytes.                                                             |
| `THEME_PRESETS`, `themeToCssVariables`                                    | Approved colours, font pairs and radii; no free CSS.                                                                                                                                                      |
| `createSectionRegistry`                                                   | The interface `@alahillah/sections` implements (current version, upgrades, props schema, slots).                                                                                                          |

Locales in a snapshot: English when `ready`; Arabic when `ready` and `reviewed`. A published locale must have the site name and a home page, or `buildSnapshot` throws. Text never falls back to the other language: an item, section or page missing in a locale is left out of that locale. Any object with an `en` or `ar` key is treated as text (fail closed): non-string values count as missing and extra keys are an error.

Puck is imported only in `src/puck-adapter.ts`. Everything except the loader, writer and CLI is free of I/O.

## CLI

```bash
pnpm designs:validate
```

Loads every `sites/*` and `templates/*` through the pipeline (part of `pnpm verify` and the PostToolUse hook). With paths, it checks only the designs that contain them. Until P1-06, section props are checked for structure only.

The package runs as TypeScript directly in Node 24 (type stripping), so source files use only erasable syntax (`erasableSyntaxOnly`) and `.ts` import extensions.
