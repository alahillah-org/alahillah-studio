# GitHub Actions workflows

| Workflow                                                                                                                                                                                                             | Status     | Built by prompt |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| `validate.yml`: format, lint, secrets scan, typecheck, unit tests, portal build with a bundle secrets scan, on every PR and on `main`                                                                                | ✅ Active  | Setup, P1-01    |
| `e2e.yml`: browser tests in EN and AR against the pinned Playwright image (`pnpm e2e`); steps skipped when no covered path changed. Job `lighthouse` (not required): mobile Lighthouse on the renderer's sample site | ✅ Active  | P1-01, P1-10    |
| `db-tests.yml`: slim local Supabase stack, pgTAP, concurrency, HTTP tests, plpgsql_check, advisors; steps skipped when no database path changed                                                                      | ✅ Active  | P1-01           |
| `migrate.yml`: apply Supabase migrations to dev after `db-tests` passes on `main`; production by hand, fails closed until the launch gate (`docs/runbooks/database.md`)                                              | ✅ Active  | P1-04           |
| `spike-release.yml`, `spike-rollback.yml`, `spike-deploy-router.yml`: P0-03 spike (dev account only), replaced by P1-11/P1-12                                                                                        | 🟨 Spike   | P0-03           |
| `spike-demo-gate.yml`: P0-04 spike, puts the demo password on the P0-03 test hostname (or removes it) and checks a real unlock against the Workers CPU limit                                                         | 🟨 Spike   | P0-04           |
| `catalog-update.yml`: P0-05 spike, rebuilds the live design commit with the latest catalog; started by the api Worker cron (GitHub App)                                                                              | 🟨 Spike   | P0-05           |
| `spike-dev-db.yml`: P0-05 spike, seed the P0-05 test site on the dev Supabase project                                                                                                                                | 🟨 Spike   | P0-05           |
| `deploy-api.yml`: deploy the api Worker to dev after `validate` passes on `main`; production by hand, fails closed until the launch gate (`docs/runbooks/workers.md`)                                                | ✅ Active  | P1-05           |
| `demo.yml`: build a demo release for changed sites on branch pushes                                                                                                                                                  | ⬜ Planned | P1-11           |
| `publish.yml`: build production, screenshot check, switch the live pointer                                                                                                                                           | ⬜ Planned | P1-11           |
| `rollback.yml`: switch the live pointer to an earlier release                                                                                                                                                        | ⬜ Planned | P1-11           |
| `catalog-update.yml` (real): same design version, per-site concurrency, build and publish jobs split                                                                                                                 | ⬜ Planned | P1-11           |
| `regression.yml`: visual regression of live sites on engine changes                                                                                                                                                  | ⬜ Planned | P1-16, P2-07    |
| `rebuild.yml`: security rebuild of live sites with a screenshot gate                                                                                                                                                 | ⬜ Planned | P2-07           |
| `backup.yml`: nightly database dump to R2                                                                                                                                                                            | ⬜ Planned | P1-16           |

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
- A new workflow can be dispatched on a branch only after a temporary `pull_request` trigger has registered it (P0-03). Remove those triggers before merging (P0-05 did; registered workflows stay dispatchable).
