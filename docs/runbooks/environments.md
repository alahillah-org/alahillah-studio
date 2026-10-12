# Environments and accounts runbook

Created by P0-00 on 2026-09-29. Evidence: [GitHub](../research/2026-09-29-p0-00-github.md), [Supabase, Resend, DeepL](../research/2026-09-29-p0-00-supabase-resend-deepl.md), [Cloudflare](../research/2026-09-29-p0-00-cloudflare.md). Decisions: [ADR-0011](../adr/0011-github-free-until-launch.md) (GitHub Free until launch) and [ADR-0012](../adr/0012-cloudflare-prod-and-dev-accounts.md) (two Cloudflare accounts). Secret names, stores and rotation: [secrets-inventory.md](secrets-inventory.md).

Fill in the blanks as each account is created. A blank reads _to record_. Tick a 2FA box only after you have checked it yourself.

## 1. Rules

- **This file holds names and non-secret identifiers only.** Secret values never go into git, chat, screenshots or tickets.
- Humans paste secrets straight into a dashboard, a hidden prompt (`gh secret set NAME`) or a local untracked file (`.dev.vars`, `.env.local`). Claude never asks for, reads, prints or stores a secret value.
- If a secret is pasted into chat or committed, treat it as leaked. Rotate it now (section 8), even if the commit is later removed.
- **No production keys on developer laptops, and no hosted Supabase secret key at all** (CLAUDE.md rule 5). A laptop holds only: the local Supabase stack's own keys (printed by `supabase start`), publishable keys, Cloudflare's dummy test keys, a read-only Wrangler login, and the GitHub CLI login. The only exception is a P0-04 spike credential under the rules in section 7. Details per variable are in [secrets-inventory.md](secrets-inventory.md#5-developer-laptops).
- Turn on 2FA (authenticator app plus a backup; a security key where offered) before doing anything else in a new account.
- Until the launch gate (section 7), **no production secret is stored in GitHub**. Every development secret stored in GitHub has `DEV` in its name.
- Branch workflows (`validate`, `demo`, spikes) only ever hold **development-account** tokens (ADR-0012).
- Development credentials in GitHub are acceptable only while the dev Supabase project holds **no real personal data**. Before any demo form stores a real visitor's submission, the precondition in [secrets-inventory.md](secrets-inventory.md#3b-development-worker-secrets-alahillah-api-dev-alahillah-router-dev) must be met.

## 2. People and shared accounts

| Role                   | Who             | Notes                                                                                                                                                                                      |
| ---------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Developer A            | Muhammad Basith | GitHub login: `alahillah`. Owns the existing Cloudflare account (the login is an iCloud address, not on alahillah.com, as Cloudflare recommends; the address is in the vault, not in git). |
| Developer B            | May Phoo Wai    | GitHub login: `MayPhoo-GitHub`. Second Super Administrator on both Cloudflare accounts, so the company is never locked out by one lost login.                                              |
| Shared admin mailbox   | in the vault    | Login for Resend and DeepL when they are created. A real mailbox both developers can open, not a distribution list. Not used for Cloudflare (see Developer A).                             |
| Company password vault | Apple Passwords | A shared group, proposed name `Al Ahillah`, with both developers. Holds 2FA backup codes, the admin mailbox password and database passwords. Never the repository.                         |

"Admin mailbox" is the login that owns the Resend and DeepL accounts. It is not a portal "owner" (a customer's login).

## 3. Services (plan §8)

Plans marked "→" change at the gate named in section 7.

| Service                               | Owner and admins                                                                                                                    | Plan                                                                             | Region                                                                 | Purpose                                                                                                                                | Who has access          | 2FA confirmed                                  | Status                                                                     |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ---------------------------------------------- | -------------------------------------------------------------------------- |
| GitHub org `alahillah-org`            | Al Ahillah. Owners: `alahillah` (A) and `MayPhoo-GitHub` (B)                                                                        | Free → Team at the launch gate                                                   | n/a                                                                    | Code, designs, Actions, Dependabot                                                                                                     | A, B                    | ☑ A ☑ B (org requires 2FA; checked 2026-09-30) | Created; Dependabot alerts and security updates on                         |
| Supabase org "Al Ahillah Production"  | Al Ahillah. Owners: A and B                                                                                                         | Free → Pro before the first live site                                            | `eu-central-1` (Frankfurt)                                             | Production database, logins, photos (`alahillah-prod`)                                                                                 | A, B                    | ☑ A ☐ B                                        | Project created                                                            |
| Supabase org "Al Ahillah Development" | Al Ahillah. Owners: A and B                                                                                                         | Free                                                                             | `eu-central-1` (Frankfurt)                                             | Development and spikes (`alahillah-dev`)                                                                                               | A, B                    | ☑ A ☐ B                                        | Project created                                                            |
| Cloudflare account "Al Ahillah"       | Developer A's login (Super Administrator); Developer B member since 2026-10-01 (role set by invite; Wrangler shows membership only) | Free → Workers Paid ($5) before the first customer hostname                      | Global. R2 location: production buckets decided in P1-11               | **Production:** agency zone, customer zones, Workers, KV, R2                                                                           | A, B                    | ☑ A ☐ B                                        | Exists (holds `alahillah.com`); renamed `Al Ahillah` on 2026-09-30         |
| Cloudflare account "Al Ahillah Dev"   | Developer A's login; Developer B as Super Administrator                                                                             | Free                                                                             | Global                                                                 | **Development:** preview zone, demos, spikes, preview Turnstile widget                                                                 | A, B                    | ☑ A ☐ B                                        | Created (holds `a-hillah.com`)                                             |
| Cloudflare zones                      | `alahillah.com`: production. `a-hillah.com`: development                                                                            | Free zone plan                                                                   | Global                                                                 | Agency domain and preview domain                                                                                                       | Same                    | n/a                                            | `alahillah.com` Active; `a-hillah.com` moved to dev on 2026-09-30          |
| Cloudflare R2                         | Production and dev accounts                                                                                                         | Free allowance (10 GB). Needs a card on file                                     | Dev bucket: location hint `weur` (P0-03). Production: P1-11            | Site releases, backups (production); demo releases (dev)                                                                               | Same                    | n/a                                            | Enabled in production 2026-09-30 and in dev 2026-10-01 (P0-03)             |
| Cloudflare for SaaS                   | Production account                                                                                                                  | 100 hostnames free, then $0.10 each                                              | Global                                                                 | Custom hostnames for customers who keep their DNS                                                                                      | Same                    | n/a                                            | Off (P0-04)                                                                |
| Cloudflare Turnstile                  | Production (customer sites), dev (preview)                                                                                          | Free (20 widgets, 10 hostnames per widget)                                       | Global                                                                 | Form spam protection                                                                                                                   | Same                    | n/a                                            | Code ready (P1-05); widgets created by hand (runbook workers.md section 3) |
| Resend                                | Admin mailbox                                                                                                                       | Free → Pro ($20) at about 70 emails a day sustained                              | Sending region Ireland (`eu-west-1`). Account data is stored in the US | Transactional email from `mail.alahillah.com`, and login codes through SMTP                                                            | Admin mailbox, A, B     | ☐ each member                                  | Not created                                                                |
| DeepL API                             | Admin mailbox                                                                                                                       | None for now (Developer: $0, 1M characters in total; Growth: about €29.75/month) | Vendor-managed                                                         | Translate button (drafts only)                                                                                                         | Admin mailbox           | ☐ each member                                  | Deferred: Arabic written by people in Phase 1 (decision 2026-10-05, P1-05) |
| Domains                               | Al Ahillah, registered with Cloudflare Registrar (`alahillah.com` in production, `a-hillah.com` in dev)                             | At-cost `.com` renewal, about $10 each per year                                  | n/a                                                                    | `alahillah.com` (agency), `a-hillah.com` (preview)                                                                                     | A, B through Cloudflare | Through the Cloudflare login                   | Both registered 2026-07-04, expire 2027-07-04, auto-renew on               |
| Zoho Mail (existing)                  | _to record_                                                                                                                         | _to record_                                                                      | _to record_                                                            | Company mailboxes on `alahillah.com` (MX, SPF, DKIM, DMARC records in the Cloudflare zone). Must keep working through every DNS change | _to record_             | ☐ each member                                  | In use                                                                     |

Monitoring and uptime tools from plan §26 (Sentry and others) are added here when chosen. "Staff MFA" is partly deferred: Supabase's organization-wide "Require MFA" needs Pro, so until then each developer's MFA is checked by hand (section 6.2).

## 4. Non-secret identifiers

Record values only. Supabase publishable keys are public by design, but keep them out of screenshots.

### GitHub

| Item         | Value                                                                               |
| ------------ | ----------------------------------------------------------------------------------- |
| Organization | `alahillah-org`                                                                     |
| Repository   | `alahillah-org/alahillah-studio` (private)                                          |
| Developers   | `alahillah` (A, owner), `MayPhoo-GitHub` (B, owner)                                 |
| Environments | none until the launch gate. Planned: `dev`, `production` (deployment branch `main`) |

### Supabase

| Item                              | Production                                                                                        | Development                                                                                       |
| --------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Organization                      | Al Ahillah Production                                                                             | Al Ahillah Development                                                                            |
| Project name                      | `alahillah-prod`                                                                                  | `alahillah-dev`                                                                                   |
| Project ref                       | `ulzacfzmhlvfbuttirsu`                                                                            | `mrsjqgslrndoyxflrnkq`                                                                            |
| Project URL                       | `https://ulzacfzmhlvfbuttirsu.supabase.co`                                                        | `https://mrsjqgslrndoyxflrnkq.supabase.co`                                                        |
| Region (must read `eu-central-1`) | Central EU (Frankfurt), dashboard label; database host in AWS `eu-central-1` (checked 2026-09-30) | Central EU (Frankfurt), dashboard label; database host in AWS `eu-central-1` (checked 2026-09-30) |
| Plan                              | Free (Pro before first live site)                                                                 | Free                                                                                              |

### Cloudflare

| Item                 | Production account `Al Ahillah`                                                                                                                                                                               | Development account `Al Ahillah Dev`                                                                                                                                                                                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account ID           | `232eb72ed717d760071d1f57981e3ebd`                                                                                                                                                                            | `488b79677e487128ef355c3e54b2faed`                                                                                                                                                                                                                                                                                      |
| Zone (name, zone ID) | `alahillah.com`, `d1fc88af2c4d1a3a44975e0abec2d85c`                                                                                                                                                           | `a-hillah.com`, `e95945e81fcd66e5e5060fd5828598d0`                                                                                                                                                                                                                                                                      |
| Workers              | planned: `alahillah-router`, `alahillah-api` (at `api.alahillah.com`, from the launch gate), `alahillah-portal` (at `portal.alahillah.com`, from the launch gate; [owner-onboarding.md](owner-onboarding.md)) | `alahillah-router-dev` (deployed 2026-10-01, P0-03); `alahillah-api-dev` at `alahillah-api-dev.alahillah-dev.workers.dev` (P0-05; forms and cron from P1-05); `alahillah-portal-dev` at `alahillah-portal-dev.alahillah-dev.workers.dev` (P1-14; deployed by `deploy-portal` once the `PORTAL_DEV_*` variables are set) |
| KV namespace         | planned: `alahillah-routes`                                                                                                                                                                                   | `alahillah-routes-dev`, ID `832e277a21044de3a70099e150268a5a` (2026-10-01)                                                                                                                                                                                                                                              |
| R2 buckets           | planned: `alahillah-sites`, `alahillah-backups`                                                                                                                                                               | `alahillah-sites-dev` (location hint `weur`, public access off, 2026-10-01)                                                                                                                                                                                                                                             |
| Turnstile (planned)  | `alahillah-forms-prod-01`, `-02` …                                                                                                                                                                            | `alahillah-forms-preview`                                                                                                                                                                                                                                                                                               |
| Hostnames            | first level only, for example `api.alahillah.com`                                                                                                                                                             | workers.dev subdomain `alahillah-dev`: router at `alahillah-router-dev.alahillah-dev.workers.dev`; later first level under `a-hillah.com`                                                                                                                                                                               |

Planned names are final only when the prompt that creates them merges (P0-03, P0-04, P1-05, P1-11). Universal SSL covers `name.a-hillah.com` but **not** `a.b.a-hillah.com`. Keep demo and dev hostnames one level deep.

### Domains

Checked with public DNS and WHOIS on 2026-09-30. Auto-renew confirmed on for both by Developer A.

| Item                 | `alahillah.com` (agency)                                                                                                                                                                                                                                | `a-hillah.com` (preview)                                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Registrar            | Cloudflare Registrar, production account                                                                                                                                                                                                                | Cloudflare Registrar, **dev** account (moved 2026-09-30)                                                                                        |
| Registered / expires | 2026-07-04 / 2027-07-04                                                                                                                                                                                                                                 | 2026-07-04 / 2027-07-04                                                                                                                         |
| Auto-renew           | on                                                                                                                                                                                                                                                      | on                                                                                                                                              |
| Nameservers          | `kia.ns.cloudflare.com`, `tony.ns.cloudflare.com`                                                                                                                                                                                                       | `mira.ns.cloudflare.com`, `peyton.ns.cloudflare.com` (the registry shows them since the move; resolvers may show the old pair for up to 2 days) |
| DNSSEC               | off                                                                                                                                                                                                                                                     | off                                                                                                                                             |
| Records in use       | Zoho Mail (MX `mx.zoho.com`, `mx2`, `mx3`; SPF `include:zohomail.com`; DKIM selector `zmail`; DMARC `p=none`), and the apex serves a small placeholder page titled "Al Ahillah · الأهلّة" (to be replaced by the agency site; see the P0-00 Follow-ups) | none yet; add the no-email records in section 6.3, step 7                                                                                       |

### Email and translation

| Item                      | Value                                                                                                                                                                       |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sending subdomain (prod)  | `mail.alahillah.com` (planned)                                                                                                                                              |
| Sending subdomain (dev)   | `mail.a-hillah.com` (planned), only if dev needs real mail                                                                                                                  |
| DMARC record              | `_dmarc.alahillah.com` already exists: `p=none`, reports to `dmarc@alahillah.com`. Keep exactly one DMARC record                                                            |
| Test inbox for demo forms | `test-inbox@alahillah.com` (Zoho group, both developers; `TEST_INBOX`). Staff alerts: `alerts@alahillah.com` (`STAFF_ALERT_EMAIL`). Since 2026-10-12, workers.md section 10 |
| DeepL plan and endpoint   | None: translate deferred (P1-05, 2026-10-05)                                                                                                                                |

## 5. Where secrets live

Names only. Scope, rotation and owner are in [secrets-inventory.md](secrets-inventory.md). Convention: every development secret **stored in GitHub** has `DEV` in its name, so a production secret can never be shadowed by, or confused with, a repository-level one. Worker secrets keep the same names in each Cloudflare account, because the code reads one name.

| Store                                                                                | Holds (names)                                                                                                                                                                                                                                                                                                                              | When                    |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------- |
| GitHub repository secrets                                                            | `CF_DEV_API_TOKEN`, `CF_DEV_KV_TOKEN`, `R2_DEV_ACCESS_KEY_ID`, `R2_DEV_SECRET_ACCESS_KEY`, `SUPABASE_DEV_SECRET_KEY`, `SUPABASE_DEV_DB_PASSWORD`, `P0_05_OWNER_EMAIL` (spike); variables `SUPABASE_DEV_POOLER_HOST`, `P0_05_FORCE_FAIL`                                                                                                    | From P0-02 / P0-03      |
| GitHub environment `production`                                                      | `CF_TOKEN_DEPLOY_WORKERS`, `CF_TOKEN_PUBLISH_KV`, `R2_SITES_ACCESS_KEY_ID`, `R2_SITES_SECRET_ACCESS_KEY`, `R2_BACKUPS_ACCESS_KEY_ID`, `R2_BACKUPS_SECRET_ACCESS_KEY`, `CF_TOKEN_DOMAINS`, `SUPABASE_SECRET_KEY`, `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`                                                                           | After the launch gate   |
| Cloudflare Worker secrets (`alahillah-api`)                                          | `SUPABASE_SECRET_KEY`, `TURNSTILE_SECRET_<GROUP>` (one per widget), `GITHUB_APP_PRIVATE_KEY` (ADR-0013), `RESEND_API_KEY` and `RESEND_WEBHOOK_SECRET` (P1-13). Set by a human in the dashboard                                                                                                                                             | Launch gate             |
| Cloudflare Worker secrets, dev account (`alahillah-api-dev`, `alahillah-router-dev`) | `SUPABASE_SECRET_KEY`, `TURNSTILE_SECRET_PREVIEW`, `RESEND_API_KEY` and `RESEND_WEBHOOK_SECRET` (optional; workers.md section 10.3), `DEMO_COOKIE_SECRET`; `GITHUB_APP_PRIVATE_KEY` from the P0-05 spike (ADR-0013). See [secrets-inventory.md](secrets-inventory.md#3b-development-worker-secrets-alahillah-api-dev-alahillah-router-dev) | From P0-04 / P1-05      |
| Supabase dashboard (per project)                                                     | SMTP password (a Resend key); optional CAPTCHA secret; optional Send Email hook secret                                                                                                                                                                                                                                                     | When custom SMTP is set |
| Developer laptop (untracked, local values only)                                      | `apps/api/.dev.vars`, `apps/portal/.env.local`, `apps/studio/.env.local`                                                                                                                                                                                                                                                                   | Always                  |
| Laptop keychain                                                                      | Wrangler OAuth login (read-only scopes), GitHub CLI login                                                                                                                                                                                                                                                                                  | Always                  |
| Company password vault (Apple Passwords)                                             | Cloudflare 2FA backup codes (they also protect both domains), admin mailbox password, database passwords                                                                                                                                                                                                                                   | Always                  |

Example, in words: GitHub environment `production` → `SUPABASE_SECRET_KEY`.

## 6. Setup checklists

Tags: **[H]** a human must do it (login, card or secret). **[C]** Claude can check it without any secret.

### 6.1 GitHub (now, on Free)

1. [H] Install and sign in to the GitHub CLI. Claude never sees the token.
   - Developer A's Mac has no Homebrew, so gh 2.101.0 was installed from the official release zip (`github.com/cli/cli/releases`, SHA-256 checked against the published checksums) into `~/.local/bin`. Add `export PATH="$HOME/.local/bin:$PATH"` to `~/.zshrc`. With Homebrew, `brew install gh` does the same.
   ```bash
   gh auth login --web --git-protocol ssh
   gh auth status
   ```
2. [H] The organization checks in steps 3 and 4 need an organization owner and the `admin:org` scope. Without it the fields print `null`. Add the scope now and drop it when you have finished:
   ```bash
   gh auth refresh -h github.com -s admin:org
   # afterwards
   gh auth refresh -h github.com -r admin:org
   ```
3. [C] Confirm the repository is private and see the organization plan:
   ```bash
   gh repo view alahillah-org/alahillah-studio --json visibility
   gh api orgs/alahillah-org --jq '.plan.name'
   ```
4. [H] Organization settings: require 2FA for all members, make both developers **owners**, set base member permission to **No permission**, limit changing repository visibility to owners, and turn **off** "Allow forking of private repositories". Then check:
   ```bash
   gh api orgs/alahillah-org --jq .two_factor_requirement_enabled
   gh api 'orgs/alahillah-org/members?filter=2fa_disabled' --jq length
   ```
   Expect `true` and `0`. Tick "2FA confirmed" for GitHub in section 3.
   - **Done 2026-09-30:** plan `free`, 2FA required, 0 members without 2FA, owners `alahillah` and `MayPhoo-GitHub`, base permission `none`, forking of private repositories off. The API ignores the visibility setting, so it was set in the web UI (Org Settings → Member privileges → Repository visibility change); checked: only owners can change visibility.
5. [H] Enable Dependabot alerts and security updates (version updates already run from `.github/dependabot.yml`):
   ```bash
   gh api --method PUT repos/alahillah-org/alahillah-studio/vulnerability-alerts
   gh api --method PUT repos/alahillah-org/alahillah-studio/automated-security-fixes
   gh api repos/alahillah-org/alahillah-studio/automated-security-fixes
   ```
   Keep the **Dependabot secrets** store empty. Dependabot pull requests can read it.
   - **Done 2026-09-30:** alerts on (204), security updates `enabled: true`.
6. [H] Optional, recommended: squash-only merges and automatic branch cleanup.
   ```bash
   gh api --method PATCH repos/alahillah-org/alahillah-studio \
     -F allow_squash_merge=true -F allow_merge_commit=false -F allow_rebase_merge=false \
     -F delete_branch_on_merge=true
   ```
   - **Done 2026-09-30:** squash only, branches deleted after merge.
7. [C] Check the token defaults: `gh api repos/alahillah-org/alahillah-studio/actions/permissions/workflow` should show `default_workflow_permissions: read` and `can_approve_pull_request_reviews: false`. Never allow Actions to approve pull requests. **Checked 2026-09-30:** both as expected.
8. [H] Repository Settings → Actions → General: keep "Run workflows from fork pull requests" **off**. In the organization's personal access token policy, require approval for fine-grained tokens and set a maximum lifetime, if the Free plan offers it (unverified; note the result here).
9. [H] Close Dependabot PR #1 (`@types/node` 26.x) after this branch merges. The new `ignore` rule stops it coming back.
10. **Not possible on Free (private repo):** rulesets, required checks, environments. See section 7.
11. [H] **The catalog-dispatch GitHub App** (P0-05, ADR-0013). Organization settings → Developer settings → GitHub Apps → New GitHub App:
    - name `alahillah-catalog-dispatch` (the dev spike's App; production gets its own at the launch gate), homepage the repository URL, **Webhook → Active off**, no callback URL;
    - repository permissions: **Actions: Read and write** only (Metadata read is added automatically); "Only on this account";
    - Install App → **Only select repositories** → `alahillah-studio`;
    - generate a private key and move the downloaded file at once from Downloads (Time Machine backs it up) to a folder that iCloud and Time Machine do not back up (for example a new folder under `/private/tmp`). Convert it once with `openssl pkcs8 -topk8 -inform PEM -in <key>.pem -outform PEM -nocrypt -out app-key-pkcs8.pem` and paste it as the Worker secret `GITHUB_APP_PRIVATE_KEY` (section 6.3). Then, in Terminal, delete both files with `rm <key>.pem app-key-pkcs8.pem` (Finder only moves them to the Trash) and clear the clipboard with `pbcopy </dev/null`;
    - check that the App lists exactly one private key (App settings → General → Private keys) and record its SHA256 fingerprint below;
    - record here, not secret: client ID `Iv23liZp1QV0mVib9wiv` (App ID `5166466`), installation ID `167293185` (repository selection: `alahillah-studio` only; permissions checked with `gh api orgs/alahillah-org/installations`: `actions: write`, `metadata: read`, no events), bot user `alahillah-catalog-dispatch[bot]` ID `337060757`; created 2026-10-02 (`gh api '/users/alahillah-catalog-dispatch%5Bbot%5D' --jq .id`), key fingerprint `SHA256:CxnlnmUGsFIaXugCP3nFfcYzve2x/KhMI790rawI5EQ=` (checked 2026-10-04 in the App settings: exactly one private key, webhook inactive, no client secrets). The client and installation IDs go into `apps/api/wrangler.jsonc` (`env.dev.vars`), the bot user ID into `catalog-update.yml` (`ALLOWED_ACTOR_IDS`).

### 6.2 Supabase (two organizations)

Decided: production and development live in **separate organizations**, so Supabase costs $25/month once production is on Pro. One Pro organization holding both would cost about $35/month.

1. [H] Each developer checks for other active **free** Supabase projects they own or administer, and pauses them. Free organizations allow 2 active free projects, counted across all their Owners and Admins. Both developers are Owners of both organizations, so any outside free project blocks step 4.
2. [H] Each developer turns on MFA for their own Supabase account, with a second authenticator app as backup (Supabase cannot recover an account that loses every factor).
3. [H] Create the organizations "Al Ahillah Production" and "Al Ahillah Development". Invite the other developer as **Owner** in both.
4. [H] Create `alahillah-prod` in Production and `alahillah-dev` in Development. For each:
   - Region: the specific **Central EU (Frankfurt)** entry (`eu-central-1`), **not** the general "Europe" group, which can resolve to London or Zurich. The region cannot be changed later.
   - Database password: generate in the password manager. Never in chat or git.
   - Data API: leave enabled. If "Automatically expose new tables" is shown, leave it **unchecked**. Turn on automatic RLS if offered.
   - A Free project pauses after 7 idle days. Resume it from the dashboard (possible for up to a year). Do not depend on the hosted dev project for CI: use the local stack.
5. [H] Record the project refs, URLs and regions in section 4. [C] Claude checks that each region reads `eu-central-1`.
6. [H] Settings → API Keys: confirm a publishable key exists. If legacy `anon` and `service_role` keys are listed, **disable** them (reversible). Do not create or copy a secret key yet; P0-02 and P1-05 create one named key per consumer.
7. [H] Settings → JWT Keys: confirm the current signing key is asymmetric (ES256 or RS256). If the legacy HS256 secret is current, use "Migrate JWT secret", then rotate.
8. [H] Authentication settings on both projects:
   - Email provider on. Every other provider off. Anonymous sign-ins off.
   - "Allow new users to sign up": off for owners (invite-only). Confirm email: on.
   - Email OTP expiration 900–1800 seconds (1 hour at most). OTP length 6; code must not hard-code 6, the range is 6 to 10.
   - Multi-factor: **TOTP enroll and verify enabled**. Phone MFA **off** (it is a $75/month add-on).
   - Staff passwords: minimum length 12. Turn on leaked-password protection once on Pro.
   - URL configuration: exact redirect URLs only, no `**` wildcards in production.
9. [H] **Set up custom SMTP first (section 6.4): since 2026 the hosted dashboard only lets you edit templates once custom SMTP is configured** (P0-05; until then owners get the default sign-in link and no code). Then Authentication → Email Templates: edit **Magic Link** (and **Confirm signup**, **Invite user**) so the body shows `{{ .Token }}` instead of a link. Use one bilingual template (English block and Arabic block). Custom SMTP is needed before real owners log in: the built-in sender only reaches your own team addresses and sends 2 emails per hour.
10. [H] Database → Settings: turn on SSL enforcement. Leave Network Restrictions off for now.
11. [H] Production organization only, once it is on Pro: Organization → Security → **Require MFA to access organization**. Until then, check each developer's MFA by hand (section 3).
12. **Supabase CLI on laptops: do not log in.** The browser `supabase login` flow creates a classic token that covers every organization, including Production, and falls back to a plaintext file (`~/.supabase/access-token`) when no keychain exists. A scoped token that can `supabase link` a project can also read that project's secret key (Supabase research note, Q8), which CLAUDE.md rule 5 forbids on a laptop. Use the local stack (`supabase start`) for laptop work. Hosted dev work (`db push`, key checks) runs in a CI workflow that holds `SUPABASE_DEV_ACCESS_TOKEN`.
13. Not in P0-00: the `aal2` policy (a session that passed a second factor) for staff and the email-code flow are the P0-02 spike.

### 6.3 Cloudflare (two accounts, ADR-0012)

Decided: the **existing** Cloudflare account, where `alahillah.com` and `a-hillah.com` were registered on 2026-07-04, becomes the production account `Al Ahillah`. A new development account `Al Ahillah Dev` owns the **preview zone** (`a-hillah.com`) and demos. Laptops use a read-only Wrangler login, and a card goes on file for R2. Workers stays on the free plan until the first customer hostname goes live.

Both domains are `.com` domains registered with Cloudflare, so no nameserver change is needed. `.ae` support for customer domains is still spike P0-04.

1. [H] In the existing account, check that the login has 2FA (a security key plus an authenticator app); turn it on if not. Save the backup codes in the Apple Passwords shared group. Rename the account to `Al Ahillah` in its account settings.
2. [H] Manage Account → Members: invite Developer B as **Super Administrator**, so the company is never locked out by one lost login. They turn on 2FA before accepting.
3. [H] Turn on "2FA Enforcement" as Super Administrator. The click path is not in Cloudflare's docs, so check the dashboard. If it is not on the Free plan, verify each member by hand.
4. [H] Billing: confirm the company payment method, mark the account as business, and check that **auto-renew** is on for both domains (Domain Registration → Manage Domains). Record the result in section 4.
5. [H] Create the development account `Al Ahillah Dev` from the same login (Cloudflare allows extra Free accounts for logins older than 7 days). Repeat steps 2 to 4 there: invite Developer B as Super Administrator, 2FA enforcement, and a payment method (the preview domain's renewal and, later, dev R2 are billed there).
6. [H] Move `a-hillah.com` to the development account (Cloudflare's self-service move between accounts):
   - In the **dev** account, add `a-hillah.com` as a website on the Free plan, and copy the dev account ID.
   - In the **production** account: Domain Registration → Manage Domains → `a-hillah.com` → Configuration → move to another account, and enter the dev account ID.
   - Approve the request from the dev account within 5 days, or it is cancelled.
   - The domain has no DNS records, so nothing is lost. It is transfer-locked for 30 days afterwards, which does not matter here.
7. [H] Confirm `alahillah.com` is **Active** in production (public DNS already shows Cloudflare nameservers) and `a-hillah.com` is **Active** in dev after the move. [C] Claude checks with `dig NS`.
   - Then add two TXT records to `a-hillah.com` in the dev account, so nobody can send convincing fake email from a lookalike of the brand: `a-hillah.com` → `v=spf1 -all`, and `_dmarc.a-hillah.com` → `v=DMARC1; p=reject;`. They don't block a later Resend dev domain `mail.a-hillah.com`, whose mail is DKIM-signed and passes DMARC. [C] Claude checks them with `dig TXT`.
   - **Done 2026-09-30:** `a-hillah.com` resolves through `mira`/`peyton`; both TXT records are live on public DNS.
8. [H] Do **not** change the existing records of `alahillah.com`: Zoho Mail (MX, SPF, DKIM `zmail._domainkey`, DMARC) and whatever the apex serves today. Before any DNS change, export the zone (DNS → Records → Export) so you can restore it.
9. [H] Enable R2 in the **production** account (Storage & databases → R2 → complete checkout). Create no buckets yet: P0-03 creates `alahillah-sites-dev` in the dev account, and production buckets come with P1-11 and P1-16. Enable R2 in the dev account only when P0-03 needs demo storage.
   - **Done 2026-09-30:** R2 enabled in production (no buckets). R2 in the dev account is the first step of P0-03, which stores demo releases there.
   - **Dev account, done 2026-10-01 (P0-03):** R2 enabled; bucket `alahillah-sites-dev` with location hint `weur`, public access (`r2.dev`) off; KV namespace `alahillah-routes-dev`; workers.dev subdomain `alahillah-dev`. Keep `r2.dev` public access off: only the router may read releases.
10. Do **not** enable Cloudflare for SaaS, or create Workers, KV, Turnstile widgets or CI tokens, in P0-00.
11. [H] Each developer logs in on their laptop with read-only scopes, then checks both accounts:
    ```bash
    pnpm --filter @alahillah/api exec wrangler login --scopes account:read user:read --use-keyring
    pnpm --filter @alahillah/api exec wrangler whoami
    # once per account, with that account's ID from whoami:
    CLOUDFLARE_ACCOUNT_ID=<account id> pnpm --filter @alahillah/api exec wrangler kv namespace list
    ```
    - `--use-keyring` installs a native keyring package through npm the first time it runs. That is expected.
    - `whoami` must show an account table (name and ID) for **both** accounts and token permissions `account (read)` and `user (read)`. A "missing expected scopes" warning is normal.
    - `kv namespace list` is a harmless probe and **must fail with an authentication or permission error** (Cloudflare code 10000 or HTTP 403). Set `CLOUDFLARE_ACCOUNT_ID` so Wrangler does not stop to ask which account to use: "More than one account available" proves nothing. If the command lists namespaces (even an empty list), the login has write scopes: run `pnpm --filter @alahillah/api exec wrangler logout` and stop. The read-only login is expected to block writes but has not been tested yet.
    - `pnpm exec wrangler whoami` at the repository root fails, because Wrangler is installed only in `apps/api` and `apps/router`.
12. [H] Record both account names and IDs in section 4. Do not paste the whole `whoami` output anywhere: it prints the login email.
    - **Developer A, done 2026-09-30:** OAuth login lists `Al Ahillah` and `Al Ahillah Dev`; token scopes `account:read`, `user:read` and `offline_access` (added by Wrangler so the login can refresh); `kv namespace list` fails with "Authentication error [code: 10000]" on both accounts.
    - **Developer B, done 2026-10-01:** OAuth login lists `Al Ahillah` (`232eb72e…`) and `Al Ahillah Dev` (`488b7967…`), IDs matching section 4, plus the personal account Cloudflare creates for every login (not used by the project; pinning `account_id` in each `wrangler.jsonc` keeps deploys off it). Token scopes `account:read`, `user:read`, `offline_access`; `kv namespace list` fails with "Authentication error [code: 10000]" on both company accounts. On this laptop the terminal must load nvm first (`source ~/.nvm/nvm.sh && nvm use`), or an older global pnpm fails to switch to 12.6.0.

### 6.4 Resend (when the agency domain exists; required before real owners log in)

1. [H] Create the account with the shared admin mailbox. Each member turns on MFA in their own profile (there is no team-wide switch).
2. [H] Domains → Add Domain: the **sending subdomain** `mail.alahillah.com`, region **Ireland (`eu-west-1`)**. Copy the DNS records exactly as shown into the `alahillah.com` zone in Cloudflare, set to **DNS only** (grey cloud). They sit under `mail.alahillah.com` (for example SPF at `send.mail.alahillah.com`), so Zoho's records at the apex are untouched. If the development project needs real mail, add a second sending domain `mail.a-hillah.com` with its records in the dev account's `a-hillah.com` zone (Resend Free allows 3 domains). A key for the dev domain can then never send as the agency brand.
3. [C] Check the records with `dig` once added. Verification usually takes 15 minutes and at most 72 hours.
4. [H] After it shows Verified, turn off open and link tracking. A DMARC record **already exists** at `_dmarc.alahillah.com` (`p=none`, reports to `dmarc@alahillah.com`). Do **not** add a second one: with two DMARC records, receivers ignore both. Check that `dmarc@alahillah.com` is a real Zoho mailbox or alias. Move to `p=quarantine` only after test mail from both Zoho and Resend passes DMARC.
5. [H] Create separate **Sending access** keys, each restricted to one sending domain: `supabase-smtp-prod`, `api-worker-prod` (production domain) and, if used, `supabase-smtp-dev` (dev domain). Each key is shown once; paste it straight into its destination.
6. [H] In each Supabase project: Authentication → SMTP: host `smtp.resend.com`, port `465`, user `resend`, password that project's key, sender `no-reply@mail.alahillah.com` (or `no-reply@mail.a-hillah.com` for dev). Without custom SMTP the dev project keeps the built-in sender (team addresses only). Lower the auth email rate limit so login-code abuse cannot use up the 100 emails per day shared with owner notifications.

### 6.5 DeepL (deferred)

DeepL no longer sells the API Free plan. P1-05 deferred the translate endpoint (decision 2026-10-05): Arabic is written by people in Phase 1, and a later prompt picks the provider (DeepL Growth, Workers AI or a Claude model; plans and terms in the [P1-05 research note](../research/2026-10-05-P1-05-api-worker.md) section 5). Create no account until then. Never send form submissions or personal data to a translation service.

## 7. Launch gates (deferred on purpose)

| Gate                               | Trigger                                                                                                                                                                                                                                                                                                                                                                       | Action                                                                                                                                                                                                                                                                                                                                                                                                                  | Record                    |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| GitHub protection and environments | The first of: a customer site goes live, or a production secret would have to be stored in GitHub. Expect the second first: at the first production deploy from CI (`deploy-api`'s production job, built by P1-05 and failing closed until the gate, or P1-11's publish). Demos and migrations use the development account and project (ADR-0012) and do not trigger the gate | Upgrade the org to GitHub Team. Apply the ruleset. Create the `production` environment with deployment branch `main`. Store production secrets there. Give production its own GitHub App key (ADR-0013); check that no personal dispatch token exists anywhere                                                                                                                                                          | Runbook 7, then a new ADR |
| Supabase production on Pro         | Before the first live site                                                                                                                                                                                                                                                                                                                                                    | Upgrade the "Al Ahillah Production" organization. Change compute from Nano to Micro (brief restart). Confirm daily backups are listed (Pro includes them). Turn on Require MFA and leaked-password protection. Test restoring the nightly dump into a throwaway project in the Production organization, or in a CI job in the `production` environment, then delete it. Never on a laptop, and never in place once live | Section 3                 |
| Workers Paid (production account)  | Before the first customer hostname points at the router                                                                                                                                                                                                                                                                                                                       | Subscribe. The free plan caps at 100,000 requests per day and 10 ms CPU, which would cause outages                                                                                                                                                                                                                                                                                                                      | Section 3                 |
| Resend Pro                         | About 70 emails a day sustained or 2,000 a month (Free is 100 a day and 3,000 a month, shared with login codes)                                                                                                                                                                                                                                                               | Subscribe ($20)                                                                                                                                                                                                                                                                                                                                                                                                         | Section 3                 |
| DeepL plan                         | When a translate prompt is written (deferred by P1-05, 2026-10-05)                                                                                                                                                                                                                                                                                                            | Choose the provider and plan (research note P1-05 section 5), update plan §8                                                                                                                                                                                                                                                                                                                                            | Plan §8                   |

### Pre-gate exceptions (each needs approval before it is used)

- **P0-04 domains spike.** It runs in the **development** account by default: `a-hillah.com` serves as the Cloudflare for SaaS zone, and throwaway test domains are added to that account. Worker deploys go through CI with `CF_DEV_API_TOKEN`. The local `scripts/domains/*` still need a write token:
  - **Default (dev account):** an Account API token on the development account with Zone Read, SSL and Certificates Edit and DNS Edit on the **named test zones only**, no Workers Scripts Edit, lifetime 7 days at most.
  - **Only if a production credential is truly required:** an Account API token on the production account with Zone Read plus SSL and Certificates Edit on **one named zone**, no DNS Edit on `alahillah.com`, no account-level Workers permissions, lifetime 7 days at most. It needs the other developer's approval first.
  - **Either way:** a human enters it with `read -rs`, exports it for that session in a terminal that is not running Claude Code, runs `scripts/domains/*` themselves, `unset`s it afterwards and revokes it when the spike ends. It is never written to disk or `.dev.vars`, and never stored in GitHub. Record the token ID, the dates and the approval in [secrets-inventory.md](secrets-inventory.md#pre-gate-exceptions-each-needs-approval-before-it-is-used).
- **P1-04 migrations.** The `migrate` workflow applies them to the development project after `db-tests` passes on `main`. Its production job exists but fails closed until the gate (no production password in GitHub); at the gate, follow [database.md](database.md) section 3.
- **P1-11 demo pipeline.** Demos run in the development account (ADR-0012), so the `demo` workflow needs only development tokens and a development bucket. P1-11 decided that demos read the **dev** project (ADR-0016); at go-live a site's catalog is entered in production. Before any demo form stores a real submission, meet the precondition in [secrets-inventory.md](secrets-inventory.md#3b-development-worker-secrets-alahillah-api-dev-alahillah-router-dev).

### Applying the ruleset at the gate

```bash
gh api --method POST repos/alahillah-org/alahillah-studio/rulesets --input docs/runbooks/ruleset-main.json
gh api repos/alahillah-org/alahillah-studio/rules/branches/main --jq '.[].type'
gh api repos/alahillah-org/alahillah-studio/rules/branches/main \
  --jq '.[] | select(.type=="required_status_checks") | .parameters.required_status_checks[].context'
```

Expect the second command to list `deletion`, `non_fast_forward`, `required_linear_history`, `pull_request` and `required_status_checks`, and the third to print `validate`, `e2e` and `db-tests` (P1-01). The `e2e` and `db-tests` workflows run on every pull request and skip their steps when nothing they cover changed, so a docs-only pull request still reports both checks as passed. Merge the job rename (`name: validate` in `.github/workflows/validate.yml`, already done in P0-00) **before** applying the ruleset. A required check with no matching job blocks every pull request. Right after applying, open a throwaway docs pull request to prove it can merge. Pull requests opened before the rename (for example Dependabot's) need `@dependabot rebase`.

Rules that keep the required check meaningful:

- Never name another job `validate`, `e2e` or `db-tests`, in any workflow. Any job with a required name satisfies that check.
- Never add a workflow-level `paths:` filter to these workflows: a skipped workflow leaves its required check pending forever.
- Treat changes to `.github/workflows/**` as security-sensitive. At the gate, add a `CODEOWNERS` entry for `/.github/`.

Then create the environments and store production secrets:

```bash
gh api --method PUT repos/alahillah-org/alahillah-studio/environments/dev
gh api --method PUT repos/alahillah-org/alahillah-studio/environments/production --input - <<'EOF'
{ "deployment_branch_policy": { "protected_branches": false, "custom_branch_policies": true } }
EOF
gh api --method POST repos/alahillah-org/alahillah-studio/environments/production/deployment-branch-policies \
  -f name=main -f type=branch
gh secret set SUPABASE_SECRET_KEY --env production   # paste at the hidden prompt, always with --env
gh secret list                                       # repository level: only DEV names may appear
gh secret list --env production
```

Required reviewers are not available on Team for a private repository. The gap is: one approval on the pull request, no second approval per publish run. Record that in the new ADR.

## 8. Key rotation

Do this on the schedule in [secrets-inventory.md](secrets-inventory.md), at every offboarding, and immediately after a leak.

1. **Create the new credential** in the service. Give it the same or a narrower scope, and an expiry date where the service supports one.
2. **Store it** in every place that uses it. A human pastes it at a hidden prompt or dashboard field. Never put it in chat, a shell history line (`--body "$VALUE"`) or a file in the repository.
3. **Deploy and confirm** that every consumer works with the new credential (a CI run, a Worker request, a login). Check the service's last-used log.
4. **Revoke the old one**, and only after step 3. Some deletions cannot be undone.
5. **Update the inventory**: last rotated date, next due date, who did it.
6. **If it leaked**, do steps 1–5 at once, then read the service's audit or access log for the period it was exposed and note the result.

Service specifics:

| Credential                      | How                                                                                                                                                                                                                                          |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Supabase secret key             | Create a new named key, replace it in the Worker and CI, confirm, then delete the old key ("can't be undone"). Use one key per backend component                                                                                             |
| Supabase JWT signing key        | Dashboard → JWT Keys → Rotate keys. Wait at least the access-token lifetime plus 15 minutes (1 hour 15 minutes by default) before revoking the previous key                                                                                  |
| Supabase database password      | Reset it in Settings → Database, then update `SUPABASE_DB_PASSWORD` and the vault                                                                                                                                                            |
| Supabase access token (CLI, CI) | Create a new **scoped** token limited to one project, with an expiry. Update CI, then delete the old token                                                                                                                                   |
| Cloudflare API token (CI)       | Create a new Account API token (same permissions, one account, expiry date), update the GitHub secret, then delete the old token. Check the dashboard for "Roll"                                                                             |
| Cloudflare R2 token             | Create a new R2 token limited to one bucket, update the GitHub secret, then delete the old one                                                                                                                                               |
| Turnstile secret                | Widget settings → Rotate Secret Key. Both keys work for 2 hours, so update the Worker secret inside that window                                                                                                                              |
| Resend key                      | Create a new Sending access key limited to the domain, deploy it, confirm in Logs, then delete the old key                                                                                                                                   |
| DeepL key                       | Create a new key in the DeepL account, update the Worker secret, delete the old key                                                                                                                                                          |
| GitHub App private key          | App settings → Generate a private key, convert it (`openssl pkcs8 -topk8 -nocrypt`), set the Worker secret `GITHUB_APP_PRIVATE_KEY`, confirm a cron dispatch works, then delete the old key in the App settings and both files on the laptop |
| Wrangler login on a laptop      | `pnpm --filter @alahillah/api exec wrangler logout`, then log in again with the read-only scopes                                                                                                                                             |

## 9. Offboarding checklist

Run this the day a developer leaves or loses access. Work through it in order; tick each line in the pull request that records it. You cannot revoke tokens that sit on someone else's account: removing the person from the organization is the real control, and rotating what they could read is the safety net.

- [ ] **Replace first, then revoke.** For every CI or Worker credential that person created or owns (`SUPABASE_ACCESS_TOKEN`, `SUPABASE_DEV_ACCESS_TOKEN`), and for any GitHub App private key they could have read (rotate it, section 8), create the replacement and confirm CI works (section 8) **before** removing them, or those jobs break.
- [ ] **GitHub:** remove them from the organization. Under Org settings → Personal access tokens, revoke their fine-grained tokens' access to our repositories. Review deploy keys, webhooks and installed GitHub Apps. Reassign their open pull requests.
- [ ] **Cloudflare (both accounts):** remove the member. Confirm the CI tokens are Account API tokens (they survive the creator leaving) and review the token list for user tokens they created. Ask them to run `pnpm --filter @alahillah/api exec wrangler logout` on their laptop, or do it yourself if you have the machine.
- [ ] **Supabase:** remove them from both organizations. Disable their staff user in Supabase Auth and remove the staff role and MFA factor.
- [ ] **Resend and DeepL:** remove the team member. Rotate any key they could have read.
- [ ] **Password vault and admin mailbox:** remove their vault access. Change the admin mailbox password, regenerate the Cloudflare 2FA backup codes and re-enroll any shared authenticator, because those sit in the shared Apple Passwords group they could open. Rotate the Resend and DeepL owner logins. If Developer A leaves, move Cloudflare ownership to Developer B's Super Administrator login before removing A.
- [ ] **Registrar and domains:** both domains are registered in Cloudflare, so removing the Cloudflare member covers the registrar. Check DNS for records they added.
- [ ] **Laptop:** remove `.dev.vars`, `.env.local` files, the GitHub CLI login and the Wrangler login (`pnpm --filter @alahillah/api exec wrangler logout`).
- [ ] **Rotate** every secret they had access to (all of section 5 for production), and update the inventory.
- [ ] **Review** the audit logs of GitHub, Cloudflare and Supabase for the last 30 days and note the result.

## 10. Break-glass for the ruleset (after the launch gate)

With one required approval and no bypass, a pull request needs the other developer. If they are away and an urgent fix must ship:

1. An organization owner sets the ruleset to `disabled` (Settings → Rules) or removes the approval rule. GitHub records this.
2. Merge the fix through a pull request as usual.
3. Set the ruleset back to `active` at once and check it with `gh api repos/alahillah-org/alahillah-studio/rules/branches/main`.
4. Write down what happened in the pull request.

## 11. Evidence for P0-00

P0-00 is ✅ Done when criteria 1 and 3–6 have evidence and criterion 2 is tracked by the gate in section 7 (ADR-0011). Later prompts may start once that is true.

| Criterion                                                 | Evidence to attach                                                                                                          | Status                                               |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| 1. Runbook lists every plan §8 service                    | Section 3 of this file                                                                                                      | Done in the first pull request                       |
| 2. Branch protection shows the required PR and `validate` | `gh api repos/alahillah-org/alahillah-studio/rules/branches/main` at the launch gate                                        | Deferred to the launch gate (ADR-0011)               |
| 3. `wrangler whoami` works for each developer             | Section 6.3, step 11. Record both account names and IDs                                                                     | Done: Developer A 2026-09-30, Developer B 2026-10-01 |
| 4. Supabase refs recorded, region `eu-central-1`          | Section 4: refs, dashboard label "Central EU (Frankfurt)", and both database hosts inside AWS `eu-central-1` address ranges | Done 2026-09-30                                      |
| 5. Inventory has no values; `pnpm check:secrets` passes   | `pnpm check:secrets` output                                                                                                 | Checked in the first pull request                    |
| 6. First pull request merged with green CI                | The merged pull request and its `validate` check                                                                            | Done: #2 merged 2026-09-30 with `validate` passing   |
