# Testing

How tests are organised, run and kept trustworthy. Strategy: plan §25. Evidence for the choices: [P1-01 research note](research/2026-10-04-P1-01-ci-and-tests.md).

## Where tests live

| Kind              | Location                                                                                  | Runner                                 | Command                                  |
| ----------------- | ----------------------------------------------------------------------------------------- | -------------------------------------- | ---------------------------------------- |
| Unit              | Next to the code (`<module>.test.ts`) or a package's `test/`                              | Vitest 5, one config per package       | `pnpm test`                              |
| Workers           | `apps/api/test/`, `apps/router/test/`                                                     | Vitest + wrangler `createTestHarness`  | `pnpm test`, `pnpm db:test:api`          |
| Database          | `supabase/tests/database/NN-<table>.test.sql` (pgTAP), `tests/e2e/`, `tests/concurrency/` | Supabase CLI, `node --test`, pgbench   | `pnpm db:test`, `db:test:e2e`, … (below) |
| Browser (E2E)     | `apps/<app>/e2e/<flow>.spec.ts`, baselines in `e2e/__screenshots__/<project>/`            | Playwright 1.63 with the shared preset | `pnpm e2e`                               |
| Tooling self-test | `packages/config/**/*.test.ts`; layout checks in `packages/config/playwright/self-test/`  | Vitest, Playwright                     | `pnpm test`, `pnpm e2e`                  |

Test titles state behaviour ("the language switch opens the same page in the other locale"), not function names.

## Browser tests

- Each app with UI has a `playwright.config.ts` built with `defineE2EConfig()` from `@alahillah/config/playwright` and an `e2e` script (`playwright test`).
  - Projects: `en-mobile` and `ar-mobile` (360 px), `en-desktop` and `ar-desktop` (1280 px), with browser locale `en-AE`/`ar-AE` and timezone Asia/Dubai.
  - The studio interface stays in English (plan §15.4), so its `ar-*` projects run only the UI kit gallery and the section gallery, which have real Arabic pages (`/dev/ui/ar`, `/gallery/ar`).
  - The visual editor's tests (`apps/studio/e2e/editor.spec.ts`) are `@desktop-only`: the editor's three panels need a laptop-wide window. The Arabic canvas and the 360/768/1280 widths are tested through Puck's own viewports. The studio build for these tests registers test-only fixture sections (`NEXT_PUBLIC_STUDIO_E2E_FIXTURES=1`).
- Import `test` and `expect` from `@alahillah/config/playwright`. The fixtures:
  - `siteLocale` is the project's locale.
  - `checkPage()` asserts `html[lang]` and `html[dir]` for that locale, and that nothing overflows sideways. It fails when the document is wider than the viewport, or when any element sticks out past either edge, which catches RTL bugs that `scrollWidth` misses. Content inside a box that scrolls or clips is allowed.
  - Call `checkPage()` on every page a test opens.
- Accessibility (P1-03, [research note](research/2026-10-04-P1-03-a11y-testing.md)):
  - `expectAccessible(page, options)` runs axe-core (`@axe-core/playwright`, MPL-2.0, test-only) with the WCAG 2.0–2.2 A/AA rules. Scan each state a user can reach (closed page, open dialog, open sheet, toast). For an open select, scan only the list (`include: ['[role="listbox"]']`): Radix hides the rest of the page.
  - axe's colour-contrast rule silently skips most Arabic text. In `ar-*` projects pass `disableRules: ["color-contrast"]` and say why; contrast is checked in the `en-*` projects, which show the same colours.
  - axe never checks keyboard use. Tab through the page and call `expectVisibleFocus(page.locator(":focus"))` at each stop.
  - `settle(page)` waits for running CSS animations. Call it before reading an overlay's box: `boundingBox()` during a slide-in is off by tens of pixels. The shared overflow check skips fixed layers (dialogs, sheets, toasts), so assert that each overlay is inside the viewport.
- Apps are tested as production builds on their own port, never `next dev`. Ports: studio 3110 (`next start`), portal harness 3120 (`vite preview`), site renderer 3210 (static export), router 3310 (the renderer's sample export served through the real router Worker, `apps/router/e2e/serve-release.ts`; it checks the router's CSP against the renderer's pages, P1-12).
- The portal's catalog tests (P1-08) run against a test-only harness (`apps/portal/harness.html`, built by `vite.harness.config.ts` into `dist-harness/`, never into the production `dist/`). The test signs an owner in on the local stack and hands the harness only that session (`e2e/owner.ts`). Specs that need the local stack skip without it (`E2E_SUPABASE`); CI sets `E2E_REQUIRE_SUPABASE` so they fail instead.
- Tag a test `@desktop-only` only when it needs laptop-sized editor chrome, and say why in the test. The mobile projects skip it.
- No real calls to third parties. Use fixed dates in Asia/Dubai.

### `pnpm e2e`

- **Docker must be running.** The runner (`packages/config/playwright/run.ts`) starts the pinned Playwright image (`packages/config/playwright/image.ts`) as a browser server on `127.0.0.1`, then runs `turbo run e2e` against it.
  - The tests and web servers run on your machine. Only the browser runs in Docker, so every machine renders pages the same way.
  - CI runs the same command. In CI the preset refuses to run without the pinned browser, so screenshot checks can't be skipped by accident.
  - Apps run one after another (`--concurrency=1`): each suite uses every worker, and in parallel one app's `next build` slowed another's tests into timeouts. One app failing doesn't stop the others (`--continue`), so a run reports every app's results.
  - If a run is killed, the next `pnpm e2e` removes its leftover browser container.
- **Narrowing a run.** `pnpm e2e --filter=@alahillah/site-renderer` runs one app. Options after `--` go to Playwright, so filter to the app as well: `pnpm e2e --filter=@alahillah/site-renderer -- --grep "language switch"` (without the filter, every other app finds no matching test and fails).
- **Reports.** Find them in `apps/<app>/playwright-report/`; open one with `pnpm --filter <app> exec playwright show-report`. CI uploads them when a run fails (kept 7 days).
- **Debugging with a local, visible browser.** Run `pnpm --filter <app> exec playwright install chromium` once, then `pnpm --filter <app> exec playwright test --ui`. Screenshot assertions are skipped in this mode.

### Screenshot baselines

- Baselines come **only from the pinned browser**. Anywhere else, the preset ignores screenshot assertions and writes nothing. In `pnpm e2e`, a missing baseline fails the test.
- **Updating:** run `pnpm e2e:update`, which rewrites a baseline only when its bytes change. Review every changed PNG in the pull request.
- **Checking reproducibility:** on a clean checkout, run `pnpm e2e:update`. `git status` must show no changed PNG.
- **Platform:** every machine uses `linux/amd64`, matching the GitHub runners. On Apple Silicon, Docker emulates it.
  - If shots come out blank or different, report it with the PNGs.
  - `E2E_DOCKER_PLATFORM=linux/arm64` is for local debugging only. `pnpm e2e:update` refuses to run with it.
- **Baselines from CI (fallback):** if a laptop and the runner disagree, the runner's output is the reference.
  1. In GitHub, open **Actions → e2e → Run workflow**, pick the branch, tick **Rewrite screenshot baselines…**, and run it.
  2. Download the result: `gh run download <run id> --name screenshot-baselines --dir /tmp/baselines`. It holds `<app>/e2e/__screenshots__/…`, without the `apps/` prefix.
  3. Copy it over the repository's `apps/` folder (`cp -R /tmp/baselines/. apps/`), review every changed PNG and commit. The workflow never pushes.
- **Upgrading Playwright:** bump the catalog version and `image.ts` (tag and digest) together. `image.test.ts` fails if they differ. Then run `pnpm e2e:update`.
- **Keep baselines few:** one full-page shot per page type, locale and size. Text renders in the self-hosted font pair (P1-03); wait for `document.fonts.ready` after navigation and after any interaction that shows new text, because faces load only when used.

## Database tests

Start the local stack with `pnpm db:start`, then run:

- `pnpm db:test` (pgTAP);
- `pnpm db:test:concurrency`;
- `pnpm db:test:e2e`;
- `pnpm db:test:data` (the `@alahillah/data` repositories as real signed-in owners, and the module registry's request transitions against the database);
- `pnpm db:test:api` (the api Worker's forms and cron against the database with Turnstile and GitHub faked, and the real bundle in workerd);
- `pnpm db:lint`;
- `pnpm db:advisors`.

They expect the untouched seed, so run `pnpm db:reset` after any manual change. See [supabase/README.md](../supabase/README.md) and `.claude/rules/database.md` for what each table's tests must cover.

## CI

| Check      | Workflow       | What it runs                                                                                                          |
| ---------- | -------------- | --------------------------------------------------------------------------------------------------------------------- |
| `validate` | `validate.yml` | `pnpm verify` (format, lint, secrets scan, typecheck, unit tests), then a portal build with a bundle secrets scan     |
| `e2e`      | `e2e.yml`      | `pnpm e2e`                                                                                                            |
| `db-tests` | `db-tests.yml` | A slim local Supabase stack, then the database commands above (TAP output in the step log, container logs on failure) |

- `e2e` and `db-tests` run on every pull request. Their steps are skipped unless the pull request touches what they test (`scripts/ci/affected.sh`), and a skipped check counts as passed. A push to `main` runs everything.
  - The gates are allow-lists in the workflows. `packages/config/ci/gates.test.ts` fails when a workspace gains an `e2e` script the gate doesn't cover; extend the pattern in the same pull request.
  - Renames count as a change to both the old and the new path, and any checkout that isn't the pull request's merge commit runs everything.
- Checks are never `continue-on-error`.
- Until the launch gate (ADR-0011), "required" is a convention: nobody merges on red.

## Flaky tests

- Never retry silently. `retries` stays 0, and never raise timeouts or loosen an assertion to hide flakiness.
- Fix a flaky test in the pull request that found it. If that isn't possible, quarantine it:
  - open an issue labelled `flaky`;
  - add `test.fixme(true, "Quarantined: <issue URL>")` as the test's first line, so it shows as skipped in every report;
  - fix it within a week, or delete it in its own reviewed pull request.
