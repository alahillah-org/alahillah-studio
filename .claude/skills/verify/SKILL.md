---
name: verify
description: Run the full project verification (format check, lint, secrets scan, typecheck, tests) and report the results precisely. Use before declaring any task done.
allowed-tools: Bash(pnpm verify) Bash(pnpm test *) Bash(pnpm typecheck) Bash(pnpm lint) Bash(pnpm format:check)
---

# Verify

1. Run `pnpm verify`.
2. If it fails:
   - report the exact failing step and the first real error for each failure, with file and line;
   - fix the root cause. Never skip tests, loosen lint rules, add `eslint-disable`, `@ts-ignore` or `any`, or delete assertions to get green;
   - re-run until it passes.
3. If the change affects user flows, also run the Playwright tests for the affected app in EN and AR.
4. Report: the commands run, pass/fail per step, and any warnings worth attention. Never claim success without the command output that shows it.
