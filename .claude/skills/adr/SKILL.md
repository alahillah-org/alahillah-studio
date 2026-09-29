---
name: adr
description: Record an architecture decision as a numbered ADR in docs/adr, and update the plan if the decision changes it.
argument-hint: "[decision title]"
disable-model-invocation: true
---

# New ADR: $ARGUMENTS

1. List `docs/adr/` and take the next number (`00NN`).
2. Copy `docs/adr/0000-template.md` to `docs/adr/00NN-<kebab-title>.md` and fill it in:
   - context;
   - the options considered, with evidence and links to `docs/research/` notes;
   - the decision;
   - consequences;
   - status `Accepted`.
3. If it replaces an earlier ADR, change only that ADR's Status line to `Superseded by ADR-00NN`. Never rewrite its content.
4. Update the affected section of `docs/plan/technical-plan.md`, and the index in `docs/adr/README.md`.
5. Keep it short, and specific enough to verify.
