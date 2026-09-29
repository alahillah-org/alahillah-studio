# P1-01 · Foundation: CI, quality gates, test infrastructure

| Field           | Value                                             |
| --------------- | ------------------------------------------------- |
| Phase           | 1                                                 |
| Depends on      | P0-06                                             |
| Suggested model | Sonnet                                            |
| Size            | M                                                 |
| Plan references | §12, §25, §26                                     |
| ADRs            | ADR-0008                                          |
| Reviewers       | code-reviewer, security-reviewer (CI permissions) |

## Goal

Every pull request is automatically checked for formatting, lint (including the RTL rule), secrets, types, unit tests, database tests and browser tests in English and Arabic. Screenshot baselines are reproducible.

## Context

`validate.yml` already runs `pnpm verify`. This prompt adds database and browser testing to CI, and the conventions every later prompt relies on.

## Research first

- [ ] Playwright 1.63:
  - projects for EN/AR × mobile (360) and desktop (1280);
  - `toHaveScreenshot` options;
  - the **official Docker image tag matching the installed version** for deterministic baselines;
  - running in GitHub Actions (container job vs `npx playwright install --with-deps`);
  - sharding;
  - report artifacts.
- [ ] Running the local Supabase stack in GitHub Actions for `supabase test db` (the Docker-based CLI on `ubuntu-latest`), with timing and caching.
- [ ] Vitest 5 workspace/projects setup for a monorepo, and whether Workers code needs the Cloudflare Vitest pool (research the current recommendation).
- [ ] Turborepo 2.11: `inputs` and `outputs` for test tasks and cache correctness. Read `node_modules/turbo/docs/`.

## Requirements

### Must

- A shared Playwright setup (`packages/config/playwright/` preset) with projects `en-mobile`, `en-desktop`, `ar-mobile`, `ar-desktop`, and shared fixtures that assert:
  - `html[lang][dir]` correct;
  - no horizontal overflow (`document.documentElement.scrollWidth <= innerWidth`).
- Scripts:
  - `pnpm e2e` (all apps with e2e);
  - `pnpm e2e:update` (update baselines **inside the pinned Docker image**, documented);
  - `pnpm db:test` (local Supabase + pgTAP).
- CI:
  - `validate.yml` keeps the fast checks;
  - new jobs `db-tests` (when `supabase/**` changes or on `main`) and `e2e` (Playwright in the pinned image) upload reports on failure;
  - least-privilege `permissions`.
- A demo E2E test for the studio home page and the site-renderer sample pages in EN and AR (proves the setup).
- Document the testing conventions in `docs/testing.md` (short): where tests live, naming, fixtures, baseline updates, flaky-test policy (fix or quarantine with an issue, never silently retry).

### Must not

- No screenshot baselines generated outside the pinned Docker image.
- No `continue-on-error` on required checks.

## Deliverables

- `packages/config/playwright/*`, per-app `e2e/` folders and configs, workflow updates, `docs/testing.md`, root scripts.

## Acceptance criteria

1. A PR with a failing unit, database or E2E test is blocked by CI (demonstrate with a temporary failing commit on a branch, then revert).
2. `pnpm e2e` runs the 4 projects locally and the overflow and `dir` assertions work (an intentional overflow fixture fails).
3. The `db-tests` job runs the existing pgTAP tests (from P0-02, if kept) in CI.
4. `pnpm e2e:update` produces identical baselines across both developers' machines (Docker).
5. `pnpm verify` passes. The CI runtime is recorded in the PR.

## Tests to write

- E2E smoke tests described above. A fixture test proving the overflow assertion catches overflow.

## Out of scope

- Visual regression of live customer sites (P2-07).

## Stop and ask if

- CI minutes per PR would exceed about 10 minutes. Propose path filters or sharding.
