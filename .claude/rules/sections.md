---
paths:
  - "packages/sections/**"
  - "packages/engine/**"
  - "templates/**"
  - "sites/**"
---

# Sections, design files and frozen sites

- A section is `type` + `_v`. Its props contract is its Zod schema. Changing a prop's name, shape or meaning is a **major** change.
- Versioning policy (plan §13.3):
  - **patch:** fix render code with zero visual diff;
  - **minor:** add an optional prop whose default reproduces the old look;
  - **major structural:** bump `_v` and add a pure upgrade function N→N+1 with tests;
  - **major visual:** register `NameV2` beside `Name`, keep v1 rendering, hide it from the palette, and move sites only with an explicit per-site "Upgrade section".
- Load pipeline, always in this order: Puck `migrate()` → file-format upgrades → per-section upgrades (including slots) → Zod validation → render. Upgrades run **in memory** for published snapshots and never rewrite stored files automatically.
- Section render code is plain React + Tailwind. It never imports Puck, fetches data or reads env vars. Data arrives through props or snapshot data.
- Every text prop is `{ en, ar }`. Every section must render correctly with `dir="rtl"`.
- Catalog sections (services, products) store **selection rules** (featured, category, all), never copies of catalog rows.
- `sites/` and `templates/` JSON:
  - one file per page;
  - stable key order (Prettier formats it);
  - never contains secrets, personal data or Supabase keys;
  - never edit a customer site's files unless the task names that site.
- "Use template" copies; nothing links a site to its template after creation.
