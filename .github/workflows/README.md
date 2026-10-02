# GitHub Actions workflows

| Workflow                                                                                                                                                     | Status     | Built by prompt |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | --------------- |
| `validate.yml`: format, lint, secrets scan, typecheck, tests on every PR and on `main`                                                                       | ✅ Active  | Setup           |
| `spike-release.yml`, `spike-rollback.yml`, `spike-deploy-router.yml`: P0-03 spike (dev account only), replaced by P1-11/P1-12                                | 🟨 Spike   | P0-03           |
| `spike-demo-gate.yml`: P0-04 spike, puts the demo password on the P0-03 test hostname (or removes it) and checks a real unlock against the Workers CPU limit | 🟨 Spike   | P0-04           |
| `demo.yml`: build a demo release for changed sites on branch pushes                                                                                          | ⬜ Planned | P1-11           |
| `publish.yml`: build production, screenshot check, switch the live pointer                                                                                   | ⬜ Planned | P1-11           |
| `rollback.yml`: switch the live pointer to an earlier release                                                                                                | ⬜ Planned | P1-11           |
| `catalog-update.yml`: rebuild after owner catalog changes (same design version)                                                                              | ⬜ Planned | P0-05, P1-11    |
| `migrate.yml`: apply Supabase migrations on merge to `main`                                                                                                  | ⬜ Planned | P1-04           |
| `regression.yml`: visual regression of live sites on engine changes                                                                                          | ⬜ Planned | P1-16, P2-07    |
| `rebuild.yml`: security rebuild of live sites with a screenshot gate                                                                                         | ⬜ Planned | P2-07           |
| `backup.yml`: nightly database dump to R2                                                                                                                    | ⬜ Planned | P1-16           |

Rules:

- Use actions from trusted publishers only. Workflows that hold deploy or publish credentials pin each action to a full commit SHA with a version comment (`uses: actions/checkout@<sha> # v7.0.1`); others may pin a major version.
- Pass `inputs.*` to scripts through `env:` and validate them; never interpolate `${{ inputs.* }}` inside `run:`.
- Give each secret only to the step that needs it.
- Use least-privilege `permissions`.
- Never run untrusted code with secrets (`pull_request_target`).
