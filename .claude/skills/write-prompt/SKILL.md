---
name: write-prompt
description: Write a new feature prompt for docs/prompts from the standard template, for work not yet covered by an existing prompt (new module, change request, follow-up).
argument-hint: "[phase] [feature title]"
disable-model-invocation: true
---

# Write a feature prompt: $ARGUMENTS

1. Read `docs/prompts/_template.md`, `docs/prompts/README.md` (for IDs, dependencies and status) and the relevant plan sections.
2. Pick the next ID in that phase (for example `P2-09`) and the file name `docs/prompts/phase-N/PN-NN-<slug>.md`.
3. Fill in **every** template section:
   - **Goal:** one or two sentences, the user-visible outcome.
   - **Context:** why, and the plan and ADR references.
   - **Depends on:** existing prompt IDs only.
   - **Research first:** the concrete questions to verify, with the libraries and versions involved.
   - **Requirements:** Must and Must not, specific enough to test.
   - **Deliverables:** files and folders.
   - **Acceptance criteria:** numbered and testable, including EN/AR and RTL, RLS and security where relevant.
   - **Tests to write.**
   - **Out of scope.**
   - **Stop and ask if.**
   - **Suggested model and size.**
4. Keep it implementable in one focused session, roughly 1–5 days of work. Split anything bigger.
5. Add a row to the table in `docs/prompts/README.md` with status ⬜.
6. Show the prompt to the user for review before anyone implements it.
