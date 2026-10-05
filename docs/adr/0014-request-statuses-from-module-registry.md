# ADR-0014: Request statuses come from the module registry; test requests are numbered separately

- **Status:** Accepted
- **Date:** 2026-10-05
- **Deciders:** Muhammad Basith
- **Evidence:** [`docs/research/2026-10-05-P1-04-supabase-schema.md`](../research/2026-10-05-P1-04-supabase-schema.md) (section 8), `packages/modules/src/index.ts` (P1-02), the P0-02 follow-ups in [P0-02](../prompts/phase-0/P0-02-spike-supabase-security.md#follow-ups)

## Context

Plan §20.4 gave enquiries and quotes the statuses New → Contacted → Closed, and the P0-02 tables used `new`, `contacted`, `closed`, with no transition rules in the database. The module registry built in P1-02, which plan §17 makes the single definition that every app reads, defines `new → contacted | cancelled` and `contacted → completed | cancelled` instead. P1-04 must enforce "the transitions from the module registry definitions" in SQL, so the two had to agree.

Separately, test submissions (demos and test mode) shared each company's request counter, so a company's first real request could be number 7 (P0-02 follow-up: "decision needed").

## Options considered

1. **Follow the registry.** Statuses `new`, `contacted`, `completed`, `cancelled`, the same shape as bookings (plan §20.4). The data migration maps `closed` to `completed`. Owners can tell a lost request (`cancelled`) from a finished one.
2. **Follow the plan.** Keep `closed`, and change the registry and its tests (P1-02 code) back to three statuses.

For numbering:

1. **A separate test sequence.** `is_test` becomes part of the counter key and of the unique number constraint. Real numbering starts at 1 with nothing to remember at go-live.
2. **Reset at go-live.** One counter, plus a staff-only reset that also removes test requests. It's a step someone has to remember, and it deletes data.

## Decision

- Request statuses and transitions are defined in `@alahillah/modules`. The database mirrors them in `private.request_status_transitions`, read through `public.request_status_transitions()`. `set_request_status` is the only way to change a status, and it writes the `request_events` row. `pnpm db:test:data` fails when the registry and the table disagree. Enquiry and quote: **New → Contacted → Completed, with Cancelled from New or Contacted.** `closed` no longer exists.
- Test submissions have their own numbers: `private.request_counters` is keyed by (company, type, is_test), and `requests` is unique on (company, type, is_test, number).

## Consequences

- Plan §20.2, §20.3 and §20.4 are updated. The booking and order models in §20.4 still differ in detail from the registry (orders: `received`/`preparing`/`dispatched` in the plan, `new`/`ready` in the registry). They are reconciled the same way, registry first, when P2-01 and P3-01 add those request types.
- Changing a transition now takes a registry change plus a migration that updates the table, in one pull request.
- The portal (P1-14) shows the next statuses with `nextStatuses()` from `@alahillah/data`, and must show test requests' numbers as test numbers (for example "TEST Q-0003"), because a real and a test request can share a number.
