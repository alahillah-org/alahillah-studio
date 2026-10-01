# Secrets inventory

Created by P0-00 on 2026-09-29. **Names, places and rules only. Never a value.** Companion to [environments.md](environments.md), which explains how to set each one up, rotate it and remove access.

- **Rotation periods and owners are proposals.** The other developer approves them in the pull request.
- **Status** shows when a secret is planned. Nothing here exists yet.
- Names marked _proposed_ are final only when the prompt that creates them (P0-02, P0-03, P1-05, P1-11) merges.
- **Naming rule:** every development secret **stored in GitHub** has `DEV` in its name. (Worker secrets keep the same names in each Cloudflare account.) A development secret at repository level can then never shadow or be confused with a production one.
- Until the launch gate in [environments.md](environments.md#7-launch-gates-deferred-on-purpose), GitHub holds **development credentials only** (ADR-0011). Branch workflows only ever hold **development-account** Cloudflare tokens (ADR-0012).

## 1. GitHub repository secrets (development and spikes only, until the launch gate)

Any workflow on any branch by anyone with write access can read these, so they must be worth little. That holds only while the dev Supabase project holds no real personal data: see the precondition in section 3b.

| Secret (name)                                      | Service       | Scope and permissions                                                                                                                                                                                                                                                        | Rotation (proposed)                                                                                     | Who can rotate                                                          | Status                     |
| -------------------------------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------- |
| `CF_DEV_API_TOKEN`                                 | Cloudflare    | Account API token `gha-dev-router-kv` on the **development** account: Workers Scripts Edit (the legacy group; the new Workers roles need Admin to create a Worker), Workers KV Storage Edit, Account Settings Read. Used by the spike deploy, release and rollback workflows | Expiry 12 months, rotate every 6. Created with a 1-year expiry (about 2027-10-01); rotate by 2027-04-01 | Cloudflare Super Administrator, or a member with API Token Provisioning | Created 2026-10-01 (P0-03) |
| `R2_DEV_ACCESS_KEY_ID`, `R2_DEV_SECRET_ACCESS_KEY` | Cloudflare R2 | R2 Account API token `gha-dev-r2-sites`, Object Read and Write on `alahillah-sites-dev` only. It can also **delete** objects (P0-03 probe), so it cannot protect releases                                                                                                    | Every 6 months. Created with a 6-month expiry (about 2027-04-01)                                        | Same as above                                                           | Created 2026-10-01 (P0-03) |
| `SUPABASE_DEV_SECRET_KEY` _proposed_               | Supabase      | Secret key `ci` on the **dev** project. Bypasses RLS                                                                                                                                                                                                                         | Every 12 months                                                                                         | Supabase organization owner                                             | Planned (P0-02)            |
| `SUPABASE_DEV_ACCESS_TOKEN` _proposed_             | Supabase      | Scoped personal access token limited to the **dev** project, with an expiry                                                                                                                                                                                                  | Expiry 6 months at most                                                                                 | The developer who owns it                                               | Planned (P0-02)            |
| `SUPABASE_DEV_DB_PASSWORD` _proposed_              | Supabase      | Database password of the dev project                                                                                                                                                                                                                                         | Every 12 months                                                                                         | Supabase organization owner                                             | Planned (P0-02)            |

Keep the **Dependabot secrets** store empty. Dependabot pull requests can read it, and `validate` needs no secrets.

## 2. GitHub environment `production` (set only at or after the launch gate)

Reachable only by jobs that name the environment, and only from the `main` deployment branch. Do not create these earlier.

| Secret (name)                                                         | Service       | Scope and permissions                                                                                                                                                                                                                                        | Rotation (proposed)                           | Who can rotate                                           | Status                 |
| --------------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- | -------------------------------------------------------- | ---------------------- |
| `CF_TOKEN_DEPLOY_WORKERS` _proposed_                                  | Cloudflare    | Account API token `gha-prod-deploy-workers` on the **production** account: Workers Scripts Edit, Workers Routes Edit on the agency zone, Account Settings Read. It can deploy code that reads every Worker secret, so treat it as sensitive as those secrets | Expiry 12 months, rotate every 6              | Cloudflare Super Administrator or API Token Provisioning | Planned (P1-05)        |
| `CF_TOKEN_PUBLISH_KV` _proposed_                                      | Cloudflare    | Account API token `gha-prod-publish-kv`: Workers KV Storage Edit only. KV tokens are account-wide, so it can repoint any customer hostname                                                                                                                   | Same                                          | Same                                                     | Planned (P1-11)        |
| `R2_SITES_ACCESS_KEY_ID`, `R2_SITES_SECRET_ACCESS_KEY` _proposed_     | Cloudflare R2 | R2 token, Object Read and Write on bucket `alahillah-sites` only                                                                                                                                                                                             | Every 6 months                                | Same                                                     | Planned (P1-11)        |
| `R2_BACKUPS_ACCESS_KEY_ID`, `R2_BACKUPS_SECRET_ACCESS_KEY` _proposed_ | Cloudflare R2 | R2 token, Object Read and Write on bucket `alahillah-backups` only                                                                                                                                                                                           | Every 6 months                                | Same                                                     | Planned (P1-16)        |
| `CF_TOKEN_DOMAINS` _proposed_                                         | Cloudflare    | `gha-prod-domains`: SSL and Certificates Edit on the agency zone, DNS Edit and Workers Routes Edit and Zone Read on customer zones. The riskiest token; used only by a manually started onboarding workflow                                                  | Expiry 30 days at most, or one per onboarding | Same                                                     | Planned (P1-11)        |
| `SUPABASE_SECRET_KEY`                                                 | Supabase      | Secret key `ci` on the **production** project. Reads the catalog and photos at build time. Bypasses RLS                                                                                                                                                      | Every 12 months                               | Supabase organization owner                              | Planned (P1-11)        |
| `SUPABASE_ACCESS_TOKEN`                                               | Supabase      | Scoped personal access token limited to the **production** project, with an expiry. Runs `db push`                                                                                                                                                           | Expiry 6 months at most                       | The developer who owns it                                | Planned (gate + P1-04) |
| `SUPABASE_DB_PASSWORD`                                                | Supabase      | Database password of the production project. Used by `db push` and the nightly `pg_dump`                                                                                                                                                                     | Every 12 months                               | Supabase organization owner                              | Planned (gate + P1-04) |

### Pre-gate exceptions (each needs approval before it is used)

| Exception           | Credential                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Rules                                                                                                                                                                                                                                                                 | Approved    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| P0-04 domains spike | **Default:** an Account API token on the **development** account with Zone Read, SSL and Certificates Edit and DNS Edit on the named test zones only, no Workers Scripts Edit, lifetime 7 days at most. **Only if truly needed:** a production-account token with Zone Read plus SSL and Certificates Edit on one named zone, no DNS Edit on `alahillah.com`, no account-level Workers permissions, lifetime 7 days at most, approved by the other developer | Human-run only, in a terminal that does not run Claude Code. Enter with `read -rs`, `export` for that session, `unset` afterwards, revoke when the spike ends. Never written to disk or `.dev.vars`, never stored in GitHub. Record token ID, dates and approver here | _to record_ |
| P1-04 migrations    | None. Apply migrations to the **dev** project only; the production database has no data before launch                                                                                                                                                                                                                                                                                                                                                        | The production `migrate` workflow arrives with the launch gate                                                                                                                                                                                                        | n/a         |
| P1-11 demo pipeline | None in the production account. The `demo` workflow uses `CF_DEV_API_TOKEN` and the dev bucket (ADR-0012)                                                                                                                                                                                                                                                                                                                                                    | Demos never touch production KV or R2                                                                                                                                                                                                                                 | n/a         |

## 3. Cloudflare Worker secrets (`alahillah-api`)

Set by a human in the Cloudflare dashboard (Workers → Settings → Variables and Secrets). Laptops have no write login, and putting a copy in GitHub before the gate is not allowed. The production `router` Worker holds no secrets: it uses KV and R2 bindings. The development deployments (`alahillah-api-dev`, `alahillah-router-dev`) are in section 3b.

| Secret (name)           | Service   | Scope and permissions                                                                                                                                                                | Rotation (proposed)     | Who can rotate                                     | Status           |
| ----------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------- | -------------------------------------------------- | ---------------- |
| `SUPABASE_SECRET_KEY`   | Supabase  | Its own named secret key `api-worker`. Bypasses RLS. Used only by `submit_request` and the cron jobs                                                                                 | Every 12 months         | Supabase organization owner                        | Planned (P1-05)  |
| `TURNSTILE_SECRET_KEY`  | Turnstile | Secret of the shared form widget. With more than one widget the Worker gets one per group (for example `TURNSTILE_SECRET_PROD_01`); P1-05 decides                                    | Every 12 months         | Cloudflare member with Turnstile access            | Planned (P1-05)  |
| `RESEND_API_KEY`        | Resend    | Sending access key `api-worker-prod`, restricted to the production sending domain                                                                                                    | Every 90 days           | Any Resend team member                             | Planned (P1-13)  |
| `DEEPL_API_KEY`         | DeepL     | Translate key. Plan undecided (P1-05). Text sent must never include personal data                                                                                                    | Every 12 months         | DeepL account owner                                | Deferred (P1-05) |
| `GITHUB_DISPATCH_TOKEN` | GitHub    | Fine-grained personal access token on **this one repository**, permission **Actions: write** only. Starts the `catalog-update` workflow with `workflow_dispatch`. See the note below | Expiry 6 months at most | The person who created it (it belongs to a person) | Planned (P1-05)  |

**What `GITHUB_DISPATCH_TOKEN` can really do.** Actions: write lets its holder dispatch **any** `workflow_dispatch` workflow in the repository on **any ref**, cancel and re-run runs, disable workflows, and delete runs and logs. Runs it starts show its owner as the actor, which defeats "restricted to maintainers" and "records who ran it" (plan §18.3). It stops working when its owner leaves the organization. A personal token cannot be told apart from its owner, so "refuse that actor" does not work with it. **P0-05 must choose before P1-05 stores any dispatch credential:**

- **A GitHub App** (recommended): a distinct `[bot]` actor, no personal owner, and a short-lived installation token limited to `actions: write`. The App ID and private key replace this row.
- **No GitHub credential in the Worker:** a scheduled workflow polls Supabase for changed sites and starts `catalog-update` itself.

Whichever is chosen: `publish`, `rollback` and `rebuild` refuse the automation actor and require `github.ref == 'refs/heads/main'`, and `catalog-update` validates its site input. A personal token is acceptable only for the P0-05 spike, on development resources.

### 3b. Development Worker secrets (`alahillah-api-dev`, `alahillah-router-dev`)

Demo forms post to `alahillah-api-dev` in test mode (ADR-0012), so it needs real development values, not dummies. Set by a human in the development account's dashboard.

| Secret (name)                              | Service            | Scope and permissions                                                                                                                                                              | Rotation (proposed)                                                     | Who can rotate                          | Status             |
| ------------------------------------------ | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------- | ------------------ |
| `SUPABASE_SECRET_KEY`                      | Supabase           | Its own named key `api-worker-dev` on the **dev** project. Demo submissions are stored there with `is_test = true`, so it bypasses RLS on prospect data                            | Every 12 months                                                         | Supabase organization owner             | Planned (P1-05)    |
| `TURNSTILE_SECRET_KEY`                     | Turnstile          | Secret of the real `alahillah-forms-preview` widget. Public demo forms need real bot protection; the dummy secret is for local tests only                                          | Every 12 months                                                         | Cloudflare member with Turnstile access | Planned (P1-05)    |
| `RESEND_API_KEY`                           | Resend             | Sending access key for the **dev** sending domain only, if demos send notifications                                                                                                | Every 90 days                                                           | Any Resend team member                  | Optional (P1-13)   |
| `DEMO_COOKIE_SECRET` _proposed_            | none (HMAC secret) | Signs the password cookie of a protected demo (P0-04 acceptance criterion 3). Lives in `alahillah-router-dev`                                                                      | Every 12 months                                                         | Cloudflare member                       | Planned (P0-04)    |
| `GITHUB_DISPATCH_TOKEN` (P0-05 spike only) | GitHub             | Fine-grained personal access token on this one repository, **Actions: write** only. Lives only in `alahillah-api-dev`, never on a laptop. Replaced by P0-05's decision (section 3) | Expiry 30 days at most; revoked when P0-05 ends; token ID recorded here | The developer who owns it               | Spike only (P0-05) |

**Precondition before any demo form stores a real submission** (P1-05, P1-11): either keep real submissions out of the dev project (for example, send them only to the test inbox), or, after the launch gate, move `SUPABASE_DEV_*` and `CF_DEV_API_TOKEN` into a GitHub environment limited to `main` and purge `is_test` rows within a short period. Until then the dev project must hold no real personal data, because every branch workflow can reach it.

Open for P1-05 and P1-11 (tracked in the P0-00 prompt under Follow-ups):

- How long test submissions are kept (purge `is_test` rows), because demo forms may collect real visitors' personal data (UAE PDPL).
- A cap on test-inbox notifications, and a separate Resend account or the Pro plan before demos reach prospects: demo-form spam shares the 100-a-day quota with production login codes.
- Which Supabase project a demo reads its catalog from.

## 4. Supabase dashboard (per project)

| Secret                            | Service   | Scope and permissions                                                                                            | Rotation (proposed) | Who can rotate              | Status                              |
| --------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------- | ------------------- | --------------------------- | ----------------------------------- |
| SMTP password                     | Resend    | Sending access key restricted to that environment's sending domain: `supabase-smtp-prod`, or `supabase-smtp-dev` | Every 90 days       | Any Resend team member      | Planned (before real owners log in) |
| CAPTCHA secret (optional)         | Turnstile | Secret of the widget used for auth sign-in                                                                       | Every 12 months     | Cloudflare member           | Optional                            |
| Send Email hook secret (optional) | Supabase  | `v1,whsec_…` signing secret if the hook is used                                                                  | Every 12 months     | Supabase organization owner | Optional (P0-02 or P1-13)           |

## 5. Developer laptops

Untracked and gitignored. A laptop holds **no production secret and no hosted-project Supabase secret key** (CLAUDE.md rule 5). The only secret key on a laptop is the one the **local** Supabase stack prints.

`apps/api/.dev.vars`, variable by variable (the names come from `apps/api/.dev.vars.example`):

| Variable                | What goes in it locally                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------ |
| `SUPABASE_URL`          | The local stack URL printed by `supabase start`. Never a hosted project                    |
| `SUPABASE_SECRET_KEY`   | The local stack's secret key from `supabase start`. Never a hosted project's key           |
| `TURNSTILE_SECRET_KEY`  | Cloudflare's published always-pass **test** secret. Never a real widget secret             |
| `RESEND_API_KEY`        | Empty. Email is mocked or logged locally                                                   |
| `DEEPL_API_KEY`         | Empty. Translation is mocked                                                               |
| `GITHUB_DISPATCH_TOKEN` | Empty. Dispatch is mocked. There is no development version of this token; never a real one |

Everything else on a laptop:

| Item                                               | Holds                                                                     | Rule                                                                                                                                                                                                                                                                           |
| -------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/portal/.env.local`, `apps/studio/.env.local` | Supabase URL and **publishable** key: the local stack, or the dev project | The publishable key is public by design, but keep it out of screenshots. At launch, staff editing live catalogs in the local studio switch to the production URL and publishable key, deliberately, in P1-07                                                                   |
| Wrangler login (OS keychain)                       | OAuth token with `account:read user:read` only                            | Log in with `--use-keyring`. Never set `CLOUDFLARE_API_TOKEN` in a shell profile or `.env`, because it overrides the login and makes a laptop a deployer                                                                                                                       |
| GitHub CLI login (OS keychain)                     | Token for `gh`                                                            | Never run `gh auth token` in a Claude session                                                                                                                                                                                                                                  |
| P0-04 spike token (only while the spike runs)      | One scoped, short-lived Cloudflare token (section 2, pre-gate exceptions) | In one terminal session only, not a shell that runs Claude Code. Never in `.dev.vars`, a file or a shell profile. Revoked when the spike ends                                                                                                                                  |
| Supabase CLI                                       | Nothing. Not logged in                                                    | Use the local stack (`supabase start`). Hosted dev work (`db push`, key checks) runs in a CI workflow that holds `SUPABASE_DEV_ACCESS_TOKEN`. A laptop token that can link a project can also read its secret key (Supabase research note, Q8), which CLAUDE.md rule 5 forbids |

## 6. Company password vault

Apple Passwords, a shared group (proposed name `Al Ahillah`) with both developers.

| Item                                                                                         | Rotation (proposed)                       | Who can rotate              |
| -------------------------------------------------------------------------------------------- | ----------------------------------------- | --------------------------- |
| Admin mailbox password and 2FA backup codes (Resend, DeepL)                                  | At every offboarding, and once a year     | Either developer            |
| Supabase database passwords (dev, prod)                                                      | Every 12 months, and at every offboarding | Supabase organization owner |
| Cloudflare 2FA backup codes (the registrar is Cloudflare, so they also protect both domains) | Regenerate at every offboarding           | Developer A (login owner)   |
| Resend and DeepL owner logins                                                                | At every offboarding                      | Either developer            |

## 7. Not secrets

These are configuration. They may appear in `apps/portal` and `apps/studio` configuration, in GitHub _variables_ and in the runbook. They must **not** appear in `sites/`, `templates/`, `apps/site-renderer` or any site build (CLAUDE.md rule 9).

| Name                                                                | Why it is safe                                                                              |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `SUPABASE_URL`, project refs, region                                | Public addresses                                                                            |
| `sb_publishable_…` (Supabase publishable key)                       | Public by design. RLS protects the data                                                     |
| Turnstile **site** keys, and Cloudflare's published test keys       | Public by design. They share the `0x…` prefix with secrets, so a scanner must not flag them |
| `CLOUDFLARE_ACCOUNT_ID`, zone IDs, R2 bucket and KV namespace names | Identifiers, not credentials                                                                |
| Resend sending domains, DMARC record                                | Public DNS                                                                                  |

## 8. Never create or use

- Supabase legacy `anon` and `service_role` keys and the legacy JWT secret: disable them.
- Cloudflare Global API Key (`cfk_…`), and a Wrangler OAuth login with all default scopes on a laptop.
- Classic (full-access) Supabase personal access tokens, for CI or laptops. Use scoped, expiring tokens.
- Resend `full_access` keys for runtime use. Use domain-restricted Sending access keys.
- Any card or payment detail of a customer. The platform never stores payment data.

## 9. Scanner coverage

`pnpm check:secrets` (run in `pnpm verify`, in the pre-commit hook and in CI) blocks `.env` and `.dev.vars` files and these patterns: Supabase `sb_secret_`, Supabase `service_role` JWTs, private key blocks, AWS access keys, GitHub `ghp_`/`gho_`/`ghu_`/`ghs_`/`ghr_` tokens, Resend `re_` keys and live Stripe-style keys.

Known weaknesses, checked on 2026-09-29 with synthetic strings:

- The `service_role` JWT pattern matches only one of the three base64 alignments. It **misses a realistically shaped legacy key** (`{"iss":"supabase","ref":"…","role":"service_role",…}`), where `service_role` sits at payload offset 55.
- It does **not** detect: GitHub fine-grained tokens (`github_pat_…`, the format of `GITHUB_DISPATCH_TOKEN`), Cloudflare tokens (`cfat_…`, `cfut_…`, `cfk_…`), Supabase personal access tokens (`sbp_…`), `whsec_…` hook secrets, Postgres URLs with an embedded password, R2 S3 access keys, DeepL keys (`…:fx`) and Turnstile secrets (`0x…`).
- The Resend `re_` pattern may be stricter than the real key format (the format is unverified).
- "Private key blocks" covers only unencrypted RSA, EC, OpenSSH and plain `PRIVATE KEY` headers. `ENCRYPTED PRIVATE KEY`, `DSA` and `PGP PRIVATE KEY BLOCK` are not matched.
- The AWS pattern catches access key IDs (`AKIA...`), not secret access keys.
- The pre-commit hook scans the working-tree file, not the staged content. Files over 2 MB and `.pdf`, `.zip` and image files are skipped.

Do not rely on the scanner for these. Do not commit them, and use your own eyes on the diff. Adding the patterns, with tests, is tracked in the P0-00 prompt under Follow-ups.
