# P0-06 · Phase 0 findings and go/no-go

| Field           | Value                             |
| --------------- | --------------------------------- |
| Phase           | 0                                 |
| Depends on      | P0-01, P0-02, P0-03, P0-04, P0-05 |
| Suggested model | Opus                              |
| Size            | S                                 |
| Plan references | §27, §29                          |
| ADRs            | all                               |
| Reviewers       | code-reviewer (docs consistency)  |

## Goal

Turn the spike results into decisions. Confirm or change the architecture, update the plan, ADRs and Phase 1 prompts, and decide which spike code to keep.

## Research first

- [ ] Read every Phase 0 research note and ADR-0010.
- [ ] Re-check anything a spike marked "unverified".

## Open items carried from earlier spikes

- **P0-04 is ⏸ Blocked (2026-10-01):** Part 1 (router demo gate, canonical redirects, domains tool, runbook) is merged, but the live proofs on real domains were deferred. P0-06 depends on P0-04, so starting P0-06 now is a team decision (both developers agree). If you start:
  - record the domain paths as **⚠️ unverified**, not ✅, in the risk table: path A, path B with the router as origin, certificate issuance time, registrar apex forwarding over HTTPS (see `docs/research/2026-10-01-P0-04-domains.md` section 11);
  - the "certificate issuance time" measurement is missing; say so instead of estimating;
  - the go/no-go for "domain paths" can only be "go, pending live proof before P1-12";
  - make sure the demo-password CPU check (P0-04 "Part 2 deferred") was done; if not, list it as a blocker for demo passwords.

## Requirements

### Must

- Write `docs/research/YYYY-MM-DD-P0-06-phase-0-findings.md` with:
  - a table of each risk from plan §29 or Phase 0, the result (✅/⚠️/❌), the evidence and the decision;
  - measured numbers: owner-change latency, build and upload time, Actions minutes per month estimate, certificate issuance time;
  - a go/no-go for each architectural choice (Puck, static releases, Supabase RLS model, domain paths, owner-change loop).
- Update the ADRs:
  - new ADRs for changed decisions;
  - status updates only on old ADRs.
- Update the plan sections affected.
- Update Phase 1 prompts with concrete learnings: exact APIs, chosen approaches, reusable spike code paths.
- Decide per spike branch: **merge** (code becomes the base), **cherry-pick** (named files) or **discard**. P0-02 migrations are merged only if kept as the real base.

### Must not

- Don't start Phase 1 work here.

## Deliverables

- Findings note, updated ADRs, plan and prompts, and a merged or discarded decision recorded per spike branch.

## Acceptance criteria

1. Every Phase 0 risk has a decision backed by evidence.
2. Phase 1 prompts reference the decisions (no contradictions left). `/doctor prompt-audit` shows no conflicting instructions.
3. The README status table is updated. Phase 1 can start.

## Stop and ask if

- Any "no-go" result. Present the options and their cost to the team before changing course.
