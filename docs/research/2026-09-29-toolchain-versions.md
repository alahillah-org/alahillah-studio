# Toolchain versions (setup)

Date: 2026-09-29 · Verified against the npm registry (`registry.npmjs.org/<pkg>/latest`) and nodejs.org/dist/index.json

## Summary

- **Node 24.21.0 LTS ("Krypton")**, pinned in `.nvmrc` and `engines`. Node 26 is "Current" (26.10.0) and becomes LTS in October 2026. Re-evaluate in 2027.
- **pnpm 12.6.0** through corepack (`packageManager`). pnpm 12 defaults to `minimumReleaseAge: 1440` (refuses versions less than a day old) and replaces `onlyBuiltDependencies` with the `allowBuilds` map.
- **TypeScript is pinned to 6.0.3, not 7.0.2.** `typescript-eslint@8.71.0` declares peer `typescript >=4.8.4 <6.1.0`. Move to TypeScript 7 only when typescript-eslint supports it.
- All versions live in the pnpm **catalog** (`pnpm-workspace.yaml`). Packages reference them as `"catalog:"`.
- Next.js 16.3.7 and Turborepo 2.11.5 ship **version-matched docs for AI agents**, in `node_modules/next/dist/docs/` and `node_modules/turbo/docs/`. Turborepo writes a managed block into root `AGENTS.md`.

## Verified versions (latest on 2026-09-29)

| Package                                                | Version                               | Notes                                                                              |
| ------------------------------------------------------ | ------------------------------------- | ---------------------------------------------------------------------------------- |
| next / @next/eslint-plugin-next                        | 16.3.7                                | peers react ^18.2 or ^19; engines node >=20.9                                      |
| react / react-dom / @types/react                       | 19.3.0                                |                                                                                    |
| @puckeditor/core                                       | 0.23.0                                | peer react ^18 or ^19; not installed yet (P0-01)                                   |
| tailwindcss / @tailwindcss/postcss / @tailwindcss/vite | 4.3.3                                 |                                                                                    |
| vite                                                   | 8.3.1                                 | engines ^20.19 or >=22.12                                                          |
| @vitejs/plugin-react                                   | 6.1.1                                 | peer vite ^8                                                                       |
| vitest                                                 | 5.0.2                                 | peer vite ^6.4/^7/^8; engines ^22.12, ^24 or >=26                                  |
| @playwright/test                                       | 1.63.0                                |                                                                                    |
| eslint / @eslint/js                                    | 10.11.0 / 10.0.1                      | flat config with `defineConfig`                                                    |
| typescript-eslint                                      | 8.71.0                                | TypeScript <6.1 only                                                               |
| eslint-plugin-react-hooks                              | 7.1.1                                 | supports ESLint 10                                                                 |
| prettier / prettier-plugin-tailwindcss                 | 3.9.9 / 0.8.1                         |                                                                                    |
| typescript                                             | 7.0.2 latest; **6.0.3 used**          | see above                                                                          |
| turbo                                                  | 2.11.5                                |                                                                                    |
| zod                                                    | 4.6.5                                 |                                                                                    |
| hono                                                   | 4.13.11                               |                                                                                    |
| wrangler                                               | 4.143.0                               | `wrangler types` generates runtime and binding types (`worker-configuration.d.ts`) |
| @cloudflare/vite-plugin                                | 1.62.0                                | not used yet                                                                       |
| @supabase/supabase-js / supabase (CLI)                 | 2.117.2 / 2.118.0                     | added in P0-02                                                                     |
| next-intl / use-intl                                   | 4.14.8                                | added in P1-03                                                                     |
| resend / @react-email/components                       | 6.30.0 / 1.0.12                       | added in P1-13                                                                     |
| lefthook                                               | 2.1.14                                |                                                                                    |
| @types/node                                            | 24.19.0 (latest 24.x; 26.6.3 overall) | matches Node 24                                                                    |
| globals                                                | 17.12.0                               |                                                                                    |

GitHub Actions (latest majors): `actions/checkout@v7`, `actions/setup-node@v7`, `pnpm/action-setup@v6`, `actions/cache@v6`.

## Checked during setup

`pnpm install`, `pnpm lint`, `pnpm typecheck` (12 tasks, including `wrangler types` and `next typegen`), `pnpm test` (43 tests) and `pnpm build` (studio, static-export renderer, portal) all passed on Node 24.21.0 / pnpm 12.6.0 (macOS, darwin-x64).

## Sources

- https://nodejs.org/dist/index.json
- https://registry.npmjs.org/ (per package `latest`, peerDependencies, engines)
- https://pnpm.io/settings/dependency-resolution (minimumReleaseAge), https://pnpm.io/settings/build (allowBuilds)
- https://api.github.com/repos/{actions/checkout,actions/setup-node,pnpm/action-setup}/releases/latest
- `node_modules/next/AGENTS.md`, `AGENTS.md` (Turborepo agent guidance)
