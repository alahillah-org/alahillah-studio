# Owner portal sign-in: email OTP, sessions, local mail capture, staff flow (P1-14)

Date: 2026-10-12 · Prompt: [P1-14](../prompts/phase-1/P1-14-owner-portal.md) · Installed versions: @supabase/supabase-js 2.117.2 (auth-js 2.117.2; **2.117.3 was published 2026-10-07**, `npm view`), Supabase CLI 2.119.0 (2.120.0 is on npm). Local stack seen running: GoTrue v2.197.0, Mailpit v1.30.2 (`docker ps`). `node_modules` is not installed in this worktree, so supabase-js behaviour was read from the published 2.117.2 files on unpkg (`@supabase/auth-js@2.117.2/dist/module/GoTrueClient.js`, `@supabase/supabase-js@2.117.2/dist/index.mjs`), which are the files pnpm installs.

Builds on: [P0-02 sections 4-5](2026-09-30-P0-02-supabase-security.md), [P0-05 section 6/8.4](2026-10-01-P0-05-owner-change-loop.md), [P0-00](2026-09-29-p0-00-supabase-resend-deepl.md), [P1-07](2026-10-06-P1-07-studio-auth.md). Not repeated unless something changed.

## Summary (what to do)

- **Codes only, no pasted-link path** once custom SMTP is on. Keep `signInWithOtp({ email, options: { shouldCreateUser: false } })` then `verifyOtp({ email, token, type: 'email' })`. Wrong, expired, unknown-email and already-used codes are **all** `403 otp_expired` ("Token has expired or is invalid"), so the UI shows one message ("wrong or expired code") plus "send a new code". There is no per-code attempt counter; the only brake is the verify limit per IP (30 per 5 min) which returns `429 over_request_rate_limit`.
- **Map errors by code, not text:** `otp_expired` (403) wrong/expired; `over_email_send_rate_limit` (429) resend too soon or hourly email cap; `over_request_rate_limit` (429) too many attempts from this network; `otp_disabled` (422) unknown email on send (show the normal "enter code" screen); `email_address_not_authorized` / `validation_failed` (400) generic "could not send". The current `otpErrorKey` in `apps/portal/src/model.ts` already matches this; add `validation_failed`/`email_address_*` only if a separate message is wanted.
- **Never hard-code 6.** Length is 6-10 (`auth.email.otp_length`). Use `inputMode="numeric"`, `autoComplete="one-time-code"`, trim and strip inner spaces, and accept 6-10 digits client-side (or no length check at all; the server decides). The prompt's "6-digit" is the configured value, not a fixed limit.
- **Sign-out:** the "Sign out" button calls `signOut({ scope: 'local' })`. The package default is `'global'` (every device), so an explicit scope is mandatory. Offer "Sign out of all devices" as a separate, confirmed action (`'global'`), and optionally "Sign out other devices" (`'others'`, keeps this session).
- **On sign-out clear:** the Supabase keys are removed by `signOut` itself (see facts); also clear our own query cache/in-memory state in the `SIGNED_OUT` handler (it fires in other tabs too through BroadcastChannel), never put API responses in a service-worker cache, and keep only non-personal preferences (language, "tour seen" flag keyed by nothing personal or by user id).
- **Local E2E:** Mailpit is on `http://127.0.0.1:54324` (`[local_smtp] port` in our `supabase/config.toml`). The **default local magic-link email has no code** (link only), so add `[auth.email.template.magic_link]` with a `content_path` to a small template printing `{{ .Token }}`; the same template file is then the starting point for the hosted template. Read the code with `GET /api/v1/search?query=to:<email>&limit=1`, then `GET /api/v1/message/<ID>` and parse `.Text`.
- **Agency staff in the portal:** a separate "Agency staff sign-in" (email + password, then TOTP `mfa.challengeAndVerify`) is acceptable and low-risk because RLS, not the UI, grants access: aal1 staff see nothing beyond their own `staff_profiles` row (and any company they are a member of). Reuse the P1-07 flow as a small shared module; no new migration is needed.
- **Hosted checklist before real owners:** custom SMTP (Resend) on, template shows `{{ .Token }}`, OTP length 6 and expiry 900-1800 s, signups off, Site URL = portal address, auth emails-per-hour limit raised from the SMTP default of 30 only as needed. Separate from the P1-13 pending AC1 live evidence (owner-alert email from the `api` Worker).

## Verified facts

### 1. Email OTP

- API shape, `shouldCreateUser: false`, `{{ .Token }}` requirement, `type: 'email'`: P0-02 section 5 and https://supabase.com/docs/guides/auth/auth-email-passwordless (re-read today: "Modify the template to include the `{{ .Token }}` variable"; "By default, a user can only request an OTP once every 60 seconds, and they expire after 1 hour.").
- **Error codes** (supabase/auth master, files read today; `apierrors.New...Error`):
  - Verify with a wrong/expired/used/unknown-user token: `403 otp_expired`, message "Token has expired or is invalid" (`internal/api/verify.go:726,775,783`; unknown email also maps to the same code at the user lookup, so an attacker cannot tell). Source: https://raw.githubusercontent.com/supabase/auth/master/internal/api/verify.go
  - Send again within the per-user window: `429 over_email_send_rate_limit` ("For security purposes, you can only request this after N seconds", `validateSentWithinFrequencyLimit`, `internal/api/mail.go:723-727`). The same code is used when the project-wide hourly email cap is hit (`mail.go:342-700`, `EmailRateLimitExceeded`).
  - Per-IP limiter: `429 over_request_rate_limit` ("Request rate limit reached", `internal/api/middleware.go:117,126`). This covers `/otp` (30 per 5 min per IP, "sign-ups and sign-ins" group) and `/verify` (30 per 5 min per IP). https://supabase.com/docs/guides/auth/rate-limits
  - Unknown email with `shouldCreateUser: false`: `422 otp_disabled` "Signups not allowed for otp" (`internal/api/otp.go:83`). Open enumeration issue https://github.com/supabase/auth/issues/1547 (as recorded in P0-00; Supabase prefers rate limiting). Our UI already treats it as success.
  - Other codes in the official table (https://supabase.com/docs/guides/auth/debugging/error-codes, which lists code + meaning but **no HTTP status**): `email_address_not_authorized` (default SMTP only sends to org members), `validation_failed`, `user_banned`, `signup_disabled`, `over_sms_send_rate_limit`. `user_banned` surfaces on verify (`verify.go`, banned user check), so a banned owner gets a distinct 403: map to the generic failure message, not "wrong code".
- **No attempt counter:** `isOtpValid` only compares the token and checks `sentAt + otp_exp` (`verify.go:789-798`). "Too many attempts" therefore appears only as the IP limiter's `over_request_rate_limit`. A 6-digit code has 1,000,000 values and an attacker gets 30 tries per 5 min per IP, so a short `otp_expiry` (900-1800 s, already recommended in P0-00) is the practical hardening; a longer code (up to 10) is the other lever.
- **A new send replaces the old code** for that user (one `recovery_token` column, regenerated on each send, `mail.go:398-440`). After "Resend" the earlier code stops working: say so in the UI hint ("use the newest email").
- **Length and expiry:** `auth.email.otp_length` default 6, "Must be between 6 and 10 digits"; `auth.email.otp_expiry` default 3600 s; `auth.email.max_frequency` default `1m`; `auth.rate_limit.email_sent` default 2 and "Requires auth.email.smtp to be enabled"; `auth.rate_limit.token_verifications` 30. https://supabase.com/docs/guides/local-development/cli/config
- Our `supabase/config.toml`: `[auth.email] otp_length = 6`, `otp_expiry = 3600`, `max_frequency = "1s"` (line 230, **not** the 1-minute default), `enable_signup = false` under `[auth]` (line 176), `[auth.rate_limit] email_sent = 2` (line 199, has no effect locally without SMTP). Confirmed in the running auth container env: `GOTRUE_SMTP_MAX_FREQUENCY=1s`, `GOTRUE_MAILER_OTP_LENGTH=6`, `GOTRUE_MAILER_OTP_EXP=3600`, `GOTRUE_RATE_LIMIT_EMAIL_SENT=360000`, `GOTRUE_RATE_LIMIT_VERIFY=30`, `GOTRUE_DISABLE_SIGNUP=true`, `GOTRUE_EXTERNAL_EMAIL_ENABLED=true`. **Consequence:** locally the resend cooldown is 1 s and the `over_email_send_rate_limit` path does not trigger from the 60 s rule, so the E2E for "resend too soon" must either stub the response (`page.route`) or set `max_frequency = "60s"` for that run. The UI's own 60 s countdown (`RESEND_COOLDOWN_MS` in `SignIn.tsx`) mirrors the hosted default but not a configured value; treat it as UX, and on `over_email_send_rate_limit` restart the countdown.
- **Hosted limits:** built-in email: 2 emails/hour project-wide, only to org members; after custom SMTP "a low rate-limit of 30 messages per hour is imposed", adjustable under Authentication > Rate Limits (https://supabase.com/docs/guides/auth/auth-smtp; P0-00). The rate-limits page states no default for custom SMTP (re-read today). Resend Free also caps 100/day shared with all mail (P0-00), so login-code traffic can starve owner notifications.

### 2. Why not magic links

- Supabase's own template page, section "Limitations > Email prefetching": "Certain email providers may have spam detection or other security features that prefetch URL links from incoming emails", so "the `{{ .ConfirmationURL }}` sent will be consumed instantly", giving "Token has expired or is invalid". Mitigations it lists: an email OTP (token in the template, user types it), or a link to a confirmation page where a button click does the verify. https://supabase.com/docs/guides/auth/auth-email-templates
- Supabase troubleshooting: https://supabase.com/docs/guides/troubleshooting/otp-verification-failures-token-has-expired-or-otp_expired-errors-5ee4d0 (names prefetching as a common cause of `otp_expired`); real-world report of scanners in institutions: https://github.com/orgs/supabase/discussions/41618 (not opened in full; title only, treat as supporting).
- Our own evidence: the P0-05 hosted run saw `#error=...otp_expired` after a link was opened once (cause unproven; P0-05 section 8.4).

### 3. Session persistence, refresh, sign-out (auth-js 2.117.2 source)

- **Storage key:** supabase-js defaults it to `sb-${hostname.split('.')[0]}-auth-token` (`supabase-js/dist/index.mjs:651`), e.g. `sb-<project-ref>-auth-token` hosted and `sb-127-auth-token` for `http://127.0.0.1:54321`. Stored in `localStorage` in the browser (default `persistSession: true`). Companion keys: `<key>-user` and PKCE `<key>-code-verifier` (`GoTrueClient.js:4429-4433` removes `<key>`, PKCE verifiers and `<key>-user`). The throwaway `portal-link-check` client uses `persistSession: false`, so it writes nothing (that client goes away with the link fallback).
- **Refresh:** `autoRefreshToken: true` runs a ticker only while the tab is **visible**: on `visibilitychange` to `hidden` it stops (`_stopAutoRefresh`), on `visible` it restarts and runs `_recoverAndRefresh()` (`GoTrueClient.js:4745-4790`). So a phone left in the background resumes with a refresh on return; if the refresh token was already used outside the 10 s reuse interval, the session is terminated (`refresh_token_already_used`), which shows as a `SIGNED_OUT` event. Access token lifetime: `jwt_expiry` 3600 s. Refresh tokens never expire but are single use (https://supabase.com/docs/guides/auth/sessions). Session timebox and inactivity timeout are **Pro-plan** settings (same page; `auth.sessions.timebox` / `inactivity_timeout` in config.toml, default none).
- **Cross-tab:** a `BroadcastChannel(storageKey)` forwards `SIGNED_IN`, `TOKEN_REFRESHED`, `SIGNED_OUT` to other tabs (`GoTrueClient.js:267-290`), so one `onAuthStateChange` subscription per tab handles sign-out everywhere in the browser.
- **signOut:** `signOut(options = { scope: 'global' })` (`GoTrueClient.js:3414`). Own JSDoc: global signs out "on every device"; `{ scope: 'local' }` "is usually what apps want on a 'Sign out' button"; `{ scope: 'others' }` signs out all other sessions and keeps this one. The local session is removed from storage even if the server call fails with something other than 401/403/404 (`scope !== 'others'` branches, lines 3436-3452). Access token JWT stays valid until expiry after sign-out (JSDoc line 3397 and https://supabase.com/docs/guides/auth/sessions): RLS does not check that the session still exists, so a stolen access token works up to 1 hour. Shorter `jwt_expiry` narrows this; not recommended below the 5-minute range the sessions page cites without a reason.
- **Do not** put anything personal into the service worker cache or IndexedDB without wiring it to the `SIGNED_OUT` handler (P1-14 "Must not": no personal data cached offline beyond the session).

### 4. Local email capture (CLI 2.119)

- Our config uses `[local_smtp]` (`enabled = true`, `port = 54324`; `smtp_port`/`pop3_port` commented, lines 101-110). The official config page still documents only `[inbucket]` with ports 54324/54325/54326 (https://supabase.com/docs/guides/local-development/cli/config, fetched today): **docs lag the CLI**; trust our generated `config.toml`.
- The service is **Mailpit v1.30.2** (container `supabase_inbucket_alahillah-studio`, image `public.ecr.aws/supabase/mailpit:v1.30.2`, host port 54324 -> 8025). `GET http://127.0.0.1:54324/api/v1/info` returned `{"Version":"v1.30.2",...}` and `/api/v1/messages`, `/api/v1/search`, `/api/v1/message/{ID}`, `/api/v1/message/{ID}/raw`, `DELETE`-style paths appear in the instance's `/api/v1/swagger.json`. Empty mailbox: `/api/v1/search?query=to:a@b.test&limit=1` returned `{"total":0,"messages":[],...}`. `/api/v1/message/latest` returned 404 on the empty box (works only when a message exists: unverified; prefer search then by ID).
- Search syntax https://mailpit.axllent.org/docs/usage/search-filters/: `to:`, `subject:`, `after:`; case-insensitive, **contains** match, so use a unique address per test (`e2e-owner-<uuid>@example.test` as in `apps/portal/e2e/owner.ts`).
- API reference lives in the running instance (`/api/v1/swagger.json`, interactive docs at `/api/v1/`): the docs page https://mailpit.axllent.org/docs/api-v1/ lists none of the endpoints.
- Message JSON fields (`ID`, `To[].Address`, `Subject`, `Text`, `HTML`, `Created`): from Mailpit's API as I know it; **unverified here because the mailbox was empty** (no message to inspect). The first E2E run should log one message to confirm.
- **Template:** `[auth.email.template.magic_link]` takes `subject` and `content_path` (relative path to HTML), restart the stack after changes (`supabase stop && supabase start`). https://supabase.com/docs/guides/local-development/customizing-email-templates. Variables: `{{ .Token }}`, `{{ .TokenHash }}`, `{{ .ConfirmationURL }}`, `{{ .SiteURL }}`, `{{ .Email }}`. The default magic-link body is a link; the P0-05 local run only worked by pasting the link, which confirms there is no code in the default (the default template text itself was not located in the auth source: unverified).
- The same page says `{{ .Token }}` is an "8-digit OTP" while other pages say 6: a docs inconsistency; the length is whatever `otp_length` says (6 here).
- Parsing in E2E: the template should wrap the code in a distinctive marker, for example `<p>Code: <strong data-code>{{ .Token }}</strong></p>` and also print `Code: {{ .Token }}` in the text part, then `/Code:\s*(\d{6,10})/` on `.Text`. Mailpit generates the text part from HTML.

### 5. Agency staff in the portal

- P1-07 flow (re-read): `signInWithPassword` -> `mfa.getAuthenticatorAssuranceLevel()` -> if `nextLevel === 'aal2'`, `mfa.listFactors()` and `mfa.challengeAndVerify({ factorId, code })`; if no verified factor, the studio enrols (clean unverified factors, `enroll`, QR, `challengeAndVerify`). TOTP is enabled locally (`config.toml` 298-305).
- RLS (`supabase/migrations/20260930192620_tenancy.sql:107-200`): `private.is_agency_staff()` = `aal = 'aal2'` **and** a `staff_profiles` row. Companies, memberships (and every tenant table following the same pattern) are readable/writable by staff only at aal2. At aal1 a staff user is an ordinary authenticated user: sees only companies where they have a `memberships` row, and can read their own `staff_profiles` row (`user_id = auth.uid()`), which is how the UI can detect "staff, needs the second step". A password session is never enough.
- Therefore a portal "Agency staff sign-in" is safe: the UI is convenience only. Simple version: a small link under the owner form to a second form (email + password), then the TOTP step, then the company switcher lists `companies` (RLS returns all at aal2). Suggested guards: after sign-in re-check `getAuthenticatorAssuranceLevel()` is `aal2/aal2`; if an owner-flow user ends up at `nextLevel === 'aal2'` (staff who used the email code), show the TOTP step rather than an empty portal. The aal upgrade works from any first factor (email code or password): amr lists both (P0-02 section 4).
- Do **not** offer TOTP enrolment in the portal: the first factor can be enrolled at aal1 (P0-02 section 4 "Bootstrap risk"), so enrolment stays in the supervised studio/staff set-up.
- Limits: MFA challenge+verify is 15 per minute per IP, not changeable (rate-limits page). Verifying TOTP deletes the user's other sessions below aal2 (P0-02, from `internal/api/mfa.go`): a staff member verifying in the portal ends their aal1 sessions elsewhere, but not another aal2 session (studio). Different origins (different ports) have separate `localStorage`, so portal and studio sessions do not clash locally.
- `mfa.*` types and aal semantics are version-matched in P1-07 (auth-js 2.117.2 `.d.ts`); not re-read for 2.117.3.

### 6. Hosted settings (dev and prod, per project)

- Authentication > Sign In / Providers > Email: **Allow new users to sign up = off** (invite only, matches local `enable_signup = false`); do **not** disable the Email provider itself (`GOTRUE_EXTERNAL_EMAIL_ENABLED=true` locally even with signup off). Keep "Confirm email" irrelevant: owners are created confirmed through the admin API with `email_confirm: true`.
- Email OTP length 6 and expiration 900-1800 s (P0-00 item; the expiry also governs every other email link type: auth-email-passwordless page).
- Authentication > SMTP: Resend (`smtp.resend.com`, 465, user `resend`, key as password, sender on the verified sending subdomain), per P0-00 steps 19-20. Prerequisite for editing the template: the dashboard says "Set up custom SMTP to edit templates" (P0-05 8.4).
- Authentication > Emails > "Magic link" template: subject and body (bilingual in one body; one template per project, no per-locale) printing `{{ .Token }}`, no `{{ .ConfirmationURL }}` so a scanner has nothing to click. Without that the owner still receives a link.
- URL Configuration: **Site URL = the portal origin** (`https://portal.<agency-domain>`); it is used in email content and as the default redirect. Redirect URLs allow-list is **not needed** for code sign-in (no redirect, `detectSessionInUrl: false`); add the portal origin only if a link ever returns. Local equivalent: `site_url` in `config.toml` (still `http://127.0.0.1:3000`; the portal E2E uses port 3120, harmless for codes).
- Authentication > Rate Limits: emails per hour (default 30 once SMTP is custom): raise only after measuring; also consider CAPTCHA (P0-00 pitfall 5).
- **Separate from P1-13:** the P1-13 pending item is AC1 _live evidence_ that the `api` Worker sends owner-alert mail through Resend from the outbox (docs/prompts/README.md row P1-13). The P1-14 prerequisite is Supabase Auth's own SMTP setting. Both use Resend and the same verified domain, but different keys (`supabase-smtp-*` vs `api-worker-*`, P0-00) and either can be done first; owners cannot receive codes until the Auth SMTP is set.

## Recommended approach

1. **Sign-in component** stays as is minus the link fallback: remove `link-sign-in.ts`, `createLinkCheckClient`, `parseSignInInput`'s link branch, and the "linkInvalid"/"linkOtherEmail" messages; set `inputMode="numeric"`; normalise with `value.replace(/\s+/g, '')` and send as `token`; submit only when non-empty (let the server judge length, or allow `^\d{6,10}$`).
2. **Error mapping** (single helper, unit-tested against the codes above): `otp_expired` -> "wrong or expired code, send a new one"; `over_email_send_rate_limit` -> "wait before asking again" and restart the countdown; `over_request_rate_limit` / any 429 -> "too many attempts, try again in a few minutes"; `status` 0/undefined -> offline message; else generic. Keep `otp_disabled` as success on send.
3. **Session handling:** one `createClient` with `persistSession: true`, `autoRefreshToken: true`, `detectSessionInUrl: false`; subscribe to `onAuthStateChange` once; on `SIGNED_OUT` clear the query cache and any state. Add an explicit `storageKey` only if two portals could share an origin (not the case).
4. **Sign-out UI:** "Sign out" -> `signOut({ scope: 'local' })`; in settings "Sign out of all devices" -> confirm dialog -> `signOut({ scope: 'global' })`; optional "Sign out other devices" -> `signOut({ scope: 'others' })`. All three must be bilingual and show errors (a failed server call still clears the local session except `others`).
5. **E2E helper** (portal e2e, Node side, no secret in the browser):

```ts
// apps/portal/e2e/mail.ts (sketch; confirm field names on first run)
const MAILPIT = "http://127.0.0.1:54324"; // [local_smtp] port in supabase/config.toml
export async function latestCode(email: string): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const found = await (
      await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}&limit=1`)
    ).json();
    const id = found.messages?.[0]?.ID;
    if (id) {
      const msg = await (await fetch(`${MAILPIT}/api/v1/message/${id}`)).json();
      const m = /Code:\s*(\d{6,10})/.exec(msg.Text ?? "");
      if (m) return m[1];
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`no code mail for ${email}`);
}
```

Local template file e.g. `supabase/templates/magic_link.html` plus `[auth.email.template.magic_link] subject = "Your Al Ahillah code / رمز الدخول" content_path = "./supabase/templates/magic_link.html"` (path style as in the config's own commented `invite` example). The owner user is created per test with the admin API (`email_confirm: true`) as `apps/portal/e2e/owner.ts` already does; for the code path create it **without** a password sign-in. 6. **Staff sign-in** as a small second route/form reusing P1-07 logic (consider moving the TOTP helpers into `@alahillah/data` or a shared package only if both apps need identical code; otherwise copy the 30 lines, since rule 1 is about customer code, not apps).

## Pitfalls / gotchas

- `signOut()` with no argument signs the owner out of **every** device (and a staff user out of the studio). Always pass a scope.
- Local `max_frequency = "1s"` and no hourly cap hide rate-limit behaviour that hosted shows; test the 429 branches with a stubbed route, and run one manual check on dev after SMTP.
- Resend replaces the previous code: two quick resends make the first email's code useless; the "email arrives late" case then fails with `otp_expired`.
- `otp_expired` also appears for a typo or someone else's code; never say "your code expired" only. Text: "This code is wrong or has expired."
- `signInWithOtp` for a **confirmed** user uses the Magic Link template; for an unconfirmed one it sends "Confirm signup" (P0-05). Create owners with `email_confirm: true`. The dashboard's "Send invitation" sends an `invite` mail that `verifyOtp({ type: 'email' })` does not accept (P0-05); onboarding must use create-then-tell-them-to-sign-in.
- An aal2 staff session still needs to be re-checked after `mfa.verify` (new tokens); the client stores them, `onAuthStateChange` fires `TOKEN_REFRESHED`/`SIGNED_IN` (not re-verified for 2.117.2 here).
- The MFA/OTP per-IP limits are shared by everyone on a mobile carrier's NAT or office network: a busy office could see `over_request_rate_limit`; message it as "try again in a few minutes", not "you did something wrong".
- Keep access tokens out of the PWA cache: the service worker must not cache requests to `*.supabase.co` or responses carrying `Authorization`.
- Bundle `supabase-js` is 56.5 kB gzip (P0-05); unchanged by this work.
- `@supabase/supabase-js` 2.117.3 exists (2026-10-07). Bumping is a separate, deliberate step (rule 10); nothing here requires it. I did not read the 2.117.3 changelog.

## Conflicts and unverified items

- **Prompt vs research:** the prompt says "email -> 6-digit code". The server allows 6-10 and the UI must not hard-code it; 6 is just our configured value. Not a blocker.
- **Docs conflict:** the local template page calls `{{ .Token }}` an "8-digit OTP"; the config reference says default 6 and range 6-10; the running container says 6. Use the config.
- **Docs lag:** CLI config reference documents `[inbucket]`; our CLI 2.119 config and stack use `[local_smtp]` and Mailpit.
- Prompt says "too many attempts" is an error to handle: there is no per-code attempt lockout, only the IP rate limit (`429 over_request_rate_limit`). Treat that as the "too many attempts" message.
- Unverified: Mailpit message JSON field names (mailbox was empty); `GET /api/v1/message/latest` with messages present; default magic-link template text in GoTrue v2.197.0; whether `validation_failed` (malformed email) needs its own message; behaviour changes in supabase-js 2.117.3; whether a custom-SMTP project's default hourly cap is still 30 today (P0-00 and the auth-smtp page said so on 2026-09-29; the rate-limits page today gives no number); the exact HTTP status of each code in the official table (the table lists none; statuses above are from the auth Go source).
- Not researched here (other bullets in the prompt's "Research first"): PWA tooling, routing/data fetching, Cloudflare hosting.

## Sources

- Repo: `apps/portal/src/{SignIn.tsx,supabase.ts,link-sign-in.ts,model.ts}`, `apps/portal/e2e/owner.ts`, `supabase/config.toml` (lines 154-232, 298-312, 96-110), `supabase/migrations/20260930192620_tenancy.sql` (107-200), `.claude/rules/portal.md`, `.claude/rules/database.md`, `docs/prompts/README.md` (P1-13 row), research notes listed at the top.
- Installed/published code: https://unpkg.com/@supabase/auth-js@2.117.2/dist/module/GoTrueClient.js, https://unpkg.com/@supabase/supabase-js@2.117.2/dist/index.mjs, npm registry (`npm view @supabase/supabase-js version time`, `supabase version`).
- supabase/auth (master, read 2026-10-12): https://raw.githubusercontent.com/supabase/auth/master/internal/api/{verify,mail,otp,middleware,magic_link}.go
- Supabase docs (fetched 2026-10-12): https://supabase.com/docs/guides/auth/auth-email-passwordless, https://supabase.com/docs/guides/auth/auth-email-templates, https://supabase.com/docs/guides/auth/debugging/error-codes, https://supabase.com/docs/guides/auth/rate-limits, https://supabase.com/docs/guides/auth/sessions, https://supabase.com/docs/guides/local-development/cli/config, https://supabase.com/docs/guides/local-development/customizing-email-templates, https://supabase.com/docs/guides/troubleshooting/otp-verification-failures-token-has-expired-or-otp_expired-errors-5ee4d0, https://supabase.com/docs/guides/auth/auth-smtp (via P0-00)
- Mailpit: https://mailpit.axllent.org/docs/usage/search-filters/, https://mailpit.axllent.org/docs/api-v1/, local `http://127.0.0.1:54324/api/v1/{info,messages,search,swagger.json}` (GET only, no data changed)
- Community: https://github.com/orgs/supabase/discussions/41618 (scanners consuming links; title only, not read in full), https://github.com/supabase/auth/issues/1547 (enumeration, via P0-00)
