# GitHub Actions workflows

| Workflow                                                                                                                                                                                                                        | Status     | Built by prompt |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| `validate.yml`: format, lint, secrets scan, typecheck, unit tests, portal build with a bundle secrets scan, on every PR and on `main`                                                                                           | ✅ Active  | Setup, P1-01    |
| `e2e.yml`: browser tests in EN and AR against the pinned Playwright image (`pnpm e2e`); steps skipped when no covered path changed. Job `lighthouse` (not required): mobile Lighthouse on the renderer's sample site            | ✅ Active  | P1-01, P1-10    |
| `db-tests.yml`: slim local Supabase stack, pgTAP, concurrency, HTTP tests, plpgsql_check, advisors; steps skipped when no database path changed                                                                                 | ✅ Active  | P1-01           |
| `market-db-tests.yml`: the marketplace's slim local Supabase stack (`supabase-market/`), pgTAP and security advisors; steps skipped when no marketplace database path changed. Not yet a required check                         | ✅ Active  | M1-01           |
| `migrate.yml`: apply Supabase migrations to dev after `db-tests` passes on `main`; production by hand, fails closed until the launch gate (`docs/runbooks/database.md`)                                                         | ✅ Active  | P1-04           |
| `spike-demo-gate.yml`: P0-04 spike, puts the demo password on the P0-03 test hostname (or removes it) and checks a real unlock against the Workers CPU limit                                                                    | 🟨 Spike   | P0-04           |
| `spike-dev-db.yml`: P0-05 spike, seed the P0-05 test site on the dev Supabase project                                                                                                                                           | 🟨 Spike   | P0-05           |
| `deploy-api.yml`: deploy the api Worker to dev after `validate` passes on `main`; production by hand, fails closed until the launch gate (`docs/runbooks/workers.md`)                                                           | ✅ Active  | P1-05           |
| `deploy-router.yml`: deploy the router Worker to dev after `validate` passes on `main`; production by hand, fails closed until the launch gate (`docs/runbooks/workers.md` section 9). Replaces the P0-03 `spike-deploy-router` | ✅ Active  | P1-12           |
| `router-health.yml`: hourly error-rate check of the router Workers (GraphQL Analytics); fails above 2 % failed invocations; skips a deployment without its token                                                                | ✅ Active  | P1-12           |
| `demo.yml`: on a branch push that changes `sites/**`, builds a demo of each changed site (dev account), serves `<slug>.a-hillah.com` for 14 days and comments the link on the pull request                                      | ✅ Active  | P1-11           |
| `publish.yml`: by hand from `main` (site, approval note, target): validate, build, screenshots vs the latest demo, domains, switch, byte check, record, tag `site/<slug>/v<N>`. `production` fails closed until the launch gate | ✅ Active  | P1-11           |
| `rollback.yml`: by hand from `main`: switch back to an earlier release (default: the one before live), byte check against its marker, record                                                                                    | ✅ Active  | P1-11           |
| `catalog-update.yml`: started by the api Worker (GitHub App) or by hand: rebuilds the live design commit with the latest catalog; on failure the live release stays and the site shows `failed`                                 | ✅ Active  | P1-11           |
| `regression.yml`: visual regression of live sites on engine changes                                                                                                                                                             | ⬜ Planned | P1-16, P2-07    |
| `rebuild.yml`: security rebuild of live sites with a screenshot gate                                                                                                                                                            | ⬜ Planned | P2-07           |
| `backup.yml`: nightly database dump to R2                                                                                                                                                                                       | ⬜ Planned | P1-16           |

Rules:

- Use actions from trusted publishers only. Workflows that hold deploy or publish credentials pin each action to a full commit SHA with a version comment (`uses: actions/checkout@<sha> # v7.0.1`); others may pin a major version.
- Pass `inputs.*` to scripts through `env:` and validate them; never interpolate `${{ inputs.* }}` inside `run:`.
- Give each secret only to the step that needs it.
- Use least-privilege `permissions`.
- Never filter a workflow that reports a required check (`validate`, `e2e`, `db-tests`) with `on.*.paths`: a skipped workflow leaves the check pending forever. Gate the steps with `scripts/ci/affected.sh` instead (P1-01).
- Never use `continue-on-error` on a required check.
- Never run untrusted code with secrets (`pull_request_target`).
- Use `defaults: run: shell: bash` (`-eo pipefail`) wherever a step pipes a command into `tee`; the default shell hides the failure.
- Workflows that hold secrets check the actor by user id: people only, except `catalog-update`, which also accepts the dispatch App's bot (ADR-0013).
- A new workflow can be dispatched on a branch only after a temporary `pull_request` trigger has registered it (P0-03). Remove those triggers before merging (P0-05 did; registered workflows stay dispatchable). The release workflows refuse any ref but `main` anyway.
- Release workflows split each release into `prepare` (secrets, trusted tooling), `build` (no secret, no token; `.github/actions/build-site`) and `publish` (switch and record), and share the concurrency group `site-<slug>` with `queue: max` (ADR-0016).
