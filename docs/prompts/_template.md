# PN-NN · <Feature title>

| Field           | Value                                                   |
| --------------- | ------------------------------------------------------- |
| Phase           | N                                                       |
| Depends on      | PN-NN, … (must be ✅ in README)                         |
| Suggested model | Opus / Sonnet (see docs/ai/ai-workflow.md §3)           |
| Size            | S (≤1 day) · M (2–3 days) · L (4–5 days)                |
| Plan references | docs/plan/technical-plan.md §…                          |
| ADRs            | ADR-00NN, …                                             |
| Reviewers       | code-reviewer (+ security-reviewer / rtl-i18n-reviewer) |

## Goal

One or two sentences: the outcome a user (staff, owner or visitor) will see.

## Context

Why this matters and how it fits the architecture. Link plan sections and ADRs instead of repeating them.

## Research first (before any code)

Concrete questions to verify against the installed versions and official docs. Record answers in `docs/research/YYYY-MM-DD-PN-NN-<topic>.md`.

- [ ] …

## Requirements

### Must

- …

### Must not

- …

## Deliverables

- Files and folders to create or change

## Acceptance criteria

Numbered, testable and specific. Include EN/AR and RTL, security and RLS where relevant.

1. …

## Tests to write

- Unit: …
- Database (pgTAP): …
- E2E (Playwright, EN + AR, 360px + 1280px): …

## Out of scope

- …

## Stop and ask if

- Research contradicts this prompt, the plan or an ADR
- A new dependency, paid service or schema change beyond this scope seems necessary
- …

## Handoff

- Update `docs/prompts/README.md` (status ✅, research note link, follow-ups)
- ADR or plan update if a decision changed
