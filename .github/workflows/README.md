# GitHub Actions workflows

| Workflow                                                                               | Status     | Built by prompt |
| -------------------------------------------------------------------------------------- | ---------- | --------------- |
| `validate.yml`: format, lint, secrets scan, typecheck, tests on every PR and on `main` | ✅ Active  | Setup           |
| `demo.yml`: build a demo release for changed sites on branch pushes                    | ⬜ Planned | P0-03, P1-11    |
| `publish.yml`: build production, screenshot check, switch the live pointer             | ⬜ Planned | P1-11           |
| `rollback.yml`: switch the live pointer to an earlier release                          | ⬜ Planned | P1-11           |
| `catalog-update.yml`: rebuild after owner catalog changes (same design version)        | ⬜ Planned | P0-05, P1-11    |
| `migrate.yml`: apply Supabase migrations on merge to `main`                            | ⬜ Planned | P1-04           |
| `regression.yml`: visual regression of live sites on engine changes                    | ⬜ Planned | P1-16, P2-07    |
| `rebuild.yml`: security rebuild of live sites with a screenshot gate                   | ⬜ Planned | P2-07           |
| `backup.yml`: nightly database dump to R2                                              | ⬜ Planned | P1-16           |

Rules:

- Pin third-party actions to a major version from trusted publishers.
- Use least-privilege `permissions`.
- Never run untrusted code with secrets (`pull_request_target`).
