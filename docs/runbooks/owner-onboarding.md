# Owner onboarding runbook: the My Business portal

Status: **from P1-14** (2026-10-12). Evidence and decisions: research notes [Supabase OTP sign-in](../research/2026-10-12-P1-14-supabase-otp-auth.md), [PWA](../research/2026-10-12-P1-14-pwa.md), [routing and data](../research/2026-10-12-P1-14-routing-and-data.md), [Cloudflare hosting](../research/2026-10-12-P1-14-cloudflare-hosting.md). Code: `apps/portal`. Account and zone ids: [environments.md](environments.md) section 4.

The portal is a static app. It signs owners in with an emailed one-time code and talks to Supabase with the publishable key only; row-level security decides what each person sees. It holds no secret and calls no GitHub or Worker admin endpoint.

Steps marked **[H]** are done by a person in a browser; nothing here needs a secret key on a laptop.

## 1. Deployments

| Deployment             | Account          | Address                                                  | Supabase project | Deployed                                                                       |
| ---------------------- | ---------------- | -------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------ |
| `alahillah-portal-dev` | `Al Ahillah Dev` | `https://alahillah-portal-dev.alahillah-dev.workers.dev` | `alahillah-dev`  | After `validate` passes on `main`, by `deploy-portal`                          |
| `alahillah-portal`     | `Al Ahillah`     | `https://portal.alahillah.com` (Custom Domain)           | `alahillah-prod` | By hand from the launch gate on (ADR-0011): `deploy-portal`, target production |

Both come from `apps/portal/wrangler.jsonc`: an assets-only Worker (no code) serving `apps/portal/dist` with the single-page-app fallback. The build writes `dist/_headers` (CSP naming the project's Supabase URL, HSTS, noindex, immutable `/assets/*`) and `dist/sw.js` (the offline shell). `scripts/ci/smoke-portal.sh` checks the live headers after each deploy.

### 1.1 Build variables (public values, not secrets) [H]

The portal's build needs three public values. They are **repository variables**, never secrets, because they end up in public JavaScript anyway (a publishable key is public by design). `vite.config.ts` refuses any other `VITE_*` name and anything that looks secret.

1. Open the repository on GitHub → **Settings** (top bar) → in the left menu **Secrets and variables** → **Actions**.
2. Choose the **Variables** tab (not "Secrets") → **New repository variable**.
3. Add each of these, one at a time (**Name**, then **Value**, then **Add variable**):
   - `PORTAL_DEV_SUPABASE_URL` = `https://mrsjqgslrndoyxflrnkq.supabase.co`
   - `PORTAL_DEV_SUPABASE_PUBLISHABLE_KEY` = the dev project's publishable key. To copy it: Supabase dashboard → project `alahillah-dev` → **Project Settings** (gear, bottom left) → **API Keys** → the row under **Publishable key** (starts with `sb_publishable_`) → copy icon. Never copy a key that starts with `sb_secret_`.
   - `PORTAL_DEV_API_URL` = `https://alahillah-api-dev.alahillah-dev.workers.dev` (optional: the portal doesn't call the api Worker yet, and its CSP names only Supabase)
4. At the launch gate, add the same three with the `PORTAL_PRODUCTION_` prefix (production project `ulzacfzmhlvfbuttirsu`, api `https://api.alahillah.com`), stored in the `production` environment once it exists.

### 1.2 Deploying by hand [H]

1. GitHub → **Actions** → **deploy-portal** (left list) → **Run workflow** (right).
2. **Branch:** `main`. **Which portal:** `dev` or `production`. **Build and bundle only:** ticked for a rehearsal, unticked to deploy.
3. Production only: type `deploy alahillah-portal` in the confirm box. Before the launch gate the job stops at "Check the credentials" on purpose (no production token in GitHub).
4. **Run workflow**. When it finishes, open the run: the **Smoke test** step must say `smoke test passed`.

There is no second reviewer per deploy: GitHub offers none for private repositories (ADR-0011). The control is the reviewed pull request plus the typed confirmation by an allowed developer.

## 2. Supabase settings for owner sign-in

Owners get a 6-digit code by email; there is no password and no link to click (mail scanners open links and use them up, plan §16).

**Prerequisite: custom SMTP (Resend) on the project.** Without it, hosted Supabase only sends its default email (a link, no code), only to the team's own addresses, and at most 2 an hour. Set it up first: [environments.md](environments.md) section 6.4 (Resend) and step 9 of the Supabase section. Until then, test owner sign-in on the local stack (`pnpm db:start`; codes appear in Mailpit at `http://127.0.0.1:54324`).

Then, in each project (dev and production) **[H]**, in the Supabase dashboard:

1. **Authentication → Sign In / Providers → Email** (left menu, then the Email row):
   - **Enable Email provider**: on. **Confirm email**: on.
   - **Email OTP Expiration**: `900` seconds (15 minutes).
   - **Email OTP Length**: `6`. The portal accepts 6 to 10 digits, so a later change does not break it.
   - **Save**.
2. **Authentication → Sign In / Providers**, top section: **Allow new users to sign up**: **off**. Owners are created by our team (section 3); the portal asks with `shouldCreateUser: false`.
3. **Authentication → URL Configuration**: **Site URL** = the portal address of that environment (`https://alahillah-portal-dev.alahillah-dev.workers.dev`, or `https://portal.alahillah.com`). No redirect URLs are needed for codes; add none with `**`.
4. **Authentication → Emails → Templates → Magic Link** (the sign-in code email). **Subject:** `Your sign-in code · رمز تسجيل الدخول`. **Body:** copy the contents of `supabase/templates/magic_link.html` from the repository (the same file the local stack uses: an English block and an Arabic block, each showing `{{ .Token }}`, and no link). **Save**.
5. **Authentication → Rate Limits**: lower **Rate limit for sending emails** so login codes can't use up the Resend quota shared with request alerts (environments.md, Resend section). Keep **Rate limit for token verifications** at its default (30 per 5 minutes per IP): it is the "too many attempts" limit the portal explains.

Check: on the portal, enter your own team address; the email must show a code, not a link.

## 3. Inviting an owner [H]

Do this at go-live, after the customer's site is published. You need the company's id (studio → the site's settings, or the Supabase **Table Editor** → `companies` → the row's `id`).

1. Supabase dashboard → the project → **Authentication** → **Users** → **Add user** (top right) → **Create new user**.
2. **Email:** the owner's address, exactly as they read their mail. **Password:** if the form asks for one, paste a long random one (32 or more characters from a password manager's generator) and then discard it: don't save, copy anywhere else or send it. Owners sign in with codes only, and a known password would be a way in without the email. Tick **Auto Confirm User**. **Create user**.
3. **SQL Editor** (left menu) → **New query**, paste this, replace the two values, then **Run**:

   ```sql
   insert into public.memberships (user_id, company_id, role)
   select u.id, '00000000-0000-0000-0000-000000000000'::uuid, 'owner'
   from auth.users u
   where u.email = lower('owner@example.ae');
   ```

   The result must say `1 row` affected. `0 rows`: the email doesn't match the user from step 2. An error "agency staff cannot be company members": that address is one of our staff accounts; owners need their own.

4. A second person at the same business (a manager): repeat with `'staff'` instead of `'owner'`. Both see the same portal; only owners receive request alert emails (P1-13).
5. Someone who runs two businesses: add one membership per company. The portal then shows a business switcher.
6. Send the owner the message in section 5 (English and Arabic in one message, or the one in their language).

To remove an owner: SQL Editor → `delete from public.memberships where user_id = (select id from auth.users where email = lower('owner@example.ae')) and company_id = '…';`. Their next request is refused at once; their open session can't read the company any more (RLS checks the membership on every request). To stop their sessions everywhere as well: **Authentication → Users** → the user → **⋯** → **Sign out user** (or ask them to use "Sign out on all devices" in the portal).

## 4. Agency staff in the portal

Staff support a business by opening its portal: the **Agency staff sign-in** link on the sign-in screen (email, password, then the authenticator code: the same staff account as the studio, P1-07). Only after the code (`aal2`) does RLS show every business; the switcher then lists them all, marked "Agency view". Set up the authenticator in the studio first: the portal does not enrol one. Staff edits are recorded in `activity_log` as agency actions.

## 5. Message to the owner (English and Arabic)

> **Your My Business app**
>
> 1. Open **https://portal.alahillah.com** on your phone.
> 2. Enter your email: **owner@example.ae**. We email you a 6-digit code. Type it in. (The code works once and expires after 15 minutes. If it doesn't arrive, check spam, then tap "Send a new code".)
> 3. Add it to your home screen, so it opens like an app:
>    - **iPhone:** in Safari, tap the **Share** button, then **Add to Home Screen**.
>    - **Android:** in Chrome, open the **⋮** menu, then **Install app** or **Add to Home screen**.
> 4. **Requests:** new enquiries and quote requests from your website. Tap one to reply on WhatsApp or call, then mark it "Contacted" or "Completed".
> 5. **Services** and **Categories:** edit them in English and Arabic. Your website updates by itself about 2 minutes after your last change; the status at the top tells you when it's done. A service without an Arabic name is hidden on the Arabic website.
>
> Questions? Reply to this message.

> **تطبيق «أعمالي»**
>
> 1. افتح هذا الرابط على هاتفك:
>    `https://portal.alahillah.com`
> 2. أدخل بريدك الإلكتروني:
>    `owner@example.ae`
>    سنرسل إليك رمزًا من 6 أرقام. اكتبه في التطبيق. (يعمل الرمز مرة واحدة وتنتهي صلاحيته بعد 15 دقيقة. إذا لم يصلك، فتحقّق من مجلد الرسائل غير المرغوب فيها، ثم اضغط «أرسل رمزًا جديدًا».)
> 3. أضفه إلى الشاشة الرئيسية ليفتح كتطبيق:
>    - **iPhone:** في Safari، اضغط زر **المشاركة**، ثم **إضافة إلى الشاشة الرئيسية**.
>    - **Android:** في Chrome، افتح القائمة **⋮**، ثم **تثبيت التطبيق** أو **إضافة إلى الشاشة الرئيسية**.
> 4. **الطلبات:** الاستفسارات وطلبات عروض الأسعار الجديدة من موقعك. اضغط على أي طلب للرد عبر واتساب أو الاتصال، ثم حدّد حالته «تم التواصل» أو «مكتمل».
> 5. **الخدمات** و**الفئات:** عدّلها بالعربية والإنجليزية. يُحدَّث موقعك تلقائيًا بعد دقيقتين تقريبًا من آخر تغيير، وتُظهر لك الحالة في أعلى الصفحة وقت اكتمال التحديث. الخدمة التي ليس لها اسم بالعربية لا تظهر في الموقع العربي.
>
> لأي استفسار، ردّ على هذه الرسالة.

On the dev portal, replace the address with the dev one, and use only team addresses until the dev project may hold real personal data (secrets-inventory.md, "Precondition").

## 6. What the portal keeps on a phone

- **Kept until sign-out:** the session (Supabase, `localStorage` key `sb-<ref>-auth-token`) and the chosen business.
- **Kept after sign-out:** the language and "tour seen" only.
- **Never stored on the device:** requests, customers, notes, services. They live in memory while the app is open. The service worker caches only the app's own files (scripts, styles, fonts, icons), never a Supabase response, so the app opens offline with a clear "You're offline" message but shows no business data.
- **Sign out** clears this device. **Sign out on all devices** also revokes every other session's refresh token; sessions already open stop within an hour at most (their access token's lifetime).

## 7. Troubleshooting

| Symptom                                                                 | Cause and fix                                                                                                                                                                   |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The email has a link, not a code                                        | Section 2 step 4 not done (or custom SMTP missing, so the template can't be edited).                                                                                            |
| "This code is wrong or has expired" with the right code                 | A newer code was requested: each new code replaces the last. Use the newest email. Or more than 15 minutes passed.                                                              |
| "Too many attempts"                                                     | 30 code checks in 5 minutes from one network. Wait 5 minutes.                                                                                                                   |
| No email at all                                                         | The address has no account (the portal doesn't say so, on purpose): check section 3. Otherwise spam folder, Resend's log, or the email rate limit (section 2 step 5).           |
| "Your account is not linked to a business yet"                          | The user exists but has no membership: section 3 step 3.                                                                                                                        |
| "Update failed; our team has been notified"                             | The last catalog build failed. The api Worker's daily build alert lists it (workers.md section 6); the next change retries. The live site keeps the previous version meanwhile. |
| Every request fails right after a deploy, the console shows a CSP error | The build used another environment's variables. Re-run `deploy-portal` and check section 1.1; the smoke test names the Supabase URL it expected.                                |
| An installed app doesn't show a new version                             | The "A new version of My Business is ready" bar appears on the next open; tap "Update now".                                                                                     |
