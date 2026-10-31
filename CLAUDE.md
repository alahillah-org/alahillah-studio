# Al Ahillah Website Studio

Internal studio for building bilingual (English/Arabic) business websites from templates, plus a "My Business" portal where business owners manage their requests, services and products. Company: **Al Ahillah** (UAE). Team: two developers building with Claude.

The full specification is `docs/plan/technical-plan.md`. Read the sections a task references; don't load the whole plan by default.

## Architecture (one screen)

- **GitHub** holds code, `templates/` and `sites/` (site designs as JSON). Git history is the design history.
- **Supabase** (PostgreSQL, Frankfurt) holds all business data: companies, services, products, categories, requests, logins and photos. Row-level security (RLS) is on every table.
- **Cloudflare** serves customer websites: the `router` Worker maps hostname → live release (KV) → static files (R2). The `api` Worker handles forms, translation and cron jobs. `portal` is a static app.
- **GitHub Actions** builds each site into an immutable static release. Publish, rollback and catalog updates only switch pointers.
- **Studio** (Next.js + Puck) runs only on `localhost`. It is never deployed.

| Path                   | What lives there                                                                              |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| `apps/studio`          | Local-only studio: library, Puck editor, catalog editors                                      |
| `apps/site-renderer`   | Next.js static export that renders one site snapshot                                          |
| `apps/router`          | Cloudflare Worker serving customer sites and demos                                            |
| `apps/api`             | Cloudflare Worker (Hono): forms, translate, cron, rebuild trigger                             |
| `apps/portal`          | React + Vite PWA for business owners                                                          |
| `packages/*`           | Shared code: `sections`, `engine`, `modules`, `data`, `i18n`, `ui`, `notifications`, `config` |
| `supabase/`            | SQL migrations (incl. RLS policies) and database tests                                        |
| `templates/`, `sites/` | Design JSON for templates and customer sites                                                  |
| `docs/`                | Plan, ADRs, research notes, feature prompts, AI workflow                                      |

## Commands

- `pnpm install`: install (Node 24.21.0 via `nvm use`; pnpm 12 via corepack)
- `pnpm studio`: run the local studio
- `pnpm verify`: format check + lint + typecheck + tests. **Must pass before any task is called done.**
- `pnpm test`, `pnpm lint`, `pnpm typecheck`: individual checks (Turborepo)
- `pnpm e2e` / `pnpm e2e:update`: browser tests (EN/AR × 360/1280 px) against the pinned Playwright image, Docker required; conventions in `docs/testing.md`
- `pnpm --filter @alahillah/<name> <script>`: run a script in one workspace

## Non-negotiable rules

1. **Copy data, not code.** Never fork or special-case code for one customer. Customer specifics live only in `sites/<slug>/` JSON and that company's Supabase rows.
2. **Delivered sites are frozen.** Never rewrite stored design files automatically. Change sections only through the versioning policy (plan §13.3; `.claude/rules/sections.md`). Merging engine code must never republish a live site.
3. **Bilingual everything.** Every user-facing string exists in English and Arabic: UI strings in i18n messages, content as `{ "en": …, "ar": … }`. Missing Arabic hides the item or page. Never fall back to English on Arabic pages.
4. **RTL by construction.** Use logical Tailwind classes only (`ms-`/`me-`, `ps-`/`pe-`, `inset-s-`/`inset-e-`, `text-start`/`text-end`, `rounded-s-`/`rounded-e-`). Format numbers and dates with `@alahillah/i18n` (`ar-AE-u-nu-latn`). Lint and hooks enforce this.
5. **Security.**
   - RLS on every table, deny by default.
   - The Supabase secret/service key never goes into browser code, the portal, the studio, static sites or laptops. It lives only in the `api` Worker and CI secrets.
   - Never read, print or commit `.env` / `.dev.vars` files.
   - Never disable RLS or weaken a policy "to make it work".
6. **Migrations are append-only.** Never edit or delete an existing file in `supabase/migrations/`; add a new migration. Every schema change ships with RLS policies and tests.
7. **Owners edit data, not design.** The portal never exposes layout, sections or theme editing.
8. **No payments.** Never collect or store card or payment details.
9. **Customer sites are static.** No server code, secrets or Supabase keys in site builds.
10. **Dependencies are deliberate.** Before adding a package:
    - check the latest version on npm, its maintenance and its license (MIT/Apache/BSD);
    - pin an exact version;
    - note why in the research note or PR.
      Prefer what's already installed.

## How to work

- **Features come from prompts** in `docs/prompts/`. Start one with `/implement-feature docs/prompts/<phase>/<file>.md`. Follow the workflow in that skill.
- **Research before code.** Library APIs change quickly (Puck, Next.js, Supabase, Cloudflare, Tailwind, Hono, next-intl), so never write integration code from memory. Check sources in this order:
  1. Docs bundled with the installed version. Next.js: `apps/studio/node_modules/next/dist/docs/` (Next.js's own AGENTS.md says to read these first). Turborepo: `node_modules/turbo/docs/`.
  2. Official docs through the Context7 or Cloudflare-docs MCP servers, or WebFetch.
  3. The npm registry, for current versions.

  Write findings to `docs/research/` with sources.

- **Plan before editing** anything larger than a one-file fix. Present the plan and wait for approval.
- **Stay in scope.** Do exactly what the prompt asks. Put other ideas under "Follow-ups" in your summary instead of doing them.
- **Stop and ask** when the prompt conflicts with the plan, an ADR or these rules, or when a decision is the user's. Don't guess.
- **Tests with every change.** A bug fix gets a regression test. Never delete, skip or weaken a test to make it pass.
- **No shortcuts:**
  - no `any`;
  - no `@ts-ignore`;
  - no `eslint-disable` without a one-line reason;
  - no silent `catch {}`.
- **Record decisions.** If a decision changes, add an ADR (`/adr`) and update the plan section.
- **Git:**
  - work on a feature branch named `<developer>/<prompt-id>` (`may/p0-01`, `basith/p0-02`), one per prompt;
  - never commit, push, merge or force-push unless the user explicitly asks;
  - never use `--no-verify`.

## Definition of done

- [ ] Every acceptance criterion in the prompt is met, with evidence (test name or command output)
- [ ] `pnpm verify` passes
- [ ] New or changed behavior has tests: unit, plus RLS tests for database changes and E2E for user flows
- [ ] UI works in EN and AR (LTR and RTL) at mobile and desktop widths
- [ ] The `code-reviewer` agent has reviewed the diff. `security-reviewer` has too if auth, RLS, Workers, secrets or user input were touched, and `rtl-i18n-reviewer` if UI was touched. Findings are fixed.
- [ ] Docs are updated: prompt status in `docs/prompts/README.md`, research note, ADR or plan if decisions changed
- [ ] The summary lists what changed, how it was verified, and any follow-ups

## Marketplace (separate product)

The Jubail service marketplace (placeholder brand Khidmah) lives in this monorepo as a separate product: `apps/market`, `apps/partners`, `packages/market-*`, `supabase-market/`. Its plan is `docs/plan/marketplace-plan.md` and its prompts are `docs/prompts/marketplace-*/`. ADR-0021 lists which rules above apply to it unchanged and which ADRs replace them there (payments 0023, sign-up and public reads 0024, locale 0025, hosted admin 0027). Never change studio apps, `sites/` or `templates/` for a marketplace need.

## Glossary

- **Company**: an Al Ahillah customer (a business).
- **Owner**: the company's portal user.
- **Site**: one company's website. Its design is in `sites/<slug>/` and its data in Supabase.
- **Template**: a reusable site design in `templates/<name>/` plus `catalog-seed.json`.
- **Release**: an immutable static build in R2 (`sites/<slug>/<release>/`). The **live release** is the one KV points to.
- **Section**: a versioned React component (`type` + `_v`) placed on pages with Puck.
- **Module**: a feature bundle toggled per site (services, quotes, booking, catalog, enquiries, orders).
- **Demo**: a release on the preview domain (noindex, expiring, forms in test mode).

## Where to look

- Plan: `docs/plan/technical-plan.md`
- Decisions: `docs/adr/`
- Research: `docs/research/`
- Prompts and status: `docs/prompts/README.md`
- AI workflow and guardrails: `docs/ai/ai-workflow.md`
- Path-specific rules load automatically from `.claude/rules/`
