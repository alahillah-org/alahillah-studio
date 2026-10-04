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

## Inherited from Phase 0 (P0-06, 2026-10-04)

From the [Phase 0 findings](../../research/2026-10-04-P0-06-phase-0-findings.md) (section 5) and the spike notes it cites:

- Playwright: the shared preset must run e2e against a **production build on its own port** (not `next dev`: Turbopack hot reload broke cold-start tests), calling `next` directly so the server stops (P0-01, `apps/studio/playwright.config.ts`). Replace the spike setup in `apps/studio`.
- CI: run `supabase start`, `pnpm db:test`, `db:test:concurrency`, `db:test:e2e`, `db:lint`, `db:advisors` (P0-02 follow-ups); build the portal and run `check:bundle` in `validate` (P0-05).
- Secrets scanner: the P0-00 and P0-02 pattern follow-ups (JWK private keys, `github_pat_`, Cloudflare and Supabase token prefixes, …).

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

## Results (2026-10-04)

Done on branch `basith/p1-01` ([pull request #21](https://github.com/alahillah-org/alahillah-studio/pull/21)). Evidence and sources: [research note](../../research/2026-10-04-P1-01-ci-and-tests.md). Conventions: [docs/testing.md](../../testing.md).

- **AC 1 (a failing test is blocked):** demonstrated on commit `819fa1a`, which added one failing test of each kind and was reverted by `f10c508`:
  - `validate` failed on the unit test ([run](https://github.com/alahillah-org/alahillah-studio/actions/runs/37208067173));
  - `db-tests` failed on the pgTAP test ([run](https://github.com/alahillah-org/alahillah-studio/actions/runs/37208067299));
  - `e2e` failed on the browser test in all four projects, while the other apps still ran and the report was uploaded ([run](https://github.com/alahillah-org/alahillah-studio/actions/runs/37208067147)).
  - The unit test failed only when `CI` was set, because the pre-push hook runs the unit tests and refuses to push a failing one. That is the local layer of the same gate.
  - Until the launch gate (ADR-0011) applies the ruleset, "blocked" means a red required check that nobody merges on (`docs/runbooks/ruleset-main.json` now lists all three checks).
- **AC 2 (`pnpm e2e`, four projects, overflow and `dir` checks):**
  - 53 tests pass locally (Intel Mac, Docker 29.8.1) and on the runner: 28 self-tests, 16 site renderer, 9 studio.
  - The self-tests (`packages/config/playwright/self-test/layout.spec.ts`) fail on purpose in all four projects for the wrong `dir`, the wrong `lang`, content wider than the viewport, content pushed past the inline start (missed by a `scrollWidth`-only check) and a physical offset past the edge, and pass content that scrolls or clips inside its own box.
  - The studio runs only the `en-*` projects: its interface stays English (plan §15.4).
- **AC 3 (`db-tests` runs the pgTAP tests in CI):** a slim `supabase start` (80 s), then 380 pgTAP tests in 15 files, concurrent request numbering, 15 HTTP tests, `plpgsql_check` and the security advisors, all passing ([run](https://github.com/alahillah-org/alahillah-studio/actions/runs/37207889967)).
- **AC 4 (identical baselines):** the 6 baselines are byte-identical on this Intel Mac and the GitHub runner.
  - `pnpm e2e:update` on the Mac rewrote nothing.
  - The `e2e` workflow's **Rewrite screenshot baselines** run on the runner ([run](https://github.com/alahillah-org/alahillah-studio/actions/runs/37207996049)) rendered every screenshot fresh and compared it byte for byte with the committed file (Playwright rewrites on any difference in `all` mode). It rewrote none, and the downloaded artifact's SHA-256 sums match the committed PNGs.
  - **Still open:** the second developer's Mac (Apple Silicon, amd64 under emulation). See Follow-ups.
- **AC 5:** `pnpm verify` passes (20/20 tasks). CI runtime, recorded in the pull request and the research note §6: `validate` 1 min 13 s, `e2e` 2 min 25 s, `db-tests` 2 min 2 s. A full run takes about 2.5 min of wall clock and bills 8 minutes.
- **Stop-and-ask:** not triggered (8 billed minutes per full run, under about 10).
- **Reviews:**
  - Round 1: code-reviewer 1 Major (guard-hook coverage), 8 Minor; security-reviewer 2 Medium (a rename skipped `db-tests`; Arabic file names skipped the CI secrets scan), 6 Low. All fixed, each with a regression test that fails on the old code.
  - Round 2: code-reviewer no Major, 4 Minor (quoted names still skipped the gate, a slow `CF_…TOKEN` regex, assignments matching across lines, the old Puck spec), fixed; security-reviewer **safe to merge**, 2 Low (slow regexes on crafted input), fixed.
  - CI then failed one new scanner timing test (1.6 s on the runner against a fixed 1 s). Fixed in the same pull request, not retried: the assignment rule now reads values only for secret names, and the timing tests compare with ordinary text of the same size.
- **Beyond the prompt:** a Turborepo `transit` task (a package's tests didn't re-run when an internal dependency changed); a `workflow_dispatch` fallback that regenerates baselines on the runner; the guard hook protects the scanner rules, the CI gate and the Playwright preset.

## Follow-ups

Found during P1-01 and deliberately not done here.

- **Developer B (May), acceptance criterion 4 on the second Mac:** on a clean checkout of `main` after this merges, with Docker Desktop running, run `pnpm install`, then `pnpm e2e:update`, then `git status --short -- 'apps/*/e2e/__screenshots__'`. Nothing may be listed. If PNGs changed, don't commit them: attach them to an issue, because Apple Silicon (amd64 under emulation) then renders differently, and the runner's baselines become the reference (**Actions → e2e → Run workflow → Rewrite screenshot baselines**, `docs/testing.md`).
- **P1-03 (fonts):** Arabic renders in the image's fallback font until the approved fonts are self-hosted. Regenerate the baselines with `pnpm e2e:update` in that pull request.
- **P1-09 (visual editor):** replace the P0-01 spike spec (`apps/studio/e2e/puck-rtl.spec.ts`) with the real editor flows. It already uses the shared checks on the page and the canvas iframe.
- **P1-11 (release workflows):** run `check:bundle` on the exact portal artifact that gets deployed, not only the `validate` build (security I7). Add a `merge_group` trigger to the three required workflows if a merge queue is ever enabled.
- **P1-16 (launch gate):** apply `docs/runbooks/ruleset-main.json` (now requiring `validate`, `e2e` and `db-tests`), and consider CODEOWNERS for `/.github/`, `/scripts/ci/`, `/scripts/check-no-secrets.mjs` and `/packages/config/{secrets,playwright,ci}/` (security I3).
- **Scanner:**
  - `--staged` starts two `git` processes per file; use `git cat-file --batch` if commits with thousands of files become common (code review nit);
  - the known gaps in `docs/runbooks/secrets-inventory.md` §9;
  - optional: a test that `supabase/` holds no symlinks, and a failure when `.gitattributes` sets a `filter=` (Git LFS), since both would sidestep a scan or the db-tests gate (security info).
- **Optional hardening:** narrow `PW_TEST_CONNECT_EXPOSE_NETWORK` from `<loopback>` to the app ports (3110, 3210) if a test ever loads third-party pages (security I1).
- **Revisit:** `@cloudflare/vitest-plugin` once it supports Vitest 5 (cloudflare/workers-sdk#15618); until then the Workers keep plain Vitest with `createTestHarness`.
