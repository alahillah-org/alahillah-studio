# ADR-0008: Toolchain and dependency policy

- **Status:** Accepted
- **Date:** 2026-09-29
- **Evidence:** `docs/research/2026-09-29-toolchain-versions.md`

## Decision

- Node 24.21.0 LTS (`.nvmrc`), pnpm 12.6.0 (corepack), Turborepo, TypeScript **6.0.3** (typescript-eslint 8.71 doesn't support TypeScript 7 yet), ESLint 10 flat config, Prettier, Vitest 5, Playwright.
- All dependency versions are pinned exactly in the **pnpm catalog** (`pnpm-workspace.yaml`) and referenced as `catalog:`.
- Keep pnpm's supply-chain defaults: `minimumReleaseAge` of 1 day, and install scripts only via `allowBuilds`.
- A new dependency needs a research note (version, license, maintenance) and approval. MIT, Apache or BSD licenses are preferred.
- Internal packages are consumed as TypeScript source (`exports: ./src/index.ts`) and transpiled by the consuming app.

## Consequences

- Upgrades are deliberate: bump the catalog, run `pnpm verify`, and run the visual regression when rendering is affected.
