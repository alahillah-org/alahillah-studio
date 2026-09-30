# Supabase, Resend and DeepL accounts and environments (P0-00)

> **Superseded in part (2026-09-29).** (1) Q8 recommended a scoped Supabase token on a laptop for the hosted dev project. That is replaced: a token that can link a project can read its secret key, so laptops never log in to the Supabase CLI and hosted dev work runs in CI. (2) The dev sending domain sits under the preview domain, not the agency domain. (3) Launch totals here (about $56) exclude GitHub Team; plan §8 has the current figures. See `docs/runbooks/environments.md`.

Date: 2026-09-29 · Installed versions: none of these services' packages are installed yet. Latest on npm today: `supabase` CLI 2.118.0 (MIT, verified by running `npx supabase@2.118.0 --help` in a scratch folder), `@supabase/supabase-js` 2.117.2 (MIT), `resend` 6.31.0 (MIT; the toolchain note says 6.30.0, it moved today), `deepl-node` 1.28.0 (MIT, not planned).

All facts below were read from the pages listed under Sources on 2026-09-29. Where I could only read a summary, a third-party page, or nothing at all, the item is marked **unverified**. No secret value was requested, read or stored.

## Summary

- **Two Supabase organizations, not one.** A Supabase plan applies per organization and free and paid projects cannot be mixed in one organization. Put `prod` in its own Pro organization and `dev` in a separate Free organization. This keeps Supabase at **$25/month**. Putting both projects in one Pro organization costs about **$35/month** (each extra project adds about $10 of compute, and only one Micro instance is covered by the $10 credit).
- **Create both projects in the specific region "Central EU (Frankfurt)" / `eu-central-1`, not the general "Europe" group.** Supabase's docs say the general "Europe" region can land in London or Zurich, which are not EU members. The region cannot be changed later (moving means migrating to a new project with a new project ref).
- **Use the new key model only.** Publishable key (`sb_publishable_…`, public by design, safe in the portal and studio) and secret keys (`sb_secret_…`, one per backend component, only in the api Worker and CI). Supabase says it is deprecating legacy `anon`/`service_role` "by the end of 2026". Disable legacy keys if the dashboard still shows them. New projects use asymmetric JWT signing keys by default.
- **Owner login by email code needs two things before real users:** edit the **Magic Link** template to print `{{ .Token }}`, and set up **custom SMTP (Resend)**. The built-in Supabase email only sends to your own team's addresses and at **2 emails per hour**. Templates are single per project (no per-locale templates), so plan a bilingual template or the Send Email hook.
- **"Staff MFA" is two separate things.** Dashboard-team MFA (accounts on supabase.com; enforcing it for the whole organization needs Pro) is P0-00 configuration. App-level TOTP for our staff users plus `aal2` in RLS belongs to the P0-02 spike. Do not turn on Phone MFA (it is a **$75/month** add-on).
- **Resend Free is enough for launch volume** (100 emails/day and 3,000/month, 3 domains, all API features). Send from a **subdomain**, pick the **Ireland (eu-west-1)** sending region, start DMARC at `p=none`, and create **domain-restricted "Sending access" API keys**, one per consumer.
- **COST ALERT: the DeepL "API Free" plan the plan assumed can no longer be purchased** (official DeepL help center, edited 2026-06-24). New accounts get "API Developer": **1,000,000 characters in total, ever (not per month)**, contract terms say **no personal data** may be sent and DeepL may **store content perpetually**. The paid alternative "API Growth" is about **$26/month** on third-party sources (official price not retrievable). That would move the ~$30/month launch budget to roughly $56/month. This needs a decision from the user.

## RECOMMENDED SETUP (checklist a human can follow, in order)

Tags: **[H]** human only (needs a login or a secret), **[C]** Claude can verify without any secret.

### A. Before you start

1. **[H]** Each developer has a password manager and turns on 2FA (authenticator app) for GitHub, Supabase, Resend and DeepL accounts. Supabase advises registering two separate authenticator apps (a backup) because it cannot recover an account that loses all factors.
2. **[H]** Have a payment card ready. Supabase accepts credit cards only (Visa, Mastercard, Amex, JCB, UnionPay, Cartes Bancaires); Resend also takes card only.
3. **[H]** Decide the two open cost questions in "PLAN/COST FLAGS" (Supabase prod on Pro now or later; DeepL Developer vs Growth) before creating anything.

### B. Supabase (dashboard, no CLI needed yet)

4. **[H]** Create organization `Al Ahillah Production` and organization `Al Ahillah Development`. Invite the second developer as **Owner** in both (Supabase recommends more than one owner in case someone loses access).
5. **[H]** Turn on MFA on each developer's Supabase account (Account settings). Then, in the **Production** organization only, open Organization > Security and switch on **Require MFA to access organization** (needs Pro, owner only, owner must already have MFA). Personal access tokens are not affected by this switch.
6. **[H]** Upgrade the Production organization to **Pro** (Organization > Billing) if you go with "prod on Pro now" (the prompt's Must). Leave Development on Free.
7. **[H]** In Production create project `alahillah-prod`. In Development create project `alahillah-dev`. For each:
   - Region: choose the **specific** entry **Central EU (Frankfurt) / `eu-central-1`**, not the general "Europe" group.
   - Database password: generate in the password manager (needed later only for CI `db push`; never in chat or git).
   - Compute: Micro on Pro (default), Nano on Free.
   - Data API: leave enabled (portal and api Worker use it). If the creation screen shows **"Automatically expose new tables"**, leave it **unchecked** (Supabase is making this the default for new projects from 2026-05-30 and for all existing projects on 2026-10-30). If an automatic-RLS option is shown, turn it on (its exact label is unverified).
8. **[H]** Record the non-secret identifiers for the runbook: project ref (the `<ref>` in `https://supabase.com/dashboard/project/<ref>`), project URL `https://<ref>.supabase.co`, region, organization name. **[C]** Claude can then check the region label matches `eu-central-1` from the values you paste.
9. **[H]** Settings > **API Keys**: confirm a publishable key exists (create one if not). If legacy `anon` / `service_role` keys are still listed, **disable** them (reversible). Do **not** create or copy any secret key yet. Later (P0-02 / P1-05) create one named secret key per consumer, for example `api-worker` and `ci`. No secret key ever goes on a laptop.
10. **[H]** Settings > **JWT Keys** (Signing keys): confirm the current key is asymmetric (ES256 or RS256). If the legacy HS256 secret is still "current", use "Migrate JWT secret", then rotate.
11. **[H]** Authentication settings on both projects (see Question 5 and 6 for the reasons):
    - Email provider on; **all other providers off**; anonymous sign-ins off.
    - "Allow new users to sign up": decide (see Question 5). Invite-only is the safer default for owners.
    - Confirm email: on.
    - Email OTP expiry: 3600 seconds or lower (900 to 1800 is a reasonable choice). OTP length: 6 (range is 6 to 10, so the UI must not hard-code 6).
    - Multi-factor: **TOTP enroll and verify enabled**; phone MFA **off**.
    - Password (staff): minimum length 12 or more, require the four character classes; on Pro turn on **leaked password protection**; on Pro consider single session per user and session timeouts.
    - URL Configuration: Site URL = the portal URL for that environment; add exact redirect URLs only, no `**` wildcards in production.
12. **[H]** Authentication > Email Templates: edit **Magic Link** (and also **Confirm signup** and **Invite user**, to be safe) so the body shows `{{ .Token }}` instead of a link. Make subject and body bilingual (EN and AR in one email).
13. **[H]** Database > Settings: turn on **SSL enforcement**. Do **not** enable Network Restrictions for now (see Pitfalls).

### C. Resend

14. **[H]** Create the Resend account with a shared agency mailbox as the login. Each team member turns on MFA in their own profile (Resend has no "require MFA for the team" switch).
15. **[H]** Domains > Add Domain: enter a **sending subdomain** (for example `mail.<agency-domain>`), region **Ireland (eu-west-1)**. Leave the Return-Path at the default `send`. Copy the DNS records exactly as shown in the Records tab into the DNS host of the agency domain. On Cloudflare set them to **DNS only (grey cloud)**, never proxied.
16. **[C]** After adding records, Claude can check them with `dig` (no secrets): DKIM TXT at `resend._domainkey.<sending-subdomain>`, the SPF/Return-Path records at `send.<sending-subdomain>`, and later the DMARC TXT at `_dmarc.<agency-domain>`. Verification usually takes about 15 minutes, up to 72 hours.
17. **[H]** After it shows Verified: open the domain and **turn off open and link tracking** (tracking rewrites links and hurts deliverability of transactional mail).
18. **[H]** Add the DMARC TXT record `_dmarc.<agency-domain>` = `v=DMARC1; p=none; rua=mailto:<a mailbox that exists>;`. Move to `p=quarantine` only after test mails from every sender show `dmarc=pass`.
19. **[H]** API keys > Create, permission **Sending access**, restricted to the sending domain. Create separate keys: `supabase-smtp-dev`, `supabase-smtp-prod`, and later `api-worker-dev`, `api-worker-prod`. Keys are shown once; paste each straight into its destination (Supabase SMTP password field, Cloudflare Worker secret).
20. **[H]** In each Supabase project: Authentication > SMTP settings: host `smtp.resend.com`, port `465`, user `resend`, password = that project's Resend key, sender `no-reply@<sending-subdomain>`. Then set the Auth "emails sent" rate limit low enough that OTP abuse cannot use up Resend's 100 emails/day (see Pitfalls).

### D. DeepL (after the decision)

21. **[H]** If Developer or Growth: create a **new** DeepL API account (an existing Translator account cannot be reused, per the DeepL quickstart), then get the key from the DeepL account "API keys" page. Store it only as a Cloudflare Worker secret (`DEEPL_API_KEY`) and, for local work, in an untracked `.dev.vars`. Never in chat or git.
22. **[C]** Claude does not need the key; the api Worker later calls `GET /v2/usage` and shows remaining characters.

### E. Record and verify (runbook)

23. **[H]+[C]** Fill `docs/runbooks/environments.md` and `secrets-inventory.md` with names only. Non-secret identifiers to record are listed in Question 7.

## PLAN/COST FLAGS

These are the things that can change money or scope. Numbers are from the Supabase pricing and compute pages and the Resend pricing page, read 2026-09-29.

| #   | Flag                                                                                              | Numbers                                                                                                                                                                                                                                    | Why it matters                                                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Prod on Pro from day one (prompt P0-00 "Must") versus "before the first site goes live" (plan §8) | Pro is $25/month. Plan §27 puts first customers live mid-December 2026 to mid-January 2027, so creating Pro now costs roughly **$60 to $90 extra** before launch.                                                                          | The prompt and the plan disagree. Prompt P0-00 also says "Stop and ask if a service requires a paid plan earlier than the plan says". **Ask the user.** |
| 2   | Dev and prod in the **same** Pro organization                                                     | $25 plan + 2 x about $10 Micro compute - $10 credit = **about $35/month** (exactly $34.62 at 730 hours: $25 + 2 x $9.81 - $10). Supabase's own example: 3 projects on Micro = $45/month.                                                   | Plan budgets $25 for Supabase. Keep dev in a separate Free organization.                                                                                |
| 3   | Free organization limits                                                                          | 2 active free projects; paused projects do not count; the limit is counted across all **Owner or Admin members** of the organization.                                                                                                      | If a developer already owns 2 free projects elsewhere, `dev` cannot be created in a free organization. Check first.                                     |
| 4   | **DeepL API Free is gone**                                                                        | Developer: **1,000,000 characters in total**, not reset. Growth: monthly plan includes 1M characters/month; price about **$26/month with annual billing, extra $27.50 per 1M characters** (third-party source, **unverified officially**). | Plan §8 assumed a free tier. Launch total moves from about $30 to about **$56/month** if Growth is needed.                                              |
| 5   | Resend Free quota is shared                                                                       | 100 emails/day **and** 3,000/month, counted for **all** mail on the account, including Supabase login codes and received mail. Pro is $20/month for 50,000/month.                                                                          | Login-code abuse could block owner notifications. Set Auth email rate limits and CAPTCHA.                                                               |
| 6   | Phone MFA                                                                                         | **$75/month** for the first project (then $10/month per extra).                                                                                                                                                                            | Not needed (TOTP is free). Keep it off.                                                                                                                 |
| 7   | Supabase Custom Domain add-on                                                                     | Paid add-on on the pricing page (about $10 per domain per month; wording is ambiguous).                                                                                                                                                    | Not needed: emails carry codes, not links.                                                                                                              |
| 8   | Tax                                                                                               | Supabase started collecting VAT/GST "where required by law" between 2026-05-01 and 2026-06-30. **Unverified** whether a UAE billing address is charged 5% VAT.                                                                             | Possible small extra on the $25. Add a Tax ID in billing if the agency has one.                                                                         |

## Supabase

### Q1. Two projects in eu-central-1, plans, organizations, cost, free-plan limits

**Verified facts**

- The region is shown in the dashboard as **Central EU (Frankfurt)** and its code is **`eu-central-1`**. There is also a general "Europe" group. Source: Supabase regions page (https://supabase.com/docs/guides/platform/regions).
- The regions page says: general regions "deploy to an available AWS region within that broader area, which may not match a specific jurisdiction. For example, the 'Europe' general region includes London and Zurich, which are not EU member states." It also says region selection "is a data-location control, not proof of regulatory compliance". Same source.
- The CLI accepts `--region eu-central-1`. From the installed-version help output: `supabase projects create [name] --org-id … --db-password … --region <choice> --size <choice>`; the region choices include `eu-central-1`, and sizes include `micro`. Source: `npx supabase@2.118.0 projects create --help`, run 2026-09-29.
- No Middle East region exists in the list. Same regions page.
- **The plan applies per organization**: "Each organization has its own subscription" and "it is not possible to mix paid and non-paid projects inside a single organization. However, you can have a paid and a free organization and make use of the self-serve project transfers." Source: Billing FAQ (https://supabase.com/docs/guides/platform/billing-faq).
- **Pro includes $10/month of compute credit per organization**, "enough to cover one Micro instance". "Additional projects start at ~$10 a month (billed hourly)." Example in the FAQ: Pro + 3 default projects = $25 + $30 - $10 = **$45/month**. Micro is $0.01344/hour (about $10/month). Sources: Billing FAQ; compute usage page (https://supabase.com/docs/guides/platform/manage-your-usage/compute); pricing page (https://supabase.com/pricing), which also says "First project included. Additional projects from $10/mo."
- Free plan: 500 MB database, 50,000 MAU, "Free projects are paused after 1 week of inactivity. Limit of 2 active projects." Free has no backups; Pro has daily backups kept 7 days. Source: pricing page.
- "You are entitled to two active free projects. Paused projects do not count towards your quota... within an organization, we count the free project limits from all members that are either Owner or Admin." Source: Billing FAQ.
- Pausing: Free projects with low activity over 7 days may be paused; a warning email is sent about a week before; "Typically a few user requests to the database each day over the previous week is enough"; you can resume a paused project from the dashboard for up to **1 year**; paused projects are not billed. Source: https://supabase.com/docs/guides/platform/free-project-pausing and the FAQ.
- Projects can be moved between organizations ("Project Transfers"): you must own the source organization; moving Pro to Free causes a short 1 to 2 minute downtime and may remove features; transfers **cannot change region**. Source: https://supabase.com/docs/guides/platform/project-transfer.

**Recommended organization layout**

| Organization           | Plan | Projects                 | Monthly cost              |
| ---------------------- | ---- | ------------------------ | ------------------------- |
| Al Ahillah Production  | Pro  | `alahillah-prod` (Micro) | $25 (credit covers Micro) |
| Al Ahillah Development | Free | `alahillah-dev` (Nano)   | $0                        |
| **Total Supabase**     |      |                          | **$25**                   |

**Is a paused dev project a problem?** Not for the build or CI, as long as CI and the P0-02 tests run against the **local** Supabase stack (CLI + Docker), not the hosted dev project. The hosted dev project is for manual checks. If it pauses, one click resumes it (within 1 year). Do not use the dev project for anything that must be always-on. (Inference: a scheduled ping could keep it active, but that is unnecessary.)

### Q2. Create prod on Pro now, or upgrade later

**Verified facts**

- Plans change in the organization's billing settings. Source: Billing FAQ.
- "In paid organizations, Nano Compute are billed at the same price as Micro Compute... Compute sizes are not auto-upgraded because of the downtime incurred. You cannot launch Nano instances on paid plans, only Micro and above - but you might have Nano instances after upgrading from Free Plan." Compute changes are "usually applied with less than 2 minutes of downtime". Source: https://supabase.com/docs/guides/platform/compute-and-disk and the compute usage page.
- Region and ref never change on upgrade; the region is fixed at creation and moving needs a migration to a new project (project-transfer page says so).
- Pro-only items that matter for staff security: **leaked password protection**, **single session per user**, **session timeouts**, **organization-wide MFA enforcement**, daily backups (7 days), auth audit logs (7 days versus 1 hour on Free), no pausing. Sources: pricing page auth table; https://supabase.com/docs/guides/auth/password-security; https://supabase.com/docs/guides/platform/mfa/org-mfa-enforcement.

**Trade-offs**

|                                                  | Pro now (prompt's Must) | Free now, upgrade before launch (plan §8)                                                                                                                                           |
| ------------------------------------------------ | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Extra cost before launch                         | about $60 to $90        | $0                                                                                                                                                                                  |
| Prod project exists with final ref, region, keys | Yes                     | Yes (ref does not change when upgrading)                                                                                                                                            |
| Downtime on upgrade                              | none                    | A plan upgrade needs no migration; the Nano to Micro compute change is a short restart (usually under 2 minutes; do it in a quiet hour)                                             |
| Risk                                             | none                    | Empty prod project can pause after 7 idle days; leaked-password protection and org MFA enforcement unavailable until upgrade; **no backups** until upgrade. Must hold no real data. |
| Org layout                                       | prod org Pro            | prod org still separate from dev org, so the later upgrade does not drag dev into a paid organization                                                                               |

**Recommendation:** whichever is chosen, keep prod in its **own** organization from the start so an upgrade never changes dev's cost. Ask the user which of the two to take (Flag 1).

### Q3. API key model, JWT signing keys, rotation

**Verified facts** (Supabase "API keys" guide, https://supabase.com/docs/guides/getting-started/api-keys; the old URL `/docs/guides/api/api-keys` redirects there)

- Four key types exist: publishable `sb_publishable_…` (low privilege), secret `sb_secret_…` (elevated, bypasses RLS via the `service_role` role), and the legacy JWT `anon` and `service_role` keys.
- Location: **Settings > API Keys** in the dashboard ("there is no separate Settings > API page"), or the **Connect** dialog, which shows the URL and publishable key.
- Deprecation: "Supabase is deprecating the `anon` and `service_role` keys by the end of 2026." Legacy keys keep working until you disable them in Settings > API Keys; disabling is reversible.
- The original announcement (https://github.com/orgs/supabase/discussions/29260, last update 17 June 2025) says: from November 2025 "New projects no longer have `anon` and `service_role` available for use" and "Projects restored from 1st November 2025 will no longer be restored with the legacy API keys"; "Late 2026, TBC: Legacy API keys will be deleted and removed from the Docs / Dashboard."
- Publishable keys "are safe to expose online: web page, mobile or desktop app, GitHub actions, CLIs, source code", protected by RLS.
- Secret keys: "A secret key doesn't work in a browser" (Supabase returns 401 based on the User-Agent header). Never put one in a browser "even on `localhost`", in chat, email, URLs, source control, or CI scripts (use the tool's secrets store). "Work with secret keys only on computers you fully own or control." Send keys in the `apikey` header, not as `Authorization: Bearer`, because they are not JWTs.
- **Multiple secret keys are supported and recommended**: "Use a separate secret key for each backend component."
- **Rotation**: create a new secret key, replace it everywhere, confirm every component uses it, then delete the old one ("can't be undone"). Legacy keys are deactivated instead (reversible).
- **JWT signing keys** (https://supabase.com/docs/guides/auth/signing-keys): asymmetric (RSA or EC, ES256 recommended) is preferred; legacy HS256 shared secret is "no longer recommended". Dashboard action "Migrate JWT secret" imports the legacy secret and creates a standby asymmetric key; "Rotate keys" switches; no users are signed out. Wait at least the access-token lifetime plus 15 minutes (1 hour 15 minutes for the default 1 hour) before revoking the previous key. Rotating at least once a year is advised. Publishable and secret keys "no longer are based on the JWT signing key and can be independently managed".
- Default for new projects: "Starting October 1, 2025, all new projects will use asymmetric JWTs by default" (Supabase blog, dated 14 Jul 2025, https://supabase.com/blog/jwt-signing-keys). This is over 12 months old, and the docs page itself does not state the default, so **confirm on the JWT Keys page** that the current key is ES256 or RS256.

**What a human does at project creation:** see checklist steps 9 and 10. In short: publishable key only; no secret key on any laptop; legacy keys disabled; verify asymmetric signing key.

**Unverified:** whether a project created today comes with a publishable key and a default secret key already generated (the guide says "If your project has no publishable or secret key yet, create them first"). Look at Settings > API Keys after creation and create only what is missing.

### Q4. "Enforcing MFA for staff": what is P0-00 and what is P0-02

| Item | What it is                                                                                                                                                                     | Where                                  | Plan                           | Belongs to                                                                                                  |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| 4a   | 2FA on each developer's **Supabase account** (TOTP app; Supabase does not issue recovery codes, register a backup factor on a different device)                                | Account settings on supabase.com       | All plans                      | **P0-00 configuration**                                                                                     |
| 4b   | **Require MFA to access organization** (members without MFA lose access immediately; only owners can set it; the owner needs MFA first; personal access tokens are unaffected) | Organization > Security                | **Pro, Team, Enterprise only** | **P0-00** for the Production organization. The Free Development organization cannot enforce it; rely on 4a. |
| 4c   | TOTP MFA for our **staff users** in Supabase Auth. "TOTP MFA API is free to use and is enabled on all Supabase projects by default."                                           | Authentication settings (Multi-Factor) | All plans                      | P0-00 only _confirms_ enroll and verify are enabled; building the flow is **P0-02 / P1**                    |
| 4d   | Enforcement with `aal2` in RLS (restrictive policy, `(select auth.jwt() ->> 'aal') = 'aal2'`)                                                                                  | SQL migrations and tests               | n/a                            | **P0-02 spike**                                                                                             |
| 4e   | Phone MFA                                                                                                                                                                      | n/a                                    | $75/month add-on               | Not needed. Keep off.                                                                                       |

Sources: https://supabase.com/docs/guides/platform/multi-factor-authentication; https://supabase.com/docs/guides/platform/mfa/org-mfa-enforcement; https://supabase.com/docs/guides/auth/auth-mfa; https://supabase.com/docs/guides/auth/auth-mfa/totp; pricing page.

Two details for P0-02 (not P0-00):

- The docs' "enforce for all users" template makes every `authenticated` user need `aal2`. Owners log in by email code and only ever reach `aal1`, so a blanket policy would lock owners out. The staff rule has to be conditional on the caller being staff (for example `not is_staff() or aal = 'aal2'`).
- The local CLI default is `auth.mfa.totp.enroll_enabled = false` and `verify_enabled = false` in `config.toml` (CLI config reference, https://supabase.com/docs/guides/local-development/cli/config), while hosted projects default to enabled. Set both to `true` in the local config for the spike. Also MFA challenge and verify calls have a fixed limit of 15 requests per minute per IP that cannot be changed (rate limits page).

### Q5. Email one-time codes for owners

**Verified facts**

- Email sign-in (magic link and OTP) is on by default (https://supabase.com/docs/guides/auth/auth-email-passwordless).
- `signInWithOtp` "sends a Magic Link by default"; "the two methods differ only in the content of the confirmation email". To send a code, "alter the Magic Link email template... include the `{{ .Token }}` variable". Then verify with `verifyOtp({ email, token, type: 'email' })`.
- Defaults: one request per user every **60 seconds**; codes expire after **1 hour**. Setting: Authentication > Sign In / Providers > Email > "Email OTP expiration". This value also governs confirmation, recovery, invite and email-change links. Over 86,400 seconds is "strongly discouraged" and only settable through the Management API. The production checklist recommends **3600 seconds or lower** (https://supabase.com/docs/guides/deployment/going-into-prod).
- **Length**: configurable 6 to 10 (local config reference: `auth.email.otp_length`, "Must be between 6 and 10 digits"; Management API schema: `mailer_otp_length` minimum 6, maximum 10; `mailer_otp_exp` 0 to 2147483647), fetched from https://api.supabase.com/api/v1-json on 2026-09-29. The template docs still describe `{{ .Token }}` as a "6-digit" code (see Conflicts).
- **Signups**: "Allow new users to sign up: Users will be able to sign up. If this config is disabled, only existing users can sign in." "Confirm Email: Users will need to confirm their email address before signing in for the first time." (https://supabase.com/docs/guides/auth/general-configuration). With `shouldCreateUser: false`, `signInWithOtp` will not create a user.
- **Known leak (open bug, still open on 2026-07-24):** with `shouldCreateUser: false` (or signups disabled), an unknown email gets a `400 "Signups not allowed for otp"` while a known one succeeds, so an attacker can test which emails have accounts. Issue https://github.com/supabase/auth/issues/1547 (opened 2023-06-05); a Supabase reply quoted in July 2026 says they prefer stopping enumeration by rate limiting.
- **Built-in email service (restrictions)**: sends only to addresses that are members of the project's organization team ("Email address not authorized" otherwise), currently **2 messages per hour**, no SLA, "not meant for production use" (https://supabase.com/docs/guides/auth/auth-smtp; https://supabase.com/docs/guides/auth/rate-limits). Custom SMTP is included on **every** plan including Free (pricing page).
- After enabling custom SMTP, "a low rate-limit of 30 messages per hour is imposed", adjustable under Authentication > Rate Limits (auth-smtp page). Other limits: 30 sign-in/OTP requests per 5 minutes per IP; 60 seconds between OTP requests for the same user (rate limits page).
- **Templates are one per type per project**: Confirm sign up, Invite user, Magic link or OTP, Change email, Reset password, Reauthentication, plus security notification emails (https://supabase.com/docs/guides/auth/auth-email-templates). Variables: `{{ .Token }}`, `{{ .TokenHash }}`, `{{ .ConfirmationURL }}`, `{{ .SiteURL }}`, `{{ .Data }}` (from `user_metadata`), `{{ .Email }}`. Templates use Go template syntax, so `{{ if eq .Data.locale "ar" }}…{{ else }}…{{ end }}` is possible (the docs show this pattern with `.Data.Domain`).
- **Email prefetch**: mail scanners can consume one-time links; the docs list "use an email OTP instead by including `{{ .Token }}`" as the first fix. This is a good extra reason to use codes.
- **Send Email hook** replaces the built-in sender (https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook). It can "Add internationalization or custom logic", and the docs include a Resend example and an "internationalization for email templates" example. It is available on **Free and Pro** (https://supabase.com/docs/guides/auth/auth-hooks). When the hook is enabled, SMTP is not used.

**Recommended approach (options for bilingual codes)**

| Option                                            | How                                                                                            | Trade-off                                                                                                                                                      |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. One bilingual template (recommended for P0-00) | English block and Arabic block in the same email, one `{{ .Token }}`                           | Simple, no code, works today. Slightly longer email.                                                                                                           |
| 2. Go template branch on `.Data.locale`           | Store `locale` in `user_metadata` when creating the owner; template picks EN or AR             | One language per email. `user_metadata` is user-editable, so use it only to choose the email language, never for authorization. Works for existing users only. |
| 3. Send Email hook to the api Worker              | Worker verifies the hook signature, renders React Email EN or AR, sends through the Resend API | Best control (matches plan §21's React Email). Login depends on the Worker being up. Evaluate in P0-02 / P1-13.                                                |

- Invite-only owners: create the owner from the api Worker with the secret key (staff action), then the owner requests a code with `signInWithOtp({ email, options: { shouldCreateUser: false } })`. Consider a Worker "request code" endpoint that always answers `200` regardless of outcome; that hides account existence. This is an implementation suggestion, not tested.
- Put `{{ .Token }}` in **Magic link**, and also in **Confirm signup** and **Invite user** so an unconfirmed owner still receives a code (inference; the docs only spell out the Magic link template).

### Q6. Security defaults worth setting at project creation (brief)

- **RLS**: enable on every table; "A table in an exposed schema without RLS is readable and writable by any role with a grant on it" (RLS guide, https://supabase.com/docs/guides/database/postgres/row-level-security). An event trigger that enables RLS on every new table is documented on the event triggers page (https://supabase.com/docs/guides/database/postgres/event-triggers). Migrations still need their own `enable row level security`.
- **Grants (new in 2026)**: from 2026-05-30 new projects do not expose new `public` tables to the Data API by default, and on 2026-10-30 this applies to all existing projects. Each migration must then `grant` explicitly to `anon` / `authenticated` (announcement, https://github.com/orgs/supabase/discussions/45329, 28 April 2026). RLS is separate and unchanged. Plan P1-04 must include grants in every migration. Also `pg_graphql` is no longer enabled by default (since 2026-05-18).
- **Data API exposed schemas**: consider a dedicated `api` schema and keep internal tables unexposed (https://supabase.com/docs/guides/api/securing-your-api). Decide in P1-04.
- **Auth**: only Email enabled; anonymous sign-ins off; manual linking off; Confirm email on; Site URL and exact redirect URLs only (https://supabase.com/docs/guides/auth/redirect-urls recommends exact URLs in production).
- **Passwords (staff)**: min length at least 8 is the floor ("anything less than 8 characters is not recommended"), require digits, lower, upper and symbols; leaked password protection (HaveIBeenPwned) **Pro and above only**; "Require current password when changing password" (https://supabase.com/docs/guides/auth/password-security).
- **CAPTCHA**: Supabase supports **Cloudflare Turnstile** and hCaptcha. Setting: Authentication > Attack Protection / Bot and Abuse Protection > "Enable CAPTCHA protection", provider + Turnstile **secret key**; the frontend must pass `captchaToken` on sign-in calls (https://supabase.com/docs/guides/auth/auth-captcha). The Turnstile secret is a secret; create the widget in the Turnstile research step and enter the secret only in the Supabase dashboard.
- **Database**: turn on SSL enforcement (production checklist). Run the Security Advisor before each release (plan §23 already says so).
- **Production checklist items** (https://supabase.com/docs/guides/deployment/going-into-prod): multiple owners, MFA enforcement, custom SMTP, OTP expiry at or below 1 hour, email confirmations on.

### Q7. Non-secret identifiers for the runbook

| Item                                                                                | Secret?                   | Notes                                                                                                                                                                                 |
| ----------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Project ref (`<ref>`)                                                               | No                        | In the dashboard URL and in `https://<ref>.supabase.co`. Also from `supabase projects list`.                                                                                          |
| Project URL `https://<ref>.supabase.co`                                             | No                        | Also the auth issuer host.                                                                                                                                                            |
| Region (`eu-central-1`), organization name/ID, plan, compute size                   | No                        |                                                                                                                                                                                       |
| **Publishable key `sb_publishable_…`**                                              | **No, public by design**  | Supabase: "Safe to expose online: web page, mobile or desktop app, GitHub actions, CLIs, source code." Still keep it out of screenshots; treat it as configuration, not a credential. |
| Auth settings (Site URL, redirect list, OTP expiry)                                 | No                        | Record values, not screenshots with keys.                                                                                                                                             |
| Secret key `sb_secret_…`                                                            | **Yes**                   | Only in the api Worker secrets and CI (`production` environment). The scanner already looks for it.                                                                                   |
| Legacy `service_role` JWT, legacy JWT secret                                        | **Yes**                   | Disable. The scanner covers `service_role`.                                                                                                                                           |
| Legacy `anon` JWT                                                                   | Low privilege, but legacy | Stop using; disable with the other legacy keys.                                                                                                                                       |
| Database password and connection strings                                            | **Yes**                   | CI only (`SUPABASE_DB_PASSWORD`).                                                                                                                                                     |
| Supabase personal access token (`sbp_…`; scoped tokens start `sbp_fc`)              | **Yes**                   | See Q8.                                                                                                                                                                               |
| SMTP password (Resend key), Send Email hook secret (`v1,whsec_…`), Turnstile secret | **Yes**                   |                                                                                                                                                                                       |

### Q8. Supabase CLI, tokens, keeping production off laptops

**Verified facts**

- `supabase login`: "Your access token is stored securely in native credentials storage. If native credentials storage is unavailable, it will be written to a plain text file at `~/.supabase/access-token`." In CI, skip login and set `SUPABASE_ACCESS_TOKEN` (https://supabase.com/docs/reference/cli/supabase-login). Flags: `--token`, `--name`, `--no-browser`. Yes, that token is a secret; on a laptop treat it like a password.
- The browser login flow creates a **classic** personal access token, which "carry your account's full access... on every organization and every project you belong to today, and on every one you create or join in the future." **Scoped** tokens (start with `sbp_fc`) can be limited to chosen organizations, projects and permissions; Supabase recommends them "for everything, especially AI agents, automation scripts, and CI". Tokens can also have an expiry, up to 1 year or never (Supabase changelog, https://supabase.com/changelog/38248-personal-access-tokens-expiration-usage-tracking). Set a scoped token in `SUPABASE_ACCESS_TOKEN` or with `supabase login --token` (https://supabase.com/docs/guides/platform/personal-access-tokens).
- `supabase link --project-ref <ref>` "needs Project Settings, API Keys, and API Key Secrets, all with Read access", so **a token that can link can also read that project's secret keys**. The database password is saved in native credentials storage if given; in CI use `SUPABASE_DB_PASSWORD`. `db push`, `db dump` and `db pull` need a linked project, or `--db-url` for a direct connection string (CLI reference, https://supabase.com/docs/reference/cli/supabase-login).
- `supabase projects list` lists projects the signed-in user can access; `supabase projects api-keys --project-ref <ref>` **prints keys** (do not run it for prod on a laptop); `supabase config push` applies local `config.toml` auth settings to a linked project (useful later for reviewable auth configuration).
- Local: `supabase start` prints a local publishable and secret key for the **local** stack only; those are dev-only and are the right place to test with a secret key on a laptop.

**Recommended rules**

1. Laptops: local Supabase stack (Docker) plus the **dev** project only. If a laptop needs the CLI against the hosted dev project, use a **scoped, expiring token limited to the dev project** (Project Settings read, API Keys read, API Key Secrets read, Migrations write only if needed).
2. Prod: no CLI login on laptops. CI in the GitHub `production` environment (required reviewers) holds `SUPABASE_ACCESS_TOKEN` (scoped to the prod project), `SUPABASE_DB_PASSWORD` and the project ref, and runs `db push`.
3. Do not commit `supabase/.temp` or `.env*`; the repo scanner already blocks `.env` and `.dev.vars`.
4. P0-02 installs the CLI (2.118.0 today). Do not `supabase login` in P0-00; it is not needed to create projects or record refs.

## Resend

### Q9. Domain, plan limits, API keys, SMTP

**Verified facts**

- **Subdomain**: Resend "strongly recommend[s] sending emails from a subdomain (e.g., `notifications.example.com`) instead of your root domain" for reputation isolation and clarity of purpose; you can verify several subdomains of one root domain (https://resend.com/docs/add-a-domain; https://resend.com/docs/knowledge-base/is-it-better-to-send-emails-from-a-subdomain-or-the-root-domain).
- **Records** (API example in Resend's docs, dated 2026-03-28): DKIM = TXT at `resend._domainkey` (value starts `p=`); SPF = an **MX** at `send` (`feedback-smtp.<region>.amazonses.com`, priority 10) plus a **TXT** at `send` (`v=spf1 include:amazonses.com ~all`); an optional tracking CNAME (`links`). Add the DMARC TXT yourself at `_dmarc`. When you add a record at a provider, paste only the host part (`send` or `send.mail`), not the whole domain (https://resend.com/llms-full.txt, Cloudflare guide section).
- **Newer domains may show CNAME records instead** ("Domains created after August 2026 may show `CNAME` records instead"): CNAMEs must not be proxied (orange cloud); a domain can show `partially_verified`; Return-Path is set at domain creation and cannot be changed later (https://resend.com/docs/knowledge-base/what-if-my-domain-is-not-verifying; https://resend.com/docs/dashboard/domains/custom-return-path). So copy records from the dashboard; do not hard-code them from this note.
- **Verification time**: "often verify within 15 minutes... can occasionally take up to 72 hours"; use "Restart verification" after 72 hours.
- **Regions**: North Virginia (`us-east-1`), **Ireland (`eu-west-1`)**, São Paulo (`sa-east-1`), Tokyo (`ap-northeast-1`). Region controls where mail is sent from, **not** where data is stored: "All account data, including email metadata, logs, and API records, is stored in the United States regardless of the sending region." Changing a domain's region means deleting and re-adding it and changing DNS (https://resend.com/docs/dashboard/domains/regions). **No Middle East region.** Ireland is the closest of the four to the UAE by my reading of the map (judgment, not in the docs).
- **DMARC**: TXT at `_dmarc`, example `v=DMARC1; p=none; rua=mailto:dmarcreports@example.com;`. "We suggest starting with a policy of `p=none;` before moving to a stricter policy", then `quarantine`, then possibly `reject` "once you know your messages are delivering and fully passing DMARC". A message passes DMARC if SPF **or** DKIM passes and aligns (https://resend.com/docs/dashboard/domains/dmarc).
- **Free plan** (https://resend.com/pricing; https://resend.com/docs/knowledge-base/account-quotas-and-limits): 100 emails/day (UTC calendar day) **and 3,000/month**; the count includes received mail and each To/CC/BCC recipient; **3 verified domains** (not 1); full API, SMTP relay, React Email; data retention 30 days; 1 webhook endpoint; rate limit 10 requests per second per team; bounce rate must stay under 4% and spam rate under 0.08%. **No production approval** is needed on Free.
- **Pro**: $20/month, 50,000 emails/month, 10 domains, no daily limit, extra emails $0.90 per 1,000, overage hard cap 5x. Scale: $90/month, 100,000 emails/month. Extra 100 domains add-on: $20/month.
- **API keys** (https://resend.com/docs/create-an-api-key; https://resend.com/docs/api-reference/api-keys/create-api-key; https://resend.com/docs/knowledge-base/how-to-handle-api-keys): permission is `full_access` or `sending_access` (sending only), optionally restricted to one domain (`domain_id`); a key is shown **once**; keys do not expire; rotate at least every 90 days; delete keys unused for 30 days; last-used dates and per-key logs are visible. Rotation: create the new key, deploy it, confirm in Logs, then delete the old one.
- **SMTP**: host `smtp.resend.com`, username `resend`, password = an API key; ports 25/587/2587 (STARTTLS) and 465/2465 (implicit TLS). Resend's Supabase guide uses port **465**. Resend also offers a one-click Supabase integration that creates a key for you (https://resend.com/docs/send-with-supabase-smtp; https://resend.com/docs/send-with-smtp). Which permission that auto-created key gets is **unverified**, so create the key yourself with sending access limited to the domain.
- **Account MFA**: "There is no setting to require MFA for the whole team"; each member turns it on for their own account (https://resend.com/docs/knowledge-base/how-can-i-add-mfa, referenced from the team settings page text in llms-full).

**SMTP versus the API**

- Supabase Auth to Resend: use **SMTP** (Auth calls SMTP; the built-in setting is the simplest and works on Free).
- api Worker to Resend (owner notifications, confirmations): use the **Resend HTTP API** with `resend` 6.31.0 or plain `fetch`; separate key from Supabase's.
- Alternative for bilingual login mail: Supabase Send Email hook to the api Worker (see Q5, option 3).

**`.ae` and DNS caveats**: I found none in Resend's docs. The only caveat is whether the agency `.ae` domain's registrar lets you edit DNS or delegate nameservers to Cloudflare; that is the separate P0-04 spike. Also, the DKIM value is long; some DNS panels need it split into 255-character strings (Cloudflare handles this). **Unverified** for `.ae` registrars.

## DeepL

### Q10. Plans, Arabic, endpoints, key format, privacy

**Verified facts**

- **Plan change**: the official "DeepL API plans" help article (last edited 2026-06-24, updated 2026-09-29; the web page returns 403 to scripts, so I read its public Zendesk JSON at https://support.deepl.com/api/v2/help_center/en-us/articles/360021200939.json) lists Developer, Growth, Enterprise, and says "The DeepL API Free plan can no longer be purchased" and "The DeepL API Pro plan can no longer be purchased." It still describes API Free as "up to 500,000 characters per month", so **existing** Free subscribers may keep it (whether they keep it long term is **unverified**).
- **API Developer**: "translate up to 1,000,000 characters in total. Once this limit is reached, it is not reset and you will need to upgrade to DeepL API Growth." No speech-to-text. Same article and https://support.deepl.com/api/v2/help_center/en-us/articles/360020685720.json.
- **API Growth**: monthly billing includes 1 million characters and 10 speech-to-text hours; yearly billing includes 12 million characters; usage above that is billed per character; usage limit 50 million characters per month; cost-control limits and per-key limits are available; "Maximum data security (your texts are deleted immediately after the translation or improvement)". Price: **unverified** from DeepL itself; a third-party page (eesel, edited 2026-06-05, https://www.eesel.ai/blog/deepl-pricing) says "$26/month (annual) + usage" and "$27.50/1M chars" overage.
- **Endpoints and keys**: "Free API -> https://api-free.deepl.com; Pro API -> https://api.deepl.com". "DeepL API Free authentication keys can be identified easily by the suffix ':fx'." Auth header: `Authorization: DeepL-Auth-Key <key>`. Keep the key out of client-side code (https://developers.deepl.com/docs/getting-started/auth). The API rejects direct browser requests (CORS), so it must be called from the Worker (https://developers.deepl.com/docs/best-practices/cors-requests.md). Which endpoint and key suffix **Developer** keys use is **unverified** (deepl.com's own structured data still lists `api-free.deepl.com` as the API action target). Choose the base URL from the key suffix and make it configurable.
- **Arabic**: `AR` is in the supported-languages table with translation, glossaries, tag handling, translation memory and style rules enabled, text improvement (Write) disabled (https://developers.deepl.com/docs/getting-started/supported-languages.md). The table does not say separately "source" and "target"; use `GET /v3/languages?resource=translate_text`, which returns `usable_as_source` and `usable_as_target` per language, to confirm at runtime (https://developers.deepl.com/docs/languages/using-the-languages-api.md). Formality is not listed for Arabic in the current table (the January 2024 launch post says formality "will be available at a later date"; that post is over 12 months old). `formality=prefer_more` falls back harmlessly for languages that lack it. DeepL says Arabic is Modern Standard Arabic (launch post, https://www.deepl.com/en/blog/deepl-welcomes-arabic, last updated 2024-01-25), so Gulf dialect wording is not produced.
- **English target code**: in DeepL's `/v3/languages` example, `en` is source only and `en-US` is target only. For Arabic to English send `target_lang` `EN-US` or `EN-GB` (based on that example; confirm with the languages endpoint).
- **Limits**: request body 128 KiB, headers 16 KiB (https://developers.deepl.com/docs/resources/usage-limits.md). Characters counted = source text code points, including whitespace, and counted even if source and target are the same language; with `tag_handling` `html` or `xml`, tags are not billed (https://support.deepl.com/api/v2/help_center/en-us/articles/360020685720.json). HTTP 456 means quota exhausted and must not be retried; retry 429 and 5xx with backoff (DeepL docs index note). `GET /v2/usage` returns current usage and limit.
- **Privacy, Developer plan** (DeepL Terms and Conditions, https://www.deepl.com/en/pro-license):
  - 3.3.2: "DeepL API Developer reserves the right to perpetually store any Content or Processed Content."
  - 8.3.11: "If Customer uses DeepL API Developer, Customer shall not process any personal data with the API", with an indemnity if you do.
  - 3.3.3: DeepL may change or "completely discontinue the free provision of the API at any time".
  - Whether Developer texts are used for **training**: the terms I could read do not say either way; the paid-plan statement is that data "is not used for training models outside your account" (https://support.deepl.com/api/v2/help_center/en-us/articles/26380849099932.json). Treat Developer as **may be retained and used**. Older third-party summaries say Free retains text to improve the networks; not confirmed on a DeepL page today.
- **Privacy, Growth (paid)**: texts deleted immediately after translation; not used for training. DeepL is a German company under GDPR; since 2026 it also uses AWS as a sub-processor and may process content "in any of its global AWS regions" unless you buy a data-residency add-on (sales-assisted, Team, Business, API for Business, Enterprise). Transfers rely on the EU-US Data Privacy Framework and standard contractual clauses (same infrastructure article).
- **Commercial use of Developer**: no non-commercial clause found in the terms, but the plan is described as "limited scope" and "test out the API". **Unverified**; ask DeepL support if Developer will be used for paying customers.
- **Attribution clause** (terms 8.3.3, also applied to Developer by 8.3.10): if you provide an application to end users, "Processed Content displayed to the End Users without manual modification" must carry DeepL's logo or brand name. Our flow has staff review machine translation in the studio, which is manual modification, but this is a legal reading; check with a lawyer before launch.

**Recommended approach for the api Worker (minimal)**

```ts
// Sketch only. Base URL from key suffix; never log the key or the request text.
const base = key.endsWith(":fx") ? "https://api-free.deepl.com" : "https://api.deepl.com";
const res = await fetch(`${base}/v2/translate`, {
  method: "POST",
  headers: { "content-type": "application/json", authorization: `DeepL-Auth-Key ${key}` },
  body: JSON.stringify({
    text: [text],
    source_lang: "EN",
    target_lang: "AR",
    tag_handling: "html",
  }),
});
if (res.status === 456) throw new Error("DeepL quota exhausted"); // do not retry
```

Rules for the Translate button: send only the specific text fields being translated (titles, descriptions), **never** form submissions, requests, customer names, phone numbers or emails; keep a per-request character counter and show `GET /v2/usage` remaining characters; show a clear error on 456; the result is a suggestion staff must accept.

## Pitfalls and gotchas

- **General "Europe" region** can resolve to London or Zurich; always pick the specific Frankfurt entry.
- **Free project quota is per Owner/Admin member**, not per organization. Check both developers' existing projects before creating `dev`.
- **Nano in a paid organization is billed like Micro** and is not auto-upgraded. A prod project created on Free and later upgraded keeps Nano (billed at about $10) until someone changes it, with a brief restart.
- **A secret key cannot be used in any browser, even on `localhost`** (the studio and portal must only ever hold the publishable key), and `supabase projects api-keys` and `supabase link` can expose secret keys through the token that runs them.
- **The classic token from `supabase login` has account-wide power.** Prefer a scoped token, and none at all for prod on laptops.
- **Blanket `aal2` RLS locks owners out** (see Q4).
- **`signInWithOtp` with `shouldCreateUser: false` reveals whether an email has an account** (open bug). Rate limits and CAPTCHA reduce the abuse, not the leak.
- **Resend's 100/day is shared** across OTP codes and owner notifications. Set Auth's email rate limit (default 30/hour after custom SMTP, which is up to 720/day) below what Resend Free allows, and enable Turnstile on the portal login.
- **Do not proxy Resend DNS records through Cloudflare** (grey cloud, DNS only); a proxied CNAME never verifies.
- **Turn off Resend link and open tracking** for the auth sending domain, otherwise links and codes can be rewritten.
- **DMARC on the root domain affects all mail sent from that domain** (staff mailbox provider, etc.). Add `p=none` first and read reports before `quarantine`. (General email practice, not from Resend's page.)
- **Network Restrictions and Cloudflare Workers**: the setting limits IP ranges for direct Postgres and pooler connections only, but GitHub-hosted CI runners for `db push` also have changing IPs, so enabling it would probably break CI. Skip it. (The first half is from https://supabase.com/docs/guides/security/platform-security; the CI point is my inference.)
- **DeepL Developer allowance is finite.** 1,000,000 characters total; plan a usage counter and a decision date to move to Growth.
- **DeepL rejects browser calls**; the studio must call it through the api Worker (or a local `wrangler dev` Worker).
- **Dashboard menu names differ between docs** (for example SMTP settings under "Authentication > Emails" versus "Authentication > Email > SMTP Settings"); search the dashboard if a label moves.

## Conflicts and unverified items

**Conflicts between sources**

1. **Prompt P0-00 ("prod on Pro", Must) versus plan §8 ("switch both to paid plans before the first site goes live")**: ask the user (Flag 1).
2. **Plan §8 / Appendix A assume a DeepL free tier**; DeepL's help center says API Free can no longer be purchased (Flag 4). Appendix A's "DeepL API free-tier limits: Not confirmed" is now answered: no new Free; Developer = 1M characters in total.
3. **Resend free domains**: the question asked about "only 1 domain"; Resend's pricing page and quota doc both say **3**.
4. **Resend says "25 emails/hour" after connecting SMTP**; Supabase's custom SMTP page says **30 per hour**. Both are adjustable; use Supabase's value and set your own.
5. **Supabase production checklist rate-limit table** (360 OTPs per hour, and so on) differs from the current **Rate limits** page (30 requests per 5 minutes per IP, 60 seconds per user). Use the dedicated Rate limits page.
6. **Pause restore window**: a 2024 changelog says 90 days; the current pausing docs say **1 year**. Current docs preferred.
7. **OTP length**: the templates page says `{{ .Token }}` is a "6-digit" code; the config reference and Management API allow **6 to 10**. Do not hard-code 6 in the UI.
8. **Legacy keys on new projects**: the 2025 announcement says new projects have none; the current guide still explains how to disable legacy keys. Check the dashboard.

**Unverified (could not confirm from a primary source)**

- Whether a newly created 2026 project has a publishable key and secret key pre-generated, and whether legacy keys appear at all.
- The exact label and location of the automatic-RLS option at project creation ("Automatically expose new tables" is confirmed by the announcement).
- Whether a Supabase plan upgrade from Free to Pro causes any downtime (docs describe only the compute change, under 2 minutes); whether UAE invoices get VAT.
- `GET https://<ref>.supabase.co/auth/v1/settings` (with the publishable key in the `apikey` header) as a non-secret way for Claude to check `disable_signup` and enabled providers: believed to exist, not in the docs I read; test in P0-02.
- `Confirm email` default on new hosted projects (docs show the local default as off).
- DeepL: official Growth price; Developer key format and endpoint; whether Developer texts train models; commercial use on Developer; Arabic availability details on Developer (Growth includes "next-generation language model and additional languages"; Arabic is listed in the public table with no plan restriction); formality for Arabic.
- Resend: which permissions the one-click Supabase integration gives its key; whether account MFA has any plan restriction; exact real-world format of Resend keys. The repo scanner expects `re_<8+ chars>_<16+ chars>`, while Resend's docs only show `re_xxxxxxxxx`.
- Any `.ae`-specific DNS problem for Resend records (P0-04).

**Age of sources**: the JWT signing key blog is dated 14 Jul 2025 and the key announcement 17 Jun 2025 (over 12 months old, but consistent with current docs). The DeepL Arabic post is 2024-01-25 (over 12 months old). Everything else was read on 2026-09-29 and shows updates from 2026.

## Follow-ups (not done here, out of scope)

- The repo secret scanner (`scripts/check-no-secrets.mjs`) does not yet look for: Supabase personal access tokens (`sbp_…` and `sbp_fc…`), DeepL keys (a UUID ending `:fx`), Postgres connection strings with passwords, or hook secrets (`whsec_`). The Resend pattern may be too strict (see unverified list). Also the local `sb_secret_` key printed by `supabase start` would trip the scanner if pasted into docs.
- `gh` and `wrangler` are not installed on this machine (`which` found neither), and the Supabase CLI is not installed (planned for P0-02). The GitHub steps of P0-00 need `gh` installed and authenticated by the developers.
- Record a PDPL transfer note (plan §23) for all three: Supabase (Frankfurt), Resend (account data in the US, mail sent from Ireland), DeepL (EU plus AWS regions worldwide unless a data-residency add-on is bought).
- Add ADR or plan updates once the user decides Flags 1 and 4 (plan §8 cost table, Appendix A row for DeepL).

## Sources (all retrieved 2026-09-29)

Supabase

- Pricing: https://supabase.com/pricing
- Billing FAQ: https://supabase.com/docs/guides/platform/billing-faq
- Compute usage and credits: https://supabase.com/docs/guides/platform/manage-your-usage/compute
- Compute and disk: https://supabase.com/docs/guides/platform/compute-and-disk
- Regions: https://supabase.com/docs/guides/platform/regions
- Project pausing: https://supabase.com/docs/guides/platform/free-project-pausing
- Project transfers: https://supabase.com/docs/guides/platform/project-transfer
- API keys: https://supabase.com/docs/guides/getting-started/api-keys
- API keys announcement (last updated 17 Jun 2025): https://github.com/orgs/supabase/discussions/29260
- JWT signing keys: https://supabase.com/docs/guides/auth/signing-keys and https://supabase.com/blog/jwt-signing-keys (14 Jul 2025)
- Account MFA: https://supabase.com/docs/guides/platform/multi-factor-authentication
- Organization MFA enforcement: https://supabase.com/docs/guides/platform/mfa/org-mfa-enforcement
- Platform security controls: https://supabase.com/docs/guides/security/platform-security
- Auth MFA and TOTP: https://supabase.com/docs/guides/auth/auth-mfa and https://supabase.com/docs/guides/auth/auth-mfa/totp
- Passwordless email (OTP): https://supabase.com/docs/guides/auth/auth-email-passwordless
- Email templates: https://supabase.com/docs/guides/auth/auth-email-templates
- Custom SMTP: https://supabase.com/docs/guides/auth/auth-smtp
- Auth rate limits: https://supabase.com/docs/guides/auth/rate-limits
- General auth configuration: https://supabase.com/docs/guides/auth/general-configuration
- Password security: https://supabase.com/docs/guides/auth/password-security
- CAPTCHA: https://supabase.com/docs/guides/auth/auth-captcha
- Redirect URLs: https://supabase.com/docs/guides/auth/redirect-urls
- Auth hooks and Send Email hook: https://supabase.com/docs/guides/auth/auth-hooks and https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook
- Production checklist: https://supabase.com/docs/guides/deployment/going-into-prod
- Securing your API: https://supabase.com/docs/guides/api/securing-your-api
- Data API default grants announcement (28 Apr 2026): https://github.com/orgs/supabase/discussions/45329
- Row Level Security and event triggers: https://supabase.com/docs/guides/database/postgres/row-level-security and https://supabase.com/docs/guides/database/postgres/event-triggers
- Personal access tokens: https://supabase.com/docs/guides/platform/personal-access-tokens
- Personal access token expiry (changelog): https://supabase.com/changelog/38248-personal-access-tokens-expiration-usage-tracking
- CLI reference and config reference: https://supabase.com/docs/reference/cli/supabase-login (the CLI reference is one long page; login, link, projects and db sections are on it) and https://supabase.com/docs/guides/local-development/cli/config
- CLI help output: `npx supabase@2.118.0 projects create --help`, `login --help`, `projects list --help`
- Management API schema (auth config fields): https://api.supabase.com/api/v1-json
- OTP enumeration issue: https://github.com/supabase/auth/issues/1547
- npm registry: `npm view supabase|@supabase/supabase-js|resend|deepl-node version license`

Resend

- Pricing: https://resend.com/pricing
- Quotas and limits: https://resend.com/docs/knowledge-base/account-quotas-and-limits
- Add a domain: https://resend.com/docs/add-a-domain
- Verified domains: https://resend.com/docs/dashboard/domains/introduction
- Domain not verifying (CNAME note): https://resend.com/docs/knowledge-base/what-if-my-domain-is-not-verifying
- Custom Return-Path: https://resend.com/docs/dashboard/domains/custom-return-path
- Regions: https://resend.com/docs/dashboard/domains/regions
- DMARC: https://resend.com/docs/dashboard/domains/dmarc
- Subdomain versus root: https://resend.com/docs/knowledge-base/is-it-better-to-send-emails-from-a-subdomain-or-the-root-domain
- API keys: https://resend.com/docs/create-an-api-key, https://resend.com/docs/api-reference/api-keys/create-api-key, https://resend.com/docs/knowledge-base/how-to-handle-api-keys, https://resend.com/docs/dashboard/api-keys/introduction
- SMTP and Supabase SMTP: https://resend.com/docs/send-with-smtp and https://resend.com/docs/send-with-supabase-smtp
- Supabase deliverability and getting started: https://resend.com/docs/knowledge-base/how-do-i-maximize-deliverability-for-supabase-auth-emails and https://resend.com/docs/knowledge-base/getting-started-with-resend-and-supabase
- Production approval: https://resend.com/docs/knowledge-base/does-resend-require-production-approval
- Full docs (DNS record examples, MFA note): https://resend.com/docs/llms-full.txt

DeepL

- API plans (help center, read through its public JSON): https://support.deepl.com/hc/en-us/articles/360021200939-DeepL-API-plans (JSON: https://support.deepl.com/api/v2/help_center/en-us/articles/360021200939.json)
- Usage count and billing: https://support.deepl.com/hc/en-us/articles/360020685720-Usage-count-and-billing-in-DeepL-API
- Infrastructure and data protection: https://support.deepl.com/hc/en-us/articles/26380849099932
- Terms and Conditions: https://www.deepl.com/en/pro-license
- Auth and endpoints: https://developers.deepl.com/docs/getting-started/auth
- Supported languages: https://developers.deepl.com/docs/getting-started/supported-languages
- Languages API: https://developers.deepl.com/docs/languages/using-the-languages-api
- Translate text reference: https://developers.deepl.com/api-reference/translate/request-translation
- Usage and limits: https://developers.deepl.com/docs/resources/usage-limits
- Privacy: https://developers.deepl.com/docs/resources/privacy
- Quickstart: https://developers.deepl.com/docs/getting-started/quickstart
- Arabic announcement (2024-01-25): https://www.deepl.com/en/blog/deepl-welcomes-arabic
- DeepL API structured data (offers Developer, Growth, Enterprise API): https://www.deepl.com/en/pro-api
- Third-party price check (weaker evidence, edited 2026-06-05): https://www.eesel.ai/blog/deepl-pricing
