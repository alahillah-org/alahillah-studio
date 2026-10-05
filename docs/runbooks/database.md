# Database runbook

Status: **from P1-04** (2026-10-05). Evidence: [P1-04 research note](../research/2026-10-05-P1-04-supabase-schema.md) (sections 2 and 3), [P0-02](../research/2026-09-30-P0-02-supabase-security.md) section 9 (conventions). Local commands: [supabase/README.md](../../supabase/README.md). Secret names: [secrets-inventory.md](secrets-inventory.md).

Rules:

- **Migrations are append-only** (CLAUDE.md rule 6). A change is a new file in `supabase/migrations/`, with its RLS policies, grants and pgTAP tests in the same pull request.
- **Hosted projects get migrations only from the `migrate` workflow.** Never from a laptop: no `supabase link`, no `supabase db push` and no hosted database password on a developer machine.
- **Never seed a hosted project.** `seed.sql` creates local-only fake users and an agency staff profile. `db push` applies it only with `--include-seed`, which the workflow never passes.
- **Never weaken RLS or a grant to make a migration apply.** Fix the migration.

## 1. Writing a migration

1. Draft the SQL in a scratch folder and test it against the local stack (`pnpm db:start`, then apply it with `psql` in the database container), with its pgTAP tests in `supabase/tests/database/`.
2. Create the migration once it passes: `pnpm exec supabase migration new <snake_case_name> < draft.sql`. Write `\uXXXX` escapes in `E'…'` strings for any invisible or bidi character, never the raw character. Claude's tools turn a typed `\uXXXX` into the character itself (even inside a shell heredoc), so scan the draft for raw characters before creating the migration (for example, a short Python check for Unicode categories Cf, Cc, Zl, Zp and non-ASCII Zs).
3. `pnpm db:reset`, then `pnpm db:test`, `pnpm db:test:concurrency`, `pnpm db:test:e2e`, `pnpm db:test:data`, `pnpm db:lint` and `pnpm db:advisors`. `pnpm db:types` regenerates `packages/data/src/database.types.ts`.
4. Open the pull request. The `db-tests` check runs the same commands on a slim stack.

## 2. How migrations reach the hosted projects

`.github/workflows/migrate.yml` runs `supabase db push --db-url postgresql://postgres.<ref>@<session pooler host>:5432/postgres --skip-vault`, with the database password in `PGPASSWORD`.

- **No access token and no `supabase link`.** `link` reads the project's secret key, and `--db-url` needs neither.
- **Session pooler (port 5432).** GitHub runners have no IPv6 for the direct host, and transaction mode (6543) can't run migrations.
- **A dry run comes first.** `--dry-run` connects and checks the history without writing. It fails on drift: a version on the server that isn't in git, or a new file older than the last applied one.
- **One transaction per file.** A failure stops the run. Files already applied stay applied. Fix forward with a new migration.

| Project                       | When                                                                                | Who                                                | Credentials                                                                                                             |
| ----------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| dev (`alahillah-dev`)         | After `db-tests` passes on a push to `main` (applies whatever is pending); manually | Anyone who merges; manual runs: the two developers | Secret `SUPABASE_DEV_DB_PASSWORD`, variable `SUPABASE_DEV_POOLER_HOST`                                                  |
| production (`alahillah-prod`) | Manually only, from `main`, with the confirmation `migrate alahillah-prod`          | The two developers (checked by GitHub account id)  | Secret `SUPABASE_DB_PASSWORD`, variable `SUPABASE_POOLER_HOST`. **None exists until the launch gate**, so the job fails |

- **Dev waits for `db-tests`.** GitHub Free has no required checks (ADR-0011), so a pull request can be merged while `db-tests` fails or still runs. The dev job starts from `db-tests` finishing on `main` (`workflow_run`), runs only when it passed, checks with GitHub that the tested commit is on `main`, and applies that commit. It runs after every such push, and `db push` applies whatever is pending, so a migration held back by a red `db-tests` reaches dev with the next green push to `main` (or a manual run). A run with nothing pending changes nothing.
- **Serialised.** Dev shares the `supabase-dev` group with `spike-dev-db`; production has `supabase-production`. A running migration is never cancelled. GitHub keeps only **one waiting run** per group: when another run queues, the older waiting one is cancelled. **If a `migrate` run shows as cancelled, run it by hand** (below) once the group is free.

### Run it by hand

1. GitHub → **Actions** → **migrate** → **Run workflow**. Branch: `main`.
2. **Which project**: `dev` or `production`.
3. **Only list what would be applied**: leave it ticked for a first look. Untick it to apply.
4. **production only**: type `migrate alahillah-prod` in the confirmation box.
5. Read the step **Check what would be applied**: it lists the pending migration files. **Apply** runs only when the box was unticked.

Or from a terminal (a GitHub CLI login with write access):

```bash
gh workflow run migrate.yml --ref main -f target=dev -f dry_run=true
```

### When a run fails

- **"Remote migration versions not found in local migrations directory"**: the server has a migration that `main` doesn't. Someone applied one outside this workflow, or a branch's migration was applied. Don't delete the history row. Find the file, merge it to `main` (or write a new migration that undoes it), then run again.
- **"Found local migration files to be inserted before the last migration on remote database"**: a new file has an older timestamp than the last applied one, usually after a long-lived branch. Create the migration again with a new timestamp in the pull request. Never use `--include-all` on production.
- **A migration fails while running** (constraint, lock timeout): earlier files in the same run are applied, and the failing file is rolled back. Fix forward with a new migration. Never edit the failed file once it is on `main`.
- **Password or pooler errors**: rotate or re-copy the value ([environments.md](environments.md) section 8). The pooler host is in the dashboard's **Connect** dialog, under **Session pooler**.

## 3. Production before and after the launch gate

Until the launch gate (ADR-0011), the production database holds no data, and GitHub may hold no production secret. The `production` job therefore fails at **Check the production credentials** by design. GitHub Free also has no environments, and so no approval step, for a private repository. Even on GitHub Team, required reviewers per run need Enterprise for private repositories.

At the launch gate, in this order:

1. Upgrade to GitHub Team and create the `production` environment: **Settings** → **Environments** → **New environment** → `production` → **Deployment branches and tags** → **Selected branches** → add `main`.
2. In that environment, add the secret `SUPABASE_DB_PASSWORD` (the production database password, from the vault) and the variable `SUPABASE_POOLER_HOST`.
3. In `migrate.yml`, add `environment: production` to the `production` job, where the comment says. Merge it through a pull request.
4. Run the workflow with `production` and a dry run. Check that it lists every migration in `supabase/migrations/`, then run it again unticked.
5. Record the run in [environments.md](environments.md) section 7.

Protection after the gate is the pull request review on `main`, the deployment branch rule, the actor check and the typed confirmation. The ADR written at the gate accepts that there is no second approval per run.

## 4. Data model notes for operators

- **Request numbers** come from `private.request_counters`, per company, type and test flag. Test submissions (demos) have their own sequence, so a company's first real request is number 1. Never reset or edit a counter by hand.
- **Demo sites take only test submissions.** While `sites.mode` is `demo`, `submit_request` stores every request with `is_test = true`, whatever the api Worker passes. The first production publish switches the mode (P1-11).
- **Status changes** go through `set_request_status` only. It validates the module registry's transitions (`private.request_status_transitions`) and writes the `request_events` row. To change the allowed transitions, change `@alahillah/modules` and add a migration that updates the table. `pnpm db:test:data` fails until both agree.
- **Removed catalog items** (`deleted_at`) are deleted by `purge_deleted_catalog_items()` after 30 days. Storage refuses SQL deletes, so every deleted `photos` row (the purge, or agency staff) leaves its key in `private.photo_file_deletions`. The purge returns the waiting keys (up to 1,000), the api Worker deletes the files through the Storage API and calls `confirm_photo_files_deleted(keys)`. A key leaves the queue only when its file is really gone and no `photos` row uses it again, so a failed run gets the same keys the next day.
- **Notifications** queue in `private.notification_outbox` inside `submit_request`. A test submission's row never holds an address: the sender (P1-13) sends it to the agency test inbox. Owners are alerted only at a confirmed address (they signed in once, or staff created them confirmed) and not while banned. A real request with no such owner queues nothing: check the owner's account if a company says it gets no alerts.
- **Agency staff can't hold company memberships.** A trigger refuses both directions. To move a person from staff to a company (or back), remove the old row first.
- **Website forms** (P1-05) reach the database only through the api Worker: `form_site(hostname | slug)` finds the site of a form's Origin (active companies only), and `submit_request` refuses a form whose module is off on the site (`sites.modules`: a quote needs `quotes`). `sites.turnstile_group` names the Turnstile widget a site's forms use; it is written with the secret key (P1-11 copies it from `site.json`). A production site without it takes no forms: the Worker answers 503 and logs `forms_not_configured`.
- **Test submissions are deleted after 7 days** by `purge_test_requests()` (the api Worker's daily job), with their events and outbox rows. Real requests are never deleted by age here (the PDPL retention purge is P2-06).
- **Catalog-update builds are capped** at 20 per site in 24 hours (`claim_due_catalog_updates` counts claims in `sites.builds_in_window`; a passing dispatch failure gives its place back). A capped site stays pending and is built when its window ends. `sites.consecutive_build_failures` counts failed builds in a row (a trigger on `last_build_status`; a success resets it). `catalog_update_alerts(3)` lists sites failing 3 times in a row or held back by the cap; the Worker logs each as `alert_catalog_update` once a day ([workers.md](workers.md) section 6).
