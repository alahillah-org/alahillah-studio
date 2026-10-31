# apps/partners: Khidmah partner app

The marketplace's app for laundry owners, managers, staff and drivers, plus the admin area (ADR-0021, ADR-0027; `docs/plan/marketplace-plan.md` §2): `partners.khidmah.sa` (placeholder brand). M1-01 ships a bilingual placeholder only. Arabic (RTL) is the default at `/`, English (LTR) is at `/en/`.

Stack (docs/research/2026-10-31-M1-01-foundation.md §2): the portal's stack (Vite + React, `use-intl` messages from `@alahillah/i18n` in the `partners` namespace, Tailwind with the `@alahillah/ui` theme). It becomes an installable PWA with the partner screens (M1-06). Hosting will be an assets-only Cloudflare Worker with the single-page-application fallback, like the portal.

## Commands

| Command                                  | What it does                                                |
| ---------------------------------------- | ----------------------------------------------------------- |
| `pnpm market:dev` (root)                 | Both marketplace apps: market on 3400, partners on 3500     |
| `pnpm --filter @alahillah/partners dev`  | This app only, on http://127.0.0.1:3500                     |
| `pnpm --filter @alahillah/partners test` | Unit tests (Vitest)                                         |
| `pnpm --filter @alahillah/partners e2e`  | Browser tests, EN/AR × 360/1280 px (`pnpm e2e` uses Docker) |

## Environment variables

Public build-time values only. Every `VITE_*` value is compiled into public JavaScript, and `vite.config.ts` refuses any other `VITE_*` name, a secret-looking value, and a key that is not a publishable key. The M1-01 placeholder uses neither value; sign-in (M1-03) needs both.

| Variable                        | Value                                                                                                                          |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `VITE_SUPABASE_URL`             | The **marketplace** Supabase project's URL (`market-dev`, never the studio's; ADR-0022). Local stack: `http://127.0.0.1:55321` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | That project's publishable key (`sb_publishable_…`). Local stack: `pnpm market:db:status`                                      |

Never put a secret key (`sb_secret_…`, a `service_role` JWT) in this app. Admin actions that need more than RLS go through `security definer` functions or the `api` Worker (ADR-0027), never a key in the browser. For local work put the two values in a local env file next to `vite.config.ts` that git ignores (Vite's `.local` variant).
