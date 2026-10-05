# P1-04: Supabase schema (Phase 1) and the data package

Date: 2026-10-05 · Prompt: [P1-04](../prompts/phase-1/P1-04-supabase-schema.md) · Installed: Supabase CLI 2.118.0 (local Postgres 17.6.1.171, pgTAP 1.3.3, plpgsql_check 2.8), `@supabase/supabase-js` 2.117.2, zod 4.6.5, vite 8.3.1, next 16.3.7, wrangler 4.143.0, vitest 5.0.2, TypeScript 6.0.3, Node 24.21.0.

Method: two researcher passes (migrations in CI and GitHub environments; supabase-js and the bundling guard) plus experiments on the local stack. Source tags: **[CLI]** `supabase/cli` source at tag v2.118.0 (`apps/cli/src/**`); **[GH]** `github/docs` source; **[SJS]** installed `node_modules/.pnpm/@supabase+supabase-js@2.117.2/…`; **[local]** run on the local stack inside a rolled-back transaction; **[exp]** a scratch build experiment outside the repo. Nothing remote was contacted and no secret was read.

## Summary

- **The P0-02 conventions still hold** on CLI 2.118.0. 2.119.0 is out (2026-09-30) but changes the local images (Postgres 17.11, PostgREST v16.4); bump it in its own change with a fresh `db-tests` run, not here.
- **`db push --db-url` with `PGPASSWORD` stays the migration path**: no access token, no `supabase link` (which reads the project's secret key), seed never applied unless `--include-seed`, `--dry-run` connects and fails on drift. Session pooler (5432), not transaction mode.
- **GitHub Free can't give the prod job an approval.** Environments can't be created or protected in a private repository on Free, and required reviewers need Enterprise for private repositories even on Team (ADR-0011). Declaring `environment: production` before the launch gate would auto-create an unprotected environment. The prod job ships dispatch-only and fails closed (section 3).
- **Check constraints run their functions as the writing role**, so validation helpers in `private` need `EXECUTE` for `authenticated` and `service_role`, and `service_role` needs `USAGE` on `private` **[local]**.
- **Statement-level triggers with transition tables** give one activity entry per reorder and one catalog-version bump per statement. Postgres allows one event per trigger and no column list when transition tables are used **[local]**.
- **The server entry is guarded by package export conditions**, ordered `workerd`, `worker`, `browser`, `default`: Vite and Next client bundles get a stub that throws, Workers and Node get the real module **[exp]**. A Vite build test and an ESLint rule prove it.

## 1. Conventions recheck (P0-02 note §9, P0-06)

- CLI: `supabase` 2.118.0 is still within one release of `latest` (2.119.0, 2026-09-30T21:36Z); no security advisories (`gh api repos/supabase/cli/security-advisories` → `[]`). The 2.119.0 `db push` diff is local-stack detection and prompt handling only; `--yes` is unaffected **[CLI]** (`git diff v2.118.0 v2.119.0`). **Keep the pin.**
- Every convention in P0-02 §9 was re-applied and re-checked on the local stack: default-privilege lockdown, per-function `revoke execute`, the set-returning membership helper, aal2 staff, text comparison of storage folders, `insert … on conflict … returning` counters.
- Local DB: Postgres 17.6, ICU provider, `en_US.UTF-8` **[local]**. Regex classes such as `\s` match Unicode spaces there, but that depends on the locale, so the text rules use explicit code points (section 6).

## 2. Migrations in CI: `supabase db push`

Facts for CLI 2.118.0 **[CLI]**:

- Targets `--db-url`, `--linked` and `--local` are mutually exclusive; **no flag means `--linked`** (`push.handler.ts:53-54`). Always pass `--db-url`.
- A URL without a password falls back to `PGPASSWORD`, then `.pgpass` (`db-config.parse.ts:248-268`). `SUPABASE_DB_PASSWORD` applies only to the linked path.
- `--db-url` never touches the Management API (`db-config.layer.ts:516-518`), so no access token is needed.
- **Seed is never applied by default**: gated on `includeSeed` (`db-push-core.ts:163`). `--include-roles` is also off by default.
- `--skip-vault` is off by default, so `[db.vault]` secrets in `config.toml` would be upserted. Ours is commented out; pass `--skip-vault` anyway.
- History: one `insert into supabase_migrations.schema_migrations(version, name, statements)` per file.
- Drift: a remote version missing locally fails ("Remote migration versions not found…"); a local file older than the last applied one fails unless `--include-all` (`db-push-core.ts:145-156`). Both exit 1.
- `--dry-run` connects, reads the ledger and runs the same reconcile, so drift fails a dry run too; it writes nothing.
- Each file runs as one implicit transaction with its history insert, except `create index concurrently` and similar, files with their own `begin`/`commit`, or `-- pg-delta: transaction=false`. A failed file doesn't roll back earlier ones (`migration-apply.ts:388-398`).
- Pooler: migrations need the **session pooler on 5432** (direct connection is IPv6-only from GitHub runners). Transaction mode (6543) supports no session state or prepared statements (Supabase docs source `guides/database/connecting-to-postgres.mdx`); the CLI rewrites saved `:6543` URLs to `:5432` itself (`link-services-core.ts:121-125`). P0-05 confirmed 5432 from a runner.
- Whether `db push` takes a lock against two concurrent runs is **unverified**; serialise with a `concurrency` group.
- Supabase's own guide (`guides/deployment/managing-environments`) uses `supabase/setup-cli`, an access token and `supabase link`, and says the token needs "API Keys" and "API Key Secrets" read. Confirmed: `link` always calls `GET /v1/projects/{ref}/api-keys?reveal=true` (`commands/link/SIDE_EFFECTS.md:84`). Our route needs only the database password, so the access token is never created. `setup-cli` is unnecessary (`pnpm exec supabase` is pinned).

## 3. GitHub environments on Free (private repository)

- "Users with GitHub Free plans can only configure environments for public repositories." "Creation of an environment in a private repository is available to organizations with GitHub Team and users with GitHub Pro." **[GH]** `content/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments.md:31-48`. Required reviewers and wait timers are public-repository only on Free, Pro and Team (`data/reusables/gated-features/environments.md`).
- "Running a workflow that references an environment that does not exist will create an environment with the referenced name … the newly created environment will not have any protection rules or secrets configured" (same file, line 95). What a job declaring it does on Free-private is undocumented (**unverified**); either way it protects nothing before the launch gate.
- **Conflict with the prompt.** The prompt asks for prod "with the `production` environment approval". ADR-0011 rules that out before the gate, and on Team for a private repository an approval per run isn't available either. **Approved by Muhammad Basith (2026-10-05):** the prod job is `workflow_dispatch` only, `main` only, limited to the two developers (the `spike-dev-db` actor check), needs a typed confirmation, and **fails while no production database password exists in GitHub** (ADR-0011 forbids storing one before the gate). At the gate, add `environment: production` (deployment branch `main`, the secret stored there). The runbook records this.
- `secrets` isn't allowed in `jobs.<id>.if` (allowed: `github`, `needs`, `vars`, `inputs`), so the empty-secret check is a shell step **[GH]** `contexts.md:100`.
- Concurrency: one running and one pending run per group, and a newly queued run cancels the older pending one; `cancel-in-progress: false` never kills a running migration. Reusing `supabase-dev` serialises it with `spike-dev-db`.
- **Dev waits for `db-tests` (code review, 2026-10-05).** GitHub Free has no required checks, so a pull request can merge with `db-tests` red or still running, and a `push` trigger would push its migrations at once. The dev job uses `workflow_run` on `db-tests`, `types: [completed]`, `branches: [main]`. Facts **[GH]** (https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_run): it "will only trigger a workflow run if the workflow file exists on the default branch"; `GITHUB_SHA` is the "last commit on default branch", so the job checks out `github.event.workflow_run.head_sha` (the tested commit); `branches` filters the branch the triggering workflow ran on; the triggered run "is able to access secrets and write tokens", so the job also requires `workflow_run.path == '.github/workflows/db-tests.yml'`, `event == 'push'`, `conclusion == 'success'`, `head_branch == 'main'` and `head_repository.full_name == github.repository` (fields confirmed on a real `db-tests` run: `gh api repos/{owner}/{repo}/actions/workflows/db-tests.yml/runs`). `head_branch` is only a name (a tag can be called `main`), so before any of the commit's code runs, a step asks `GET /repos/{repo}/compare/{sha}...main`: `ahead` or `identical` means `main` contains it (confirmed on this repository: an ancestor gives `ahead`, a branch-only commit `diverged`) (security re-review). `workflow_run` has no `paths` filter, and a diff gate could strand a migration held back by a red `db-tests` (code re-review), so the job runs after every green push to `main` and lets `db push` apply whatever is pending (about a minute per push).
- Action SHAs confirmed with `gh api …/git/matching-refs/tags/…`: `actions/checkout` v7.0.1 `3d3c42e5aac5ba805825da76410c181273ba90b1`, `pnpm/action-setup` v6.1.0 `ea17c68df8912ef543352723c149a84f56e3d413`, `actions/setup-node` v7.0.0 `820762786026740c76f36085b0efc47a31fe5020` (the pins `spike-dev-db.yml` already uses). A workflow holding a database password pins by SHA.

## 4. `@supabase/supabase-js` clients and types

- `@supabase/supabase-js` 2.117.2 is `latest` (2026-09-25, MIT); `@supabase/ssr` is 0.12.7 (2026-09-08, MIT, peers supabase-js `^2.114.0`). No applicable advisories; `pnpm audit --prod` clean. **No bump, no new dependency.**
- Our generated `database.types.ts` exports `Database`, `Tables`, `TablesInsert`, `TablesUpdate`, `Enums`, `CompositeTypes`, `Constants`, and has no `__InternalSupabase` field, so supabase-js assumes PostgREST 12 at type level (only 13+ features such as `maxAffected` are off) **[SJS]** `dist/index.d.mts:441-452`. `createClient<Database>()` types `.from().select()` (with embeds) and `.rpc()` args and results; wrong names are type errors **[exp]**.
- With `exactOptionalPropertyTypes`, optional RPC args reject `undefined` and `null`: omit the key.
- Generated `Insert`/`Update` types list columns the column grants refuse, and CHECK value sets are plain `string`. The package exposes narrower input types (P0-02 §9 rule 15) and checks value sets with tests shared with pgTAP.
- Defaults: `autoRefreshToken`, `persistSession`, `detectSessionInUrl` all true **[SJS]** `src/lib/constants.ts:40-45`. Browser client: publishable key, persisted session, no URL detection (as the portal spike). Server client: no session, no refresh (refresh starts a `setInterval` ticker, `auth-js GoTrueClient.ts:5315-5330`), no URL detection, explicit non-browser `User-Agent`.
- supabase-js does **not** block secret keys in browsers; it sends the key as `apikey` and, without a session, as `Authorization: Bearer` (`src/lib/fetch.ts:80-90`). The gateway refuses secret keys from browser `User-Agent`s with 401 (https://supabase.com/docs/guides/api/api-keys). Our factories refuse the wrong key kind themselves.
- `@supabase/ssr` is only needed when server components, route handlers or server actions read the staff session from cookies; "If you don't need server-side access to the session … there's no reason to use `@supabase/ssr`" (`@supabase/ssr` 0.12.7 README). Recommendation for P1-07: client-only sessions unless a server page needs RLS data.
- `@supabase/ssr` also exports a `createServerClient`. The prompt's name is kept; ours lives at `@alahillah/data/server`.

## 5. Keeping the secret-key client out of browser bundles

Conditions each consumer resolves **[exp]**:

| Consumer                                   | Conditions                                                                        | Gets                                            |
| ------------------------------------------ | --------------------------------------------------------------------------------- | ----------------------------------------------- |
| Vite 8.3.1 client (build and dev)          | `module`, `browser`, `development\|production`, `import`, `default`               | stub (`vite/dist/node/chunks/node.js:660-681`)  |
| Vite SSR                                   | `module`, `node`, `development\|production` (no `browser`)                        | real                                            |
| Next.js 16.3.7 client (Turbopack, webpack) | `browser`                                                                         | stub (no real marker in `.next/static`)         |
| Next.js server layers                      | `react-server`/`node`                                                             | real                                            |
| wrangler 4.143.0                           | esbuild `["workerd", "worker", "browser"]` (`wrangler-dist/cli.js:184180-184187`) | real, **only if `workerd`/`worker` come first** |
| Vitest 5 (node), Node 24                   | `node`, `import`, `default`                                                       | real                                            |
| TypeScript 6 `moduleResolution: bundler`   | `types`, `import`, `default`                                                      | types of the real file                          |

- Key order in the package wins, not the order of the consumer's condition list: "key order is significant … earlier entries have higher priority" (https://nodejs.org/api/packages.html). With `{browser, workerd, default}` wrangler bundled the stub; with `{workerd, worker, browser, default}` the real module **[exp]**.
- The map: `"./server": { "workerd": "./src/server.ts", "worker": "./src/server.ts", "browser": "./src/server.browser.ts", "default": "./src/server.ts" }`. The stub only throws and imports nothing.
- The stub doesn't protect server-rendered code (Next SSR, `next build` of the site renderer), so two more layers: an ESLint `no-restricted-imports` pattern for `@alahillah/data/server` everywhere except `apps/api/**`, `scripts/**` and `packages/data/**` (first written for the three apps only; the code review widened it to the shared packages they import), plus `no-restricted-syntax` for `import()` and `require()`, which `no-restricted-imports` doesn't see (tested on ESLint 10.11). And `apps/site-renderer` doesn't declare `@alahillah/data` at all, so pnpm doesn't link it there.
- `server-only` (npm 0.0.1) throws outside Next's `react-server` condition, so it can't be used inside a package that Workers and Vitest import.
- Proof: a Vitest test runs `vite.build()` on a fixture three times: client conditions (must contain the stub's message and not the real module's marker), SSR (must contain the marker: positive control) and the Workers condition list (must contain the marker). About 1–2 s. A Next build check takes over 10 s and was run once by hand **[exp]**.

## 6. Text rules, Zod and Postgres checks

- **Check constraints need `EXECUTE`.** An insert as `authenticated` into a table whose check calls a `private` function without a grant failed with `permission denied for function` **[local]**. Grant the pure helpers to `authenticated` and `service_role`, and `usage on schema private` to `service_role`.
- Patterns with explicit code points (locale-independent):
  - blank: only `\t\n\v\f\r`, space, U+0085, U+00A0, U+1680, U+2000–U+200A, U+2028, U+2029, U+202F, U+205F, U+3000, U+FEFF;
  - control characters: U+0001–U+001F, U+007F–U+009F (multi-line text keeps `\t` and `\n`; `\r\n` is normalised to `\n`). Single-line text also refuses U+2028 and U+2029, which break a line like a newline (security review);
  - always refused: bidi embeddings, overrides and isolates U+202A–U+202E, U+2066–U+2069. `[[:cntrl:]]` doesn't cover them **[local]**;
  - refused in visitor single-line fields: U+200B–U+200F, U+2060–U+2064, U+FEFF, U+061C, U+180E.
- `\d` matches Arabic-Indic digits in Postgres regex **[local]**; phone patterns use `[0-9]`.
- Lengths: Postgres `length()` counts code points, JavaScript `.length` UTF-16 units. Zod checks code points (`[...s].length`) so both sides agree on emoji.
- Zod 4.6: `z.strictObject` (`unrecognized_keys`), `.exactOptional()` for `exactOptionalPropertyTypes`, `.trim()` runs before `.min()`. `z.email()` is stricter than the database regex, so the schemas copy the database patterns. `z.uuid()` rejects some seed ids; use `z.guid()`.

## 7. Triggers: activity log and pending changes

- Transition tables: "transition tables cannot be specified for triggers with more than one event" and "… with column lists" **[local]**. So each catalog table gets three statement-level triggers (insert, update, delete) sharing one function; plpgsql plans each query on first execution, so a branch that references a transition table the trigger doesn't have is never planned.
- A statement-level trigger fires even when the statement touched no rows **[local]**; the function returns early when nothing changed.
- Change detection compares `to_jsonb(old) - 'updated_at'` with the new row (the P0-05 rule), joined on `id`, which nobody can update.
- Foreign-key actions (`on delete set null (photo_id)`) run as statements and fire the referencing table's statement triggers **[local]**: purging a photo still used by a service logs a `system` update of that service and marks its site pending.
- Composite foreign keys with `on delete set null (column)` (Postgres 15+) clear only the reference, never `company_id` **[local]**.
- Performance on the local stack, 2,000 services in one company **[local]**: a 500-row reorder in one statement took 192 ms (one `reorder` entry, one site update) against 252 ms with the P0-05 row trigger; 200 single-row edits took 308 ms (1.5 ms each, with activity rows) against 206 ms. Owners edit a few rows at a time, so both are negligible.
- `now()` is the transaction start time, so the version counter (not timestamps) stays the authority for "pending" (P0-05 §5).

## 8. Decisions taken for this prompt (2026-10-05, Muhammad Basith)

| Question                                  | Decision                                                                                                                                                          |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Request statuses (plan §20.4 vs registry) | Follow `@alahillah/modules`: `new → contacted \| cancelled`, `contacted → completed \| cancelled`. "closed" rows become "completed". Plan §20.4 and an ADR follow |
| Test request numbers (P0-02 follow-up)    | Separate counter: `is_test` is part of the counter key and of the unique number constraint                                                                        |
| Agency staff uploads to the photos bucket | Allowed now (aal2), same key rules as members                                                                                                                     |
| Prod migrations before the launch gate    | Dispatch-only, fails closed until a production password exists; `environment: production` added at the gate (section 3)                                           |
| Demo sites (security review M1)           | `submit_request` forces `is_test` for a site in `demo` mode: the caller can switch test mode on, never off (plan §19.3, §21)                                      |
| Owner alerts (security review L3)         | Only to confirmed, unbanned owner addresses; a real request with no such owner queues nothing                                                                     |
| Photo files (security review L2)          | Deleted photo rows queue their Storage key until the api Worker confirms the file is gone (`confirm_photo_files_deleted`)                                         |
| Branch                                    | `basith/p1-04` (the work was finished on `claude/review-complete-p1-04-7a1439`, rebased on `main` after P1-03)                                                    |

## 9. Results (2026-10-05, local stack, CLI 2.118.0; after the review fixes)

| Check                                                 | Command                                              | Result                                                                                                                                                                                                                                                                 |
| ----------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RLS matrix, functions, triggers, storage (AC 1, 3, 4) | `pnpm db:test`                                       | **25 files, 782 tests, all pass** (10 new files; 11 P0-02/P0-05 files updated, 4 unchanged), including company staff on every operation (`24-company-staff`)                                                                                                           |
| Gap-free numbering, test mode (AC 2)                  | `pnpm db:test:concurrency`                           | 50 concurrent calls give 1..50. 200 calls with ~30 % rolled back give 1..138. 200 mixed real and test calls give real 1..109 and test 1..91, with no test recipient queued. 0 failed transactions. A demo site's submission is always a test one (`08-submit-request`) |
| Real tokens over HTTP                                 | `pnpm db:test:e2e`                                   | **19 pass**, including `set_request_status` (owner 200, other owner `P0002`, secret key `42501`), `select *` on `sites` refused, and staff uploads at aal2 but not at aal1                                                                                             |
| Repositories as real owners                           | `pnpm db:test:data`                                  | **9 pass**; database transitions = registry transitions                                                                                                                                                                                                                |
| Data package unit tests and bundling guard (AC 6)     | `pnpm --filter @alahillah/data test`                 | **91 pass**                                                                                                                                                                                                                                                            |
| ESLint guard (AC 6)                                   | `packages/config/eslint/server-only.test.js`         | **12 pass** (apps, shared packages, `import()`, `require()`; allowed in `apps/api`, `scripts/`, `packages/data`)                                                                                                                                                       |
| Whole repository                                      | `pnpm verify`                                        | **24/24 tasks pass**                                                                                                                                                                                                                                                   |
| plpgsql_check                                         | `pnpm db:lint`                                       | No errors                                                                                                                                                                                                                                                              |
| Advisors                                              | `pnpm db:advisors`; `db advisors --type performance` | No issues (security and performance; P0-02's unindexed foreign keys are fixed)                                                                                                                                                                                         |
| Generated types                                       | `supabase gen types` vs `database.types.ts`          | Identical                                                                                                                                                                                                                                                              |
| No raw invisible characters                           | Unicode-category scan of the 80 changed files        | None                                                                                                                                                                                                                                                                   |

**Mutation checks** (temporary changes on the local database, reset afterwards):

- `service_categories_select using (true)` fails the lockdown check and 3 isolation tests.
- An extra transition `completed → new` fails the registry-mirror tests.
- An `activity_log` policy open to any signed-in user fails 4 isolation tests.
- A trigger marking every site pending fails 8 tests in `12-catalog-trigger`. The lockdown test also flags its unrevoked function.
- Review fixes, each undone on the local database: `submit_request` without the demo rule or the confirmed-address rule fails 5 tests in `08`; the guard without its lock fails `02`; dropping the photo deletion trigger fails 6 tests in `19`; the old `is_plain_text` fails the 2 separator tests in `21`; the Zod rule without U+2028/U+2029 fails 3 unit tests. The `set_request_status` lock order needs two sessions to observe and is covered by review only.

**Bundling guard mutations:**

- With `browser` placed before `workerd`, the Workers build test fails.
- Without the `browser` condition, the browser build test fails.

**Findings during the build:**

- Check helpers need `EXECUTE` and, for `service_role`, `USAGE` on `private` (section 6).
- A `before` guard trigger runs before RLS's `with check`. It would have told any signed-in user whether a user id is agency staff, so the staff/membership guard runs `after` the row is written, once RLS has allowed it.
- PostgREST fills missing columns with `null` in a multi-row insert, so give every row the same keys.
- SQL doesn't promise to stop at the first true `or`, and `array_position` fails on 2-D arrays, so the reorder checks are separate statements.
- **Tooling:** `\uXXXX` escapes typed through Claude's tools arrive as raw characters, in the file tools and in shell heredocs alike. A text-rules migration briefly contained invisible and bidi characters and was rewritten before any commit (approved by Muhammad Basith). The review-fix migration had the same problem: it was deleted and created again from an escaped draft before any commit or push (it had only ever been applied to the local stack). Test files are escaped too. The database runbook says to write escapes and to scan drafts for raw characters.

## 10. Reviews (2026-10-05)

`code-reviewer` and `security-reviewer` ran on the full diff. Neither found a Blocker, Critical or High issue; tenant isolation held in about 40 attack probes. Fixed in `20261005134809_p1_04_review_fixes.sql` and the package:

| Finding                                                                                             | Severity                  | Resolution                                                                                                                             |
| --------------------------------------------------------------------------------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `submit_request` ignored `sites.mode`: a demo site could number real requests and alert real owners | Security M1, code Major   | Forced test mode for demo sites; pgTAP                                                                                                 |
| `submitRequestInput` took `site_id` and `is_test` from the visitor's body                           | Security L6, code Major   | Strict `submitRequestBody` plus `submitRequestArgs(body, { siteId, isTest })`                                                          |
| Raw bidi and zero-width characters in TypeScript tests                                              | Security L5, code Major   | Escaped; whole-diff scan                                                                                                               |
| `set_request_status` locked before authorising                                                      | Security L1               | Authorisation in the `for update` query                                                                                                |
| Purge returned photo keys once (orphaned files on a Worker failure)                                 | Security L2               | `private.photo_file_deletions` queue, `confirm_photo_files_deleted`                                                                    |
| Alerts to unconfirmed owner addresses                                                               | Security L3               | Confirmed and unbanned only                                                                                                            |
| U+2028/U+2029 accepted in single-line text                                                          | Security L4               | Refused in SQL and Zod                                                                                                                 |
| Staff/membership guard race                                                                         | Security info             | Per-user advisory lock                                                                                                                 |
| Company staff thin in the matrix                                                                    | Code minor                | `24-company-staff.test.sql`                                                                                                            |
| `migrate` didn't wait for `db-tests`                                                                | Code minor                | `workflow_run` (section 3)                                                                                                             |
| Runbook said a newer run waits                                                                      | Code minor                | Corrected: one waiting run per group; re-run a cancelled one                                                                           |
| Stale workflows README                                                                              | Code minor                | Updated                                                                                                                                |
| ESLint guard missed shared packages                                                                 | Code minor, security info | Applies everywhere except `apps/api`, `scripts/`, `packages/data`                                                                      |
| No Zod for `photos`                                                                                 | Code minor                | `photoCreate`, `photoUpdate`, `photoPath`                                                                                              |
| Blank note threw; error docs                                                                        | Code nit                  | Blank note is no note; README names `ZodError`                                                                                         |
| Hostname GIN opclass can't serve `?\|`; outbox without a `company_id` index                         | Code nits                 | Default opclass; index added                                                                                                           |
| Wrong cross-references; plan §20.2 out of date                                                      | Code nits                 | Fixed, except the requests migration's header, which points to section 7 for the decisions (now section 8): migrations are append-only |

**Second pass (2026-10-05).** `security-reviewer`: **"Safe to merge"**, every fix confirmed on the local database (for example, owner B's `set_request_status` on a company A row that another session had locked returned in 6 ms without waiting). `code-reviewer`: ready. Their new findings, fixed:

| Finding                                                                                                             | Severity     | Resolution                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `workflow_run` trusted `head_branch`, a name (a tag can be called `main`)                                           | Security Low | The job checks with the compare API that `main` contains the commit, before any of its code runs, and requires `workflow_run.path` to be `db-tests.yml`     |
| The migration-change gate could strand a migration held back by a red `db-tests`                                    | Code Minor   | Gate removed: every green push to `main` runs `db push`, which applies whatever is pending                                                                  |
| Nothing proved the browser-safe entry holds no secret-key client (a relative import bypasses the export conditions) | Code Minor   | A fourth bundle-guard case builds everything `@alahillah/data` exports for the browser; re-exporting `createServerClient` from `src/index.ts` makes it fail |

Not changed, recorded as follow-ups (with the prompt that owns each): `service_role` can still write any column of `services` and `sites` (P0 migrations; P1-11 defines what CI writes); a reorder that moves one row is logged as an update, and a reorder lists only moved rows; the counter rebuild's `max + 1` (dev data only); Persian names with U+200C (ZWNJ) are refused in visitor fields (P1-05); `activity_log` retention; the module-enabled check in `submit_request` (P1-05); the email pattern accepts `<>,;"` (the P1-13 sender passes addresses as structured fields); `cache: pnpm` in jobs holding a database password; the purge marks sites pending for rows that were already removed (an extra catalog build, never a missed one). Also: P1-08 must upload under unique keys (a UUID or content hash) and never reuse one, because a key reused between the purge and the Worker's delete would lose the new file; after the first `migrate` run on dev, check once that no stored single-line text holds U+2028 or U+2029 (the new rule isn't re-checked on existing rows).

## Conflicts and unverified items

- Prompt vs ADR-0011 on the prod approval (section 3): resolved, the fail-closed design was approved.
- The `migrate` workflow has not run on GitHub yet: `workflow_run` starts only once the file is on `main`.
- Unverified: what a job with `environment:` does on Free-private; whether `db push` locks against concurrent runs; whether the gateway also checks `Origin` for secret keys; hosted Postgres locale (the rules don't depend on it).

## Sources

- Supabase CLI source, tags v2.118.0 and v2.119.0: https://github.com/supabase/cli (`commands/db/push/*`, `command-internal/db-push-core.ts`, `migration-apply.ts`, `migration-pending.ts`, `db-config.layer.ts`, `db-config.parse.ts`, `commands/link/SIDE_EFFECTS.md`)
- Supabase docs: https://supabase.com/docs/guides/deployment/managing-environments, https://supabase.com/docs/guides/database/connecting-to-postgres, https://supabase.com/docs/guides/api/api-keys, https://supabase.com/docs/guides/auth/server-side/nextjs, https://supabase.com/docs/guides/database/postgres/row-level-security
- GitHub docs source: https://github.com/github/docs (`manage-environments.md`, `gated-features/environments.md`, `contexts.md`, `actions-group-concurrency.md`, `triggering-a-workflow-paths*.md`)
- Node.js packages: https://nodejs.org/api/packages.html (conditional exports); Vite shared options https://vite.dev/config/shared-options.html; installed sources of vite 8.3.1, next 16.3.7, wrangler 4.143.0, supabase-js 2.117.2, auth-js 2.117.2, `@supabase/ssr` 0.12.7 README
- PostgreSQL 17: https://www.postgresql.org/docs/17/sql-createtrigger.html, https://www.postgresql.org/docs/17/plpgsql-trigger.html, https://www.postgresql.org/docs/17/ddl-constraints.html (foreign keys `set null (column)`), https://www.postgresql.org/docs/17/functions-matching.html
- Earlier notes: [P0-02](2026-09-30-P0-02-supabase-security.md), [P0-05](2026-10-01-P0-05-owner-change-loop.md), [P0-06](2026-10-04-P0-06-phase-0-findings.md), ADR-0011
