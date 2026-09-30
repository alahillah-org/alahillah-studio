---
name: implement-feature
description: Implement one feature prompt from docs/prompts end to end using the project's research → plan → build → verify → review workflow.
argument-hint: "[path to prompt, e.g. docs/prompts/phase-1/P1-05-supabase-schema.md]"
disable-model-invocation: true
---

# Implement feature: $ARGUMENTS

Follow these steps in order. Don't skip or reorder them. If a step fails or something is unclear, stop and ask the user.

## 0. Load context

1. Read the prompt file `$ARGUMENTS` completely.
2. Read `CLAUDE.md` rules again, and every plan section, ADR and research note the prompt references.
3. Open `docs/prompts/README.md`. Check that every prompt listed under **Depends on** is ✅ Done. If not, stop and tell the user which ones are missing.
4. Check the git state. If on `main`, propose a branch `<developer>/<prompt-id>` (`may` or `basith`, e.g. `may/p1-03`) and create it once the user agrees.
5. Mark the prompt 🟨 In progress in `docs/prompts/README.md`.

## 1. Research (no code yet)

- Work through the prompt's **Research first** list. For anything non-trivial, delegate to the `researcher` agent (you can run several in parallel for independent topics).
- Confirm installed versions (`pnpm why <pkg>`) and read version-matched docs first (for example `apps/studio/node_modules/next/dist/docs/`).
- If the prompt needs a new dependency: check the latest version, license and maintenance, add it to the `catalog:` in `pnpm-workspace.yaml`, and record why.
- Result: a research note in `docs/research/` with sources. If research contradicts the prompt or plan, **stop and ask**.

## 2. Plan (wait for approval)

Present a short plan:

- files to add or change;
- data model or API changes;
- step order;
- tests per acceptance criterion;
- risks and open questions.

**Wait for the user's approval** unless they already said to proceed without it.

## 3. Build in small steps

- One logical step at a time. After each step, run the narrowest relevant checks (`pnpm --filter <pkg> test`, `typecheck`).
- Follow `.claude/rules/*` for the area you are in: sections, database, UI/RTL, workers, portal, studio, site renderer.
- Write tests alongside the code:
  - unit tests for logic;
  - RLS tests for database changes;
  - Playwright tests for user flows in **both EN and AR** when the prompt asks for them.
- Stay in scope. Record other ideas as follow-ups.

## 4. Verify

- Run `pnpm verify` and fix every failure. Never skip, delete or weaken a test, and never add `eslint-disable`, `@ts-ignore` or `any` to get green.
- Check every acceptance criterion and collect evidence: test names and command output.

## 5. Review

- Always run the `code-reviewer` agent.
- Also run `security-reviewer` if you touched `supabase/`, auth, `apps/api`, `apps/router`, `apps/portal`, CI workflows, secrets or user input.
- Also run `rtl-i18n-reviewer` if you touched UI or user-facing text.
- Fix all Blocker, Critical, Major and High findings. Re-run `pnpm verify`.

## 6. Document

- Set the prompt to ✅ Done in `docs/prompts/README.md`. Link the research note and list any follow-ups.
- If a decision changed, write an ADR (`/adr`) and update the affected plan section.

## 7. Summarize to the user

- What changed (files grouped by area)
- Acceptance criteria checklist, with evidence for each item
- Commands run and their results
- Review findings and how they were resolved
- Follow-ups and open questions
- A proposed commit message (Conventional Commits). **Don't commit unless the user asks.**
