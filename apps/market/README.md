# apps/market: Khidmah customer web app

The marketplace's customer app (ADR-0021; `docs/plan/marketplace-plan.md` §2): `khidmah.sa` (placeholder brand). M1-01 ships a bilingual placeholder only. Arabic (RTL) is the default at `/`, English (LTR) is at `/en/`.

Stack (docs/research/2026-10-31-M1-01-foundation.md §1): Vite + React, `use-intl` messages from `@alahillah/i18n` (`market` namespace), Tailwind with the `@alahillah/ui` theme. SEO pages will be pre-rendered at build time (M1-07). Hosting will be an assets-only Cloudflare Worker, like the portal.

## Commands

| Command                                   | What it does                                                       |
| ----------------------------------------- | ------------------------------------------------------------------ |
| `pnpm market:dev` (root)                  | Both marketplace apps: market on 3400, partners on 3500            |
| `pnpm --filter @alahillah/market dev`     | This app only, on http://127.0.0.1:3400                            |
| `pnpm --filter @alahillah/market test`    | Unit tests (Vitest)                                                |
| `pnpm --filter @alahillah/market e2e`     | Browser tests, EN/AR × 360/1280 px (`pnpm e2e` uses Docker)        |
| `pnpm --filter @alahillah/market latency` | The latency spike page, see [latency/README.md](latency/README.md) |

## Environment variables

Public build-time values only. Every `VITE_*` value is compiled into public JavaScript, and `vite.config.ts` refuses any other `VITE_*` name, a secret-looking value, and a key that is not a publishable key. The M1-01 placeholder uses neither value; the first screens that read data (M1-03 onwards) need both.

| Variable                        | Value                                                                                                                          |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `VITE_SUPABASE_URL`             | The **marketplace** Supabase project's URL (`market-dev`, never the studio's; ADR-0022). Local stack: `http://127.0.0.1:55321` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | That project's publishable key (`sb_publishable_…`). Local stack: `pnpm market:db:status`                                      |

Never put a secret key (`sb_secret_…`, a `service_role` JWT) in this app: the secret key lives only in the `api` Worker and CI (CLAUDE.md rule 5). For local work put the two values in a local env file next to `vite.config.ts` that git ignores (Vite's `.local` variant).
