# P0-02 research: Supabase security foundation (RLS, aal2, storage, counters)

Date: 2026-09-30 · Prompt: [P0-02](../prompts/phase-0/P0-02-spike-supabase-security.md) · Status: **spike done on 2026-09-30** (results in section 10, conventions for P1-04 in section 9)

Method: three parallel research passes (CLI and local stack; RLS, MFA and keys; storage and counters). Sources were Supabase docs (supabase.com/docs and their source in `supabase/supabase`), the source code of `supabase/cli` at tag v2.118.0, `supabase/storage`, `supabase/auth` and `supabase/postgres`, the PostgreSQL 17 and PostgREST docs, and the npm registry. Claims were also checked by experiment:

- **[local]**: run on a throwaway local Supabase stack from CLI 2.118.0 (Postgres 17.6.1.171, storage-api v1.77.0, PostgREST v16.3, gotrue v2.197.0), in a scratch folder, with its volumes deleted afterwards;
- **[pg]**: run on a plain `postgres:17-alpine` container with the Supabase roles and `auth.uid()`/`auth.jwt()` emulated. This proves Postgres semantics, not Supabase plumbing.

Nothing remote was contacted and no secret was read. Items marked **unverified** could not be confirmed in a primary source or by experiment.

## Summary

- **CLI: `supabase@2.118.0`** (MIT, published 2026-09-25, so older than pnpm's 1-day release-age limit). 2.x has **no install script**. The binary comes from per-platform `optionalDependencies` (`@supabase/cli-<os>-<arch>`), so it needs no `allowBuilds` entry. **[local]**
- **Grants are not a safe default any more, in either direction.** Supabase is removing automatic Data API grants on new tables: the default for new projects since 2026-05-30, enforced on all projects on **2026-10-30**. The local CLI 2.118.0 still grants everything by default, and the sources disagree about hosted behaviour. So the first migration **revokes the default privileges** on `public`, and every table grants exactly what each role needs, in the same migration as its RLS.
- **Functions are executable by `PUBLIC` by default.** A schema-scoped `alter default privileges … revoke execute … from public` is a **no-op** (Postgres rule). Every function must `revoke execute … from public, anon, authenticated` itself, and a pgTAP catalog test asserts it. **[local] [pg]**
- **Membership checks: use a set-returning helper in policies.** `company_id in (select private.member_company_ids())` ran about **50 times faster** than a per-row `private.is_company_member(company_id)` at 200k rows (21 ms vs 1128 ms). Wrapping a row-dependent call in `(select …)` does not help. **[pg]**
- **`aal2` enforcement works in RLS.** `(select auth.jwt() ->> 'aal') = 'aal2'` sees the real claim both through PostgREST and through the Storage API. A staff token at aal1 was denied and at aal2 allowed. **[local]** TOTP is free on all plans but **off in the local `config.toml`**, so the spike enables it.
- **Storage: never cast a path segment to `uuid`.** One stray non-uuid object makes every listing of the bucket fail for everyone. Compare the segment as **text** and enforce the exact path shape in `with check`. `image/*` admits `image/svg+xml`, so list MIME types explicitly. **[local]**
- **Gap-free counters.** `insert … on conflict (company_id, type) do update … returning` inside the submitting function gave 1..50 for 50 concurrent first calls, and stayed contiguous with 30 % of transactions rolled back. **[local]** **`pgbench` ships in the local DB container** and is the chosen concurrency test.
- **`supabase test db` does not wrap files in a transaction** (its docs say it does). Every test file needs its own `begin; … rollback;`. **[local]**

## 1. Supabase CLI and the local stack

| Fact              | Value                                                                                                                                                                                                                                                                                                               | Source                                                   |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Version           | `supabase` 2.118.0 = `latest`, published 2026-09-25T13:25Z; `2.119.0-beta.*` published today (not used)                                                                                                                                                                                                             | `npm view supabase time --json`, `dist-tags`             |
| License           | MIT (`apps/cli-go/LICENSE` and npm metadata; GitHub's API reports null)                                                                                                                                                                                                                                             | npm, repo                                                |
| Install           | No `postinstall`. The binary comes from `optionalDependencies` `@supabase/cli-{darwin,linux,windows}-{x64,arm64}` (no install scripts). `pnpm add` in a clean pnpm 12 project needed no `allowBuilds` entry and no release-age exception **[local]**                                                                | `npm view supabase@2.118.0 scripts optionalDependencies` |
| Advisories        | None for the CLI (`gh api repos/supabase/cli/security-advisories`); `pnpm audit` clean                                                                                                                                                                                                                              | GitHub, pnpm                                             |
| Images            | Postgres `17.6.1.171`, kong 2.8.1, gotrue v2.197.0, postgrest v16.3, storage-api v1.77.0; `pg_prove:3.36` for tests. About 4 GB on first pull                                                                                                                                                                       | CLI `pkg/config/templates/Dockerfile` at v2.118.0        |
| Agent mode        | Under an AI agent the CLI prints JSON envelopes (`--agent auto`). `--agent no` restores human output                                                                                                                                                                                                                | `supabase --help` **[local]**                            |
| `migration new`   | File `YYYYMMDDHHMMSS_<name>.sql` (UTC). **Copies stdin into the file** when stdin is not a TTY, and hangs on an open pipe: use `</dev/null` or redirect a file                                                                                                                                                      | `internal/migration/new/new.go` **[local]**              |
| `db reset`        | Local by default. Runs migrations, then `[db.seed] sql_paths` (default `./seed.sql`). `--linked`/`--db-url` target remote databases (blocked by our hooks)                                                                                                                                                          | `--help` **[local]**                                     |
| `test db`         | Runs `pg_prove --ext .pg --ext .sql -r supabase/tests` in a container. Creates `pgtap` in `extensions` and drops it afterwards. Files run **alphabetically, one session each**, **not** wrapped in a transaction. Zero tests found = failure                                                                        | `test-db.pg-prove-args.ts`, `test-db.handler.ts`         |
| `\ir` includes    | Work, relative to the including file, **only inside `supabase/tests`** (the only mounted folder). A helper named `*.sql` is run as a test and fails ("No plan found"), so name helpers `*.psql`                                                                                                                     | **[local]**                                              |
| `gen types`       | `supabase gen types typescript --local -s public`. Output is unformatted (the repo already ignores the file in Prettier and ESLint)                                                                                                                                                                                 | `--help` **[local]**                                     |
| `db lint`         | plpgsql_check; **exit 0 even with errors** unless `--fail-on error`                                                                                                                                                                                                                                                 | **[local]**                                              |
| `db advisors`     | `supabase db advisors --local --type security --fail-on warn` runs 23 bundled splinter lints. **Missing** upstream lints 0025–0030, including `anon_security_definer_function_executable`, so pgTAP must check function privileges                                                                                  | `advisors.lints-sql.ts` **[local]**                      |
| Keys              | `supabase status -o json` prints `API_URL`, `DB_URL`, `PUBLISHABLE_KEY` (`sb_publishable_…`), `SECRET_KEY` (`sb_secret_…`) plus legacy `ANON_KEY`/`SERVICE_ROLE_KEY`. Locally the publishable key maps to `anon` and the secret key to `service_role`. These are local development keys; never print or commit them | `status-values.ts` **[local]**                           |
| `pgbench`, `psql` | Present in the DB container (`pgbench (PostgreSQL) 17.6`), not on the host. Run through `docker exec supabase_db_<project_id>`                                                                                                                                                                                      | **[local]**                                              |
| Roles             | `postgres` is **not** a superuser locally (`supabase_admin` is). It has `bypassrls` and is a member of `anon`, `authenticated`, `service_role`, so tests can `set local role`                                                                                                                                       | `pg_roles`, `pg_auth_members` **[local]**                |

`config.toml` (the file generated by the installed CLI is the reference; the web page `guides/local-development/cli/config` is stale: it still documents `[inbucket]` and Postgres 15):

- `[db] major_version = 17`. Local is 17.6; hosted new projects get 17.11 (changelog, 2026-09-25). Minor drift is expected.
- `[api] schemas = ["public", "graphql_public"]`. Keep `private` out of this list; PostgREST answers `PGRST106` for a schema it does not serve.
- `[auth.mfa.totp] enroll_enabled = false, verify_enabled = false` **locally**, while hosted TOTP "is enabled on all Supabase projects by default" and is free. The template comment "available to Supabase Pro plan" is stale. The spike sets both to `true`.
- `[auth.email] otp_length = 6, otp_expiry = 3600`; templates via `[auth.email.template.magic_link] content_path = "./supabase/templates/…"` (**relative to the repo root**; a wrong path breaks every CLI command).
- Local email is **Mailpit** (`[local_smtp]`, port 54324). `[inbucket]` is deprecated.
- `[storage.buckets.<name>]` seeds buckets locally on `db reset` and remotely only through `supabase seed buckets --linked` (a linked laptop, which our runbook forbids). **Create buckets in a SQL migration.**
- `auto_expose_new_tables` (local only, added in 2.102.0): leave unset and lock defaults down in a migration instead (section 2).

Sources: `npm view supabase`; https://github.com/supabase/cli/releases/tag/v2.118.0; CLI source at tag v2.118.0 (`apps/cli/src/command-internal/test-db.*.ts`, `db-bootstrap/db-setup.ts`, `status-values.ts`, `commands/db/advisors/advisors.lints-sql.ts`, `apps/cli-go/pkg/config/{config.go,api.go,auth.go,storage.go,templates/config.toml}`, `apps/cli-go/internal/migration/new/new.go`); https://supabase.com/docs/guides/local-development/cli/getting-started; https://supabase.com/docs/guides/local-development/testing/overview; https://supabase.com/docs/guides/auth/auth-mfa/totp; https://supabase.com/changelog.

## 2. Roles, keys, grants and exposed schemas

- **Key to role mapping.** Publishable key without a user session → `anon`; publishable key with a user JWT → `authenticated`; secret key → `service_role`, which has `BYPASSRLS` ("Policies never apply to a secret key"). https://supabase.com/docs/guides/getting-started/api-keys
- **Caveat:** a secret-key request that also carries a user's access token runs **as that user**, under RLS. The `api` Worker must never forward a visitor's `Authorization` header to its secret-key client. https://supabase.com/docs/guides/database/postgres/row-level-security
- **Grants are checked before RLS**, for every role including `service_role`: a missing grant is `42501 permission denied for table …`. A `security definer` function only needs `EXECUTE` for its caller, because it runs as its owner (`postgres`). https://supabase.com/docs/guides/getting-started/api-keys
- **Default grants are changing.** https://github.com/orgs/supabase/discussions/45329 (updated 2026-09-29), https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically:
  - new projects get no automatic grants from 2026-05-30; all projects from 2026-10-30; existing tables keep theirs;
  - "Bundle the `GRANT` statements alongside your `ENABLE ROW LEVEL SECURITY` and policy statements in the same migration."
  - **Conflict:** CLI PR https://github.com/supabase/cli/pull/6337 (merged 2026-08-26) says the cloud change "never landed" and reverted the local default. Locally, CLI 2.118.0 still grants `arwdDxtm` on new `public` tables and `EXECUTE` on new functions to `anon`, `authenticated` and `service_role` **[local]**. Plan for either.
- **The lockdown that works on both** **[local]**: `alter default privileges for role postgres in schema public revoke all on tables | sequences | functions from anon, authenticated, service_role;`.
  - The built-in `PUBLIC` execute on new functions is **not** removed by an `in schema` revoke. PostgreSQL: "per-schema default privileges can only add privileges to the global setting, not remove privileges granted by it" (https://www.postgresql.org/docs/17/sql-alterdefaultprivileges.html). The Supabase page https://supabase.com/docs/guides/api/securing-your-api lists that statement as if it worked **[pg] [local]**.
  - The global form (`alter default privileges for role postgres revoke execute on functions from public`) works **[local]**. But it strips `PUBLIC` execute from **every** function `postgres` creates later, in any schema: with it in place, `supabase test db` failed at once with `permission denied for function id` (a test helper), and extension functions that `postgres` creates (such as pgTAP, which `supabase test db` installs) are exposed to the same effect **[local]**. Its effect on Supabase-managed extensions is **unverified**. **Decision:** don't use the global form. Revoke per function, and assert it in a catalog test (`00-lockdown.test.sql`).
- **Exposed schemas.** Only schemas in `[api] schemas` are served. Tables and helper functions in `private` are not reachable over the Data API, but policies run as the caller, so `authenticated` needs `usage on schema private` and `execute` on the helpers it evaluates. That usage grant does not expose the schema. https://supabase.com/docs/guides/api/using-custom-schemas, https://docs.postgrest.org/en/stable/references/api/schemas.html
- **Security definer functions in an exposed schema are callable over RPC** with the owner's rights: "Never create one in a schema listed under 'Exposed schemas'" unless that is the point (as with `submit_request`, callable only by `service_role`). https://supabase.com/docs/guides/database/postgres/row-level-security
- **Hosted-only differences:** the OpenAPI spec at `/rest/v1/` is no longer served to the anon key (https://github.com/orgs/supabase/discussions/42949), but it is locally **[local]**; pg_graphql is not installed locally and is off by default for new hosted projects (https://github.com/orgs/supabase/discussions/42180). Don't treat the local stack as proof of hosted key enforcement.

## 3. RLS patterns and performance

- **One policy per operation, each `to authenticated`.** `select`/`delete` use `using`; `insert` uses `with check`; `update` uses both (without `with check`, `using` is reused for the new row). "A `for all` policy hides which operation each rule was meant to cover." Without `to`, a policy applies to `PUBLIC` and runs for `anon` too. https://supabase.com/docs/guides/database/postgres/row-level-security, https://www.postgresql.org/docs/17/sql-createpolicy.html
- **UPDATE and DELETE need a SELECT policy** to find rows: an `update … where id = …` with no SELECT policy silently updates 0 rows **[pg]**.
- **How each denial looks** (tests must match the kind) **[pg] [local]**:

  | Cause                              | Result                                                     |
  | ---------------------------------- | ---------------------------------------------------------- |
  | Missing grant                      | error `42501 permission denied for table …`                |
  | `with check` fails (insert/update) | error `42501 new row violates row-level security policy …` |
  | `using` hides the row              | **no error**: 0 rows selected, updated or deleted          |

  Never prove an allowed write with `lives_ok` alone; use `returning` and count rows.

- **`auth.uid()`** reads `request.jwt.claim.sub`, then `request.jwt.claims ->> 'sub'`. **`auth.jwt()`** reads `request.jwt.claim` / `request.jwt.claims` only. A test that sets only `request.jwt.claim.sub` (as the Supabase pgTAP example does) gets `auth.jwt() ->> 'aal'` = NULL, so an aal2 simulation silently runs as aal1. **Set `request.jwt.claims` as one JSON value** with `sub`, `role`, `aal`. https://github.com/supabase/auth/blob/master/migrations/20220531120530_add_auth_jwt_function.up.sql **[pg]**
- **Performance** (https://supabase.com/docs/guides/database/postgres/row-level-security-performance):
  - wrap non-row-dependent calls as `(select auth.uid())`, `(select private.is_agency_staff())` so they run once per statement (InitPlan);
  - index every policy column; a composite key `(company_id, user_id)` does not index `user_id`;
  - "fetch the relevant data … into an array or set, then use an `in` or `any`";
  - still filter on the client too (`.eq('company_id', …)`): it lets the planner use the index.
- **Measured [pg]** (200k rows, 1000 companies, user in 2–3 companies, `select count(*)`):

  | Policy expression                                                                           | Time                               |
  | ------------------------------------------------------------------------------------------- | ---------------------------------- |
  | `(select private.is_agency_staff()) or company_id in (select private.member_company_ids())` | ~21 ms (InitPlan + hashed SubPlan) |
  | `company_id = any ((select private.member_company_ids_arr())::uuid[])`                      | ~28 ms                             |
  | `private.is_company_member(company_id)` (per row)                                           | ~1128 ms                           |
  | `(select private.is_company_member(company_id))` (correlated)                               | ~1314 ms                           |

  With a client filter `where company_id = X`, both fast forms used the index (< 2 ms). For an aal2 staff user the membership subquery was never executed (the `or` short-circuits).

- **Security definer helpers** (https://supabase.com/docs/guides/database/postgres/row-level-security):
  - live in a non-exposed schema (`private`), `security definer`, `stable`, `set search_path = ''`, every name schema-qualified;
  - they avoid policy recursion (`42P17 infinite recursion detected in policy`) because the owner `postgres` bypasses RLS on the tables it reads **[pg]**;
  - they are never inlined (definer functions and functions with `SET` are opaque), so only no-argument helpers benefit from `(select …)` caching https://wiki.postgresql.org/wiki/Inlining_of_SQL_functions (old page; confirmed **[pg]**);
  - never mark them `leakproof`.
- **Advisor lints** that matter here (https://github.com/supabase/splinter): `rls_disabled_in_public`, `function_search_path_mutable`, `auth_rls_initplan` (string-matches unwrapped `auth.uid()`), `multiple_permissive_policies` (so combine owner and staff branches in one policy per operation), `rls_policy_always_true`, `security_definer_view`. Note that `rls_disabled_in_public` only fires for tables that `anon`/`authenticated` can SELECT **[local]**.
- **Column-level privileges** are supported but "not recommended for most users"; restricted `select` grants break `select *`. Column-level **update** grants (`revoke update …; grant update (status) …`) keep `select *` working and make a column read-only for a role **[pg]**. https://supabase.com/docs/guides/database/postgres/column-level-security
- **Views** bypass RLS unless created `with (security_invoker = true)`.

## 4. MFA and `aal2`

- **Claims.** `aal` is `aal1` after a single factor (password, email code, magic link, OAuth) and `aal2` after a second factor. "JWTs without an `aal` claim are at the `aal1` level." `amr` lists methods, most recent first. https://supabase.com/docs/guides/auth/auth-mfa, https://supabase.com/docs/guides/auth/jwt-fields
- **Enforcing in RLS:** `coalesce((select auth.jwt() ->> 'aal') = 'aal2', false)`. A missing claim fails closed. Checked through PostgREST and the Storage API **[local]**.
- **Don't** copy the docs' restrictive "aal2 for all users" policy: owners sign in with an email code and never reach aal2. Require aal2 only in the **staff** branch (`private.is_agency_staff()` = aal2 **and** a `staff_profiles` row).
- **TOTP flow** (`@supabase/auth-js` 2.117.2 types; https://supabase.com/docs/guides/auth/auth-mfa/totp):
  - `mfa.enroll({ factorType: 'totp' })` → `{ id, totp: { qr_code, secret, uri } }`;
  - `mfa.challenge({ factorId })` → `{ id }`, then `mfa.verify({ factorId, challengeId, code })` (or `challengeAndVerify`);
  - `mfa.getAuthenticatorAssuranceLevel()` → `{ currentLevel, nextLevel }`; `aal1`/`aal2` means "enrolled but not verified this session";
  - verify returns a **new** access token with `aal2` and deletes the user's other sessions below aal2 (`supabase/auth` `internal/api/mfa.go`);
  - TOTP is free on all plans; Phone MFA is a paid add-on ($75/month). https://supabase.com/pricing
- **Bootstrap risk:** the first factor can be enrolled at aal1; enrolling another or unenrolling a verified factor needs aal2 (`mfa.go`). Whoever signs in to a new staff account first can enrol their own factor, so create staff accounts and enrol TOTP in one supervised step.
- **Stale sessions:** an access token stays `aal2` until it expires (default 3600 s) even after its factor is removed. https://supabase.com/docs/guides/auth/sessions
- **Rate limit:** MFA challenge and verify are capped at 15 requests per minute per IP, and the cap can't be changed. https://supabase.com/docs/guides/auth/rate-limits

## 5. Email one-time codes (owners)

- `signInWithOtp({ email, options: { shouldCreateUser: false } })`, then `verifyOtp({ email, token, type: 'email' })`. The Magic Link template must print `{{ .Token }}`. https://supabase.com/docs/guides/auth/auth-email-passwordless
- `otp_length` is 6 by default; the server accepts 6–10 (`supabase/auth` `internal/conf/configuration.go`). `otp_expiry` is shared by **every** email link type (confirmation, recovery, invite).
- Rate limits: one code per user per 60 s; verify 30 per 5 minutes per IP; the built-in email provider sends only **2 emails per hour** (custom SMTP needed before real users). https://supabase.com/docs/guides/auth/rate-limits
- An unknown email with `shouldCreateUser: false` returns 422 `otp_disabled`, which reveals whether an address is registered (`supabase/auth` `internal/api/otp.go`).
- Locally, mail goes to **Mailpit** (http://127.0.0.1:54324; REST API `GET /api/v1/messages`, `GET /api/v1/message/{ID}`). Templates are one per project (no per-locale templates), so the owner email must be bilingual in one body or use the Send Email hook. https://supabase.com/docs/guides/local-development/customizing-email-templates

The portal sign-in flow itself is P1-14. The spike only sets `otp_length = 6` and records the above.

## 6. Storage access control

- **Default deny.** RLS is on for `storage.objects` and `storage.buckets` (owner `supabase_storage_admin`), and `anon`, `authenticated` and `service_role` hold table grants there, so **policies are the only guard**. **[local]** https://supabase.com/docs/guides/storage/security/access-control
- **Which policies each Storage operation needs**, measured on storage-api v1.77.0 with every subset of policies **[local]**:

  | Operation                               | Policies needed                                  |
  | --------------------------------------- | ------------------------------------------------ |
  | upload (new object)                     | INSERT                                           |
  | upload with `x-upsert` (new / existing) | SELECT + INSERT / SELECT + INSERT + UPDATE       |
  | download, info, list, signed URL        | SELECT                                           |
  | move                                    | SELECT + UPDATE (`with check` sees the new name) |
  | copy                                    | SELECT (source) + INSERT (destination)           |
  | delete                                  | SELECT + DELETE                                  |

  storage-js comments disagree slightly (they say `update()` needs "update and select").

- **How Storage runs a query:** it connects as `supabase_storage_admin`, then per transaction sets `role` to the JWT role and `request.jwt.claims`, so `auth.uid()` and `auth.jwt() ->> 'aal'` work in policies. https://github.com/supabase/storage/blob/master/src/internal/database/postgres/scope.ts **[local]**
- **Helpers:** `storage.foldername(name)` returns folder segments (`companies/A/x.jpg` → `{companies,A}`; a leading `/` shifts indexes; `x.jpg` → `{}`; `companies/A/../B/x.jpg` → `{companies,A,..,B}`). https://supabase.com/docs/guides/storage/schema/helper-functions **[local]**
- **Never cast `(storage.foldername(name))[2]::uuid`.** An upload to a non-uuid folder returns 400 instead of 403, and **one stray non-uuid object makes every list of the bucket fail for all users**. SQL does not guarantee `and` short-circuiting (https://www.postgresql.org/docs/17/sql-expressions.html#SYNTAX-EXPRESS-EVAL). Compare as text (`segment in (select id::text …)`), which also fails closed for uppercase or brace forms. `pg_input_is_valid(seg, 'uuid')` accepts non-canonical forms, so don't use it. **[local]**
- **Object keys are not normalised** by the Storage server (`limits.ts` allows `.` and `/`). A membership-only policy accepted `companies/A/../B/x.png` and `companies/A//x.png`. The local file backend then rejected `..`; hosted S3 behaviour is **unverified**. **Enforce the key shape in `with check`:** `^companies/<lowercase uuid>/<safe file name>$`. **[local]**
- **Buckets in migrations.** `insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)` works from a migration (`postgres` is granted `supabase_storage_admin`). `file_size_limit` is `bigint` bytes; the effective limit is `min(bucket, project)` (Free 50 MB). https://supabase.com/docs/guides/storage/uploads/file-limits **[local]**
- **MIME checks trust the client's declared type.** HTML bytes declared as `image/png` were accepted; `image/*` admitted `image/svg+xml`. Use an explicit list and re-encode or check magic bytes at build time (plan §23 already re-encodes). **[local]**
- **Direct SQL deletes are blocked** by `storage.protect_delete()` (storage v1.35.0+, local v1.77.0): a statement-level trigger raises `42501 Direct deletion from storage tables is not allowed. Use the Storage API instead.` unless `storage.allow_delete_query = 'true'`. It fires even for 0-row deletes. pgTAP tests set that GUC before testing DELETE policies; cleanup scripts must delete through the API. https://github.com/supabase/storage/blob/master/migrations/tenant/0055-prevent-direct-deletes.sql, https://github.com/supabase/storage/pull/817
- The Storage API runs INSERT/UPDATE **permission probes in transactions it rolls back**, so policies must have no side effects. **[local]**

## 7. Gap-free counters

- **Semantics (READ COMMITTED).** A concurrent `update` of the same row waits for the first transaction, then re-checks its `where` on the new row version (https://www.postgresql.org/docs/17/transaction-iso.html#XACT-READ-COMMITTED). `insert … on conflict do update` guarantees "one of those two outcomes" (insert or update) "even under high concurrency" (https://www.postgresql.org/docs/17/sql-insert.html), which also covers two concurrent first calls. Row locks are released at commit or rollback, so a rolled-back submission also rolls back its counter increment: **no gaps** (https://www.postgresql.org/docs/17/explicit-locking.html).
- **Pattern:**

  ```sql
  insert into private.request_counters as c (company_id, type, next_value)
  values (p_company_id, p_type, 2)
  on conflict (company_id, type) do update set next_value = c.next_value + 1
  returning c.next_value - 1 into v_number;
  -- then insert the request and its first event in the same function (one transaction)
  ```

- **Deadlocks:** every submission takes the same single counter row first, then inserts; the inserts only take KEY SHARE on parent rows. None were seen in about 700 concurrent calls **[local]**. The risk appears only if other code locks `requests` or `companies` before the counter.
- **Throughput:** submissions for one company and type serialise on one row lock, held until commit. Validate first, keep the function short. Locally `authenticator` has `lock_timeout = 8s` and `statement_timeout = 8s` **[local]**.
- **PostgREST:** every request is one transaction; POST to a volatile function is read-write; GET to it fails (`25006`). A `raise` after the counter bump rolled the bump back **[local]**. https://docs.postgrest.org/en/stable/references/transactions.html. The default `db-pool` is 10, so 50 HTTP calls reach the database about 10 at a time.
- **Testing 50 concurrent calls:**

  | Method                                         | Verdict                                                                                                                                                                  |
  | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
  | `pgbench -c 50 -j 50 -t 1` in the DB container | **Chosen.** True 50 concurrent sessions (pgbench connects all clients, then starts them together). 1..50 **[local]**. Runs outside `supabase test db`                    |
  | dblink async from pgTAP                        | Works only over the container IP with a password (loopback and socket are refused for the non-superuser `postgres`); dblink sessions commit outside the test transaction |
  | 50 × `fetch` to `/rest/v1/rpc/…`               | Exercises grants end to end, but the pool caps real concurrency at about 10                                                                                              |

  A negative control (`max(number) + 1`) failed at once with duplicate-key errors, so the harness does detect races **[local]**.

## 8. pgTAP testing method

- Each file: `begin; select plan(n); … select * from finish(); rollback;`.
- Shared helpers in `supabase/tests/database/_helpers.psql`, included with `\ir` inside the transaction (so they are rolled back too). They define `tests.act_as(user, aal)` and `tests.act_as_anon()`, which set `role` and the full `request.jwt.claims` JSON with `set_config(…, true)`. `reset role` returns to `postgres`.
- Don't use the dbdev/basejump `supabase-test-helpers`: its setup downloads code from database.dev at test time (https://supabase.com/docs/guides/local-development/testing/pgtap-extended), which our dependency policy rules out.
- Assertions by denial kind: missing grant or failed `with check` → `throws_ok(…, '42501', …)`; hidden rows → `is_empty(…)`, and for writes, count `returning` rows, then check as `postgres` that the row is unchanged.
- A catalog test asserts, for every table and function in `public` and `private`: RLS enabled; no privilege for `anon`; no `EXECUTE` for `anon`/`authenticated` except an explicit allowlist. This covers the advisor gap (section 1) and the default-grant uncertainty (section 2).

## 9. Conventions for P1-04

Each rule is backed by the spike code or tests (section 10). File references are to the spike migrations in `supabase/migrations/`.

**Schemas and defaults**

1. Keep the lockdown migration (`…_secure_defaults.sql`): default privileges in `public` grant nothing to `anon`, `authenticated` or `service_role`. Never re-add those defaults.
2. `public` holds only what the portal, studio or api Worker reach through the Data API. Helpers and operational tables (counters, outbox, releases) go in `private`, which stays out of `[api] schemas`. The only grant on `private` is `usage` to `authenticated`, which policies need to call the helpers.

**Tables** (template: `…_services.sql`)

3. In the same migration as `create table`: `enable row level security`, `revoke all … from anon, authenticated, service_role`, then explicit grants.
   - `authenticated` gets table-level `select` and `delete` where a policy allows them. Writes are **column lists**: `grant insert (…)`, `grant update (…)`. `id`, `company_id` (on update), `created_at`, `updated_at` and actor columns are never writable, so nobody moves a row to another company or forges a timestamp or an author.
   - `service_role` gets only what the Worker or CI use. It bypasses RLS but not grants.
   - `anon` gets nothing, ever. Visitors reach the database only through the api Worker.
4. One policy per operation, each `to authenticated`, with owner and staff branches in one expression (no `multiple_permissive_policies`):

   ```sql
   using ((select private.is_agency_staff()) or company_id in (select private.member_company_ids()))
   ```

   `with check` repeats it on insert and update. Agency-only operations use `(select private.is_agency_staff())` alone. Never use a per-row helper call such as `is_company_member(company_id)` in a policy; that helper is for function code.

5. Every tenant row has `company_id uuid not null`, a foreign key and an index. A child table references its parent by `(parent_id, company_id)` with a composite foreign key (see `request_events`), so a row can't point at another company's parent. Also index every foreign key exactly (the advisor flags `request_events (request_id, company_id)` and `actor_id` today).
6. Owners soft-delete (`deleted_at`); hard delete is agency staff only. Append-only tables (`request_events`, later `activity_log`): `authenticated` gets `select` and a column-list `insert`, `service_role` gets `select` only, and **no role** gets `update` or `delete`. Rows disappear only through the parent's `on delete cascade`.
7. Localized text is `jsonb` with an inline check: an object whose only keys are `en`/`ar`, string values, at least one present. **Gap in the spike:** the check accepts empty strings (`{"en": "", "ar": ""}`). P1-04 must also require each present value to be non-blank (`length(btrim(name ->> 'ar')) > 0` when the key exists), or define `""` as absent everywhere, so a blank Arabic name hides the item instead of rendering an empty one. Whether a field needs both languages is P1-04's call per field.

**Functions**

8. Every function: `set search_path = ''`, schema-qualified names, then `revoke execute … from public` (plus `anon, authenticated` for anything in `public`), and `grant execute` only to the roles that call it. Use `security definer` only to read past RLS or into `private`. The catalog test `00-lockdown.test.sql` keeps allowlists of executable functions per role; extend them deliberately.
9. Write RPCs follow `submit_request`: validate every argument first (errcode `22023`, message `function: field`), then take the counter row with `insert … on conflict do update … returning`, then insert. A unique constraint on `(company_id, type, number)` is the backstop. Tables that only an RPC may write get no `insert` grant, not even for `service_role`.
10. Membership and staff checks read tables on every statement (no custom JWT claims): a membership change applies to the next statement, which a test proves.
11. **Status changes write their own history.** The spike lets members `update requests set status` and, separately, insert `request_events` with any `from_status`/`to_status`, so a status can change with no event, an event can record a transition that never happened, and §20.4 transitions aren't enforced. P1-04 must create the event inside the database in the same statement: either an `after update of status … when (old.status is distinct from new.status)` trigger that inserts `(request_id, company_id, old.status, new.status)` (actor from `auth.uid()`), or a `set_request_status(request_id, to_status, note)` RPC that also validates the transition. Direct event inserts by `authenticated` then become note-only (drop `from_status`/`to_status` from the column grant). Tests: one update gives exactly one event with the right from, to and actor; a forged transition is refused.

**Agency staff**

12. `private.is_agency_staff()` = a `staff_profiles` row **and** `aal = 'aal2'`. `staff_profiles` is written only with the secret key, so no session can make itself staff. Enrol a new staff member's TOTP in the same supervised step that creates the account (research section 4, bootstrap risk).

**Storage** (template: `…_storage_photos.sql`)

13. Create buckets in migrations: private, a size limit, an explicit MIME list (never `image/*`). Every policy filters `bucket_id`. Compare the company folder as text (`(storage.foldername(name))[2] in (select id::text …)`), never cast it. `with check` on insert and update requires the exact key shape (`private.is_valid_photo_path`). Staff are read-only until P1-08 decides studio uploads.

**Tests and tooling**

14. Every table gets a pgTAP file covering anon, owner A against company B (with a positive control on A), staff at aal1 and staff at aal2, for select, insert, update and delete; the spike does this for every table. P1-04 should also cover a company-staff member and `service_role` on every operation (the spike spot-checks them). Assert the kind of denial (`42501` error or zero rows) and set `request.jwt.claims` as one JSON value (use `_helpers.psql`). When a policy changes, weaken it on a scratch database once and check the tests fail.
15. Generated types (`pnpm db:types`) don't know about column grants. Their `Insert`/`Update` types list columns the database will refuse, so `@alahillah/data` should expose narrower input types.
16. CI (P1-01) should run, on a slim local stack: `supabase test db`, `pnpm db:test:concurrency`, `pnpm db:test:e2e`, `pnpm db:lint` and `pnpm db:advisors` (both exit 0 on findings unless given `--fail-on`, which the scripts pass).

## 10. Spike results

Run on 2026-09-30 against the local stack (CLI 2.118.0, Postgres 17.6.1.171, storage-api v1.77.0, gotrue v2.197.0), from `supabase db reset` (5 migrations plus `seed.sql`).

| Check                                                    | Command                                    | Result                                                                                                                                                                                                                                                                                                              |
| -------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RLS, grants, helpers, `submit_request`, storage policies | `pnpm db:test` (`supabase test db`)        | **11 files, 267 tests, all pass**                                                                                                                                                                                                                                                                                   |
| Concurrency (AC 2)                                       | `pnpm db:test:concurrency`                 | Run 1: 50 clients, 50/50 committed, numbers exactly **1..50**, counter 51. Run 2: 200 calls with ~30% rolled back after numbering, e.g. 139 committed, numbers exactly 1..139, counter 140. 0 failed transactions                                                                                                   |
| Real tokens over HTTP                                    | `pnpm db:test:e2e`                         | **15 tests pass**: RPC refused for anon (401) and owners (403); private schema `PGRST106`; password session `aal1` sees nothing; after TOTP verify the token has `aal2` and `amr` `totp` and sees every company; Storage enforces folder isolation, 10 MiB and the MIME list (`text/html`, `image/svg+xml` refused) |
| plpgsql_check                                            | `pnpm db:lint`                             | No errors                                                                                                                                                                                                                                                                                                           |
| Advisors                                                 | `pnpm db:advisors`                         | No WARN or ERROR. INFO only: `unindexed_foreign_keys` on `request_events` (`actor_id`; `(request_id, company_id)`, where the index is `(request_id, at)`), and `rls_enabled_no_policy` on `private.request_counters` (intended)                                                                                     |
| Mutation check (tests catch bad policies)                | temporary change on the local DB           | `services_select using (true)` → 3 failures (isolation and the catalog check). `is_agency_staff()` without the `aal` check → a dozen "staff without aal2" failures across files                                                                                                                                     |
| Negative control (harness catches races)                 | racy `max(number) + 1` in `submit_request` | pgbench aborted with duplicate-key errors; 6 checks failed                                                                                                                                                                                                                                                          |
| Policy performance on the real stack                     | `explain analyze`, 200k services           | Owner: one InitPlan plus a hashed SubPlan, 35 ms for a full scan (2002 rows visible). Staff at aal2: membership SubPlan "never executed", 40 ms                                                                                                                                                                     |

**Reviews (2026-10-01):** security-reviewer: **Safe to merge**, no Critical, High or Medium findings. code-reviewer: no blockers. Fixed: a vacuous e2e assertion, missing aal1 and `service_role` test cells, cleanup error reporting, `signing_keys.json` git-ignored, and convention corrections (6, 7, 14, new 11). The remaining findings are follow-ups in the [P0-02 prompt](../prompts/phase-0/P0-02-spike-supabase-security.md#follow-ups) (P1-04, P1-07, P1-14, P1-01).

**Answers to the prompt's "stop and ask" conditions:** `aal2` **can** be enforced in RLS as expected. It is present in real access tokens after TOTP verification, visible to both PostgREST and the Storage API, and absent (so denied) in password-only sessions. Docker was available.

**Findings not in the docs**

- Supabase's Postgres adds a hint to permission errors ("Grant the required privileges to the current role with: GRANT …"). Error text for the Worker's logs, not for users.
- Storage v1.77 answers RLS denials, missing objects and oversize uploads with **HTTP 400** and the real code in the body (`"statusCode": "403" | "404" | "413"`, `"code": "EntityTooLarge"`). The portal must read the body, not only the status.
- A trigger function (`private.set_updated_at`) needs no `EXECUTE` grant for the role whose update fires it.
- pgTAP's `results_eq` fails on `text[]` columns from the catalog ("could not determine which collation"); use `ok()` for those.
- `supabase migration new <name> < draft.sql` writes the migration from stdin, which fits the append-only hook: draft in a scratch folder until tests pass, then create each migration once.
- The local stack binds every service to `0.0.0.0` (the CLI prints a notice) and Studio and pg-meta have no authentication. Don't run it on untrusted networks.

**Deviations from the prompt (approved on 2026-09-30):** some operations are closed to agency staff at aal2 too, and tests assert them: direct `requests` inserts (only `submit_request`), `request_events` update and delete (append-only), all `staff_profiles` writes, and `private.request_counters`. Photos are read-only for staff, as the prompt states. The HTTP end-to-end tests are an addition.

**Keep or discard (for P0-06):** the migrations are a coherent minimal slice that P1-04 can extend. Recommend keeping `…_secure_defaults.sql` in any case, and keeping the others unless P1-04's full schema is easier to write fresh; the tests and conventions carry over either way.

## Conflicts and unverified items

- Hosted default grants for new tables (official discussion vs CLI PR #6337). Mitigated by the lockdown migration.
- `supabase test db` docs say each test file is wrapped in a transaction; it is not **[local]**.
- The CLI `config.toml` comment says MFA needs Pro; docs and pricing say TOTP is free everywhere.
- Unverified: hosted S3-backend handling of `..` keys; the hosted Storage version (presumably ≥ v1.35.0); hosted `lock_timeout`; whether `authenticated` can read `auth.mfa_factors` in policies; local `email_sent` rate limit with Mailpit; the splinter license (no LICENSE file, so don't vendor it).

## Sources

- Supabase docs: https://supabase.com/docs/guides/database/postgres/row-level-security, https://supabase.com/docs/guides/database/postgres/row-level-security-performance, https://supabase.com/docs/guides/api/securing-your-api, https://supabase.com/docs/guides/api/using-custom-schemas, https://supabase.com/docs/guides/database/postgres/column-level-security, https://supabase.com/docs/guides/auth/auth-mfa, https://supabase.com/docs/guides/auth/auth-mfa/totp, https://supabase.com/docs/guides/auth/auth-email-passwordless, https://supabase.com/docs/guides/auth/jwt-fields, https://supabase.com/docs/guides/auth/sessions, https://supabase.com/docs/guides/auth/rate-limits, https://supabase.com/docs/guides/getting-started/api-keys, https://supabase.com/docs/guides/storage/security/access-control, https://supabase.com/docs/guides/storage/schema/helper-functions, https://supabase.com/docs/guides/storage/schema/design, https://supabase.com/docs/guides/storage/uploads/file-limits, https://supabase.com/docs/guides/local-development/testing/overview, https://supabase.com/docs/guides/local-development/testing/pgtap-extended, https://supabase.com/docs/guides/local-development/customizing-email-templates, https://supabase.com/pricing
- Supabase announcements: https://github.com/orgs/supabase/discussions/45329, https://github.com/orgs/supabase/discussions/42949, https://github.com/orgs/supabase/discussions/42180, https://supabase.com/changelog
- Source code: https://github.com/supabase/cli (tag v2.118.0; PR #6337), https://github.com/supabase/storage (migrations `0002`, `0013`, `0014`, `0018`, `0055`; `scope.ts`, `limits.ts`, `uploader.ts`; PR #817), https://github.com/supabase/auth (`internal/api/mfa.go`, `internal/api/otp.go`, `internal/conf/configuration.go`, `migrations/`), https://github.com/supabase/postgres (`migrations/db/init-scripts/00000000000000-initial-schema.sql`), https://github.com/supabase/splinter
- PostgreSQL 17: https://www.postgresql.org/docs/17/ddl-rowsecurity.html, https://www.postgresql.org/docs/17/sql-createpolicy.html, https://www.postgresql.org/docs/17/sql-createfunction.html, https://www.postgresql.org/docs/17/sql-alterdefaultprivileges.html, https://www.postgresql.org/docs/17/transaction-iso.html, https://www.postgresql.org/docs/17/sql-insert.html, https://www.postgresql.org/docs/17/explicit-locking.html, https://www.postgresql.org/docs/17/sql-expressions.html, https://www.postgresql.org/docs/17/pgbench.html, https://www.postgresql.org/docs/17/contrib-dblink-connect.html
- PostgREST: https://docs.postgrest.org/en/stable/references/transactions.html, https://docs.postgrest.org/en/stable/references/api/schemas.html, https://docs.postgrest.org/en/stable/references/configuration.html
