# ADR-0021: The Jubail service marketplace is a separate product in this monorepo, with its own rule scope

- **Status:** Accepted
- **Date:** 2026-10-31
- **Deciders:** Muhammad Basith
- **Evidence:** [`docs/research/2026-10-31-marketplace-jubail/report.md`](../research/2026-10-31-marketplace-jubail/report.md), [studio fit notes](../research/2026-10-31-marketplace-jubail/notes/studio-codebase-fit.md), [UX mockup](../research/2026-10-31-marketplace-jubail/ux-mockup.html)

## Context

We are building a multi-vendor local-services marketplace for Saudi Arabia (placeholder brand **Khidmah**), starting with laundry in Jubail. It reuses the studio's database discipline (RLS helpers, request/event/status machinery, outbox, i18n, portal patterns), but it conflicts with several studio rules: no payments (rule 8), static-only customer sites (rule 9 / ADR-0003), "anon reaches nothing", no self-sign-up, a UAE-only locale (rule 4), a localhost-only studio (ADR-0005) and no native app (plan §30). Changing those rules globally would weaken the protections that keep delivered UAE sites frozen.

## Options considered

1. **Separate repository.** Clean isolation, but duplicated tooling and CI, and shared packages must be published or copied.
2. **Same monorepo, same product.** Maximum reuse, but every marketplace need becomes an exception to studio rules, and studio releases couple to marketplace changes.
3. **Same monorepo, separate product with its own rule scope.** Shares `packages/*`, CI, lint and review agents; marketplace apps live in their own folders and follow `docs/plan/marketplace-plan.md`.

## Decision

Option 3.

- Marketplace code lives in new workspaces: `apps/market` (customer web), `apps/partners` (vendor and admin web app), `packages/market-*` for marketplace-only logic, and `supabase-market/` for its database (ADR-0022). It never edits `apps/portal`, `apps/router`, `apps/studio`, `apps/site-renderer` or `sites/` / `templates/` to fit a marketplace need; shared code moves into `packages/*` with the studio's tests still passing.
- **Studio rules that apply unchanged to the marketplace:** 1 (copy data, not code: one codebase for all vendors and categories), 3 (bilingual everything; missing Arabic hides the item), 4 (logical RTL classes; locale per ADR-0025), 5 (security, RLS deny by default, no secret key in browser code), 6 (append-only migrations with RLS tests), 7 (vendors edit data, not design), 10 (deliberate dependencies), and all "How to work" and Definition-of-done rules.
- **Studio rules replaced for the marketplace only:** rule 8 (by ADR-0023), rule 9 (marketplace screens read live data; static output only for SEO landing pages), "anon reaches nothing" and no self-sign-up (by ADR-0024), the UAE locale (by ADR-0025), the localhost-only studio for admin work (by ADR-0027), and the plan §30 native-app deferral (a later marketplace ADR).
- Marketplace prompts use IDs `M<phase>-NN` in `docs/prompts/marketplace-<phase>/`.

## Consequences

- CLAUDE.md gains a short "Marketplace" pointer so path-scoped work follows `docs/plan/marketplace-plan.md`; studio rules stay worded as they are.
- Generalising a shared package (for example locale in `@alahillah/i18n`) must keep studio behaviour byte-identical and its tests green.
- Two products now compete for two developers' time; `docs/prompts/README.md` tracks them separately.
