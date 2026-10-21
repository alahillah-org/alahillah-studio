# alahillah.com go-live (before the launch gate)

Puts `sites/alahillah` on `www.alahillah.com`, with `alahillah.com` redirecting to it, served from the **development** account at no cost ([ADR-0020](../adr/0020-alahillah-com-served-from-dev-before-the-gate.md)). At the launch gate this is replaced by the production route in the [P1-18 research note](../research/2026-10-13-P1-18-company-site.md) section 8.

Two Cloudflare accounts are involved:

- **Al Ahillah Dev**: zone `a-hillah.com`, the dev router, the preview Turnstile widget.
- **Al Ahillah** (production): zone `alahillah.com`, with today's page and the Zoho mail records.

**Never touch these records in the `alahillah.com` zone:** the three `MX` records (`mx.zoho.com`, `mx2.zoho.com`, `mx3.zoho.com`), the SPF `TXT` (`v=spf1 include:zohomail.com ~all`), the `zoho-verification` `TXT`, `_dmarc`, and any DKIM `TXT` (`…._domainkey`).

## Order

| Step | What                                             | Who              | Needs GitHub minutes |
| ---- | ------------------------------------------------ | ---------------- | -------------------- |
| 1    | Turn on Cloudflare for SaaS on `a-hillah.com`    | You, dashboard   | No                   |
| 2    | Add the custom hostname `www.alahillah.com`      | You, dashboard   | No                   |
| 3    | Add `alahillah.com` to the preview Turnstile     | You, dashboard   | No                   |
| 4    | Merge the pull request; the dev router redeploys | You, GitHub      | **Yes**              |
| 5    | Run `publish` (site `alahillah`, target `dev`)   | You, GitHub      | **Yes**              |
| 6    | Point `www` at the dev router                    | You, dashboard   | No                   |
| 7    | Redirect the apex to `www`                       | You, dashboard   | No                   |
| 8    | Check                                            | Anyone, terminal | No                   |

GitHub Actions minutes for October 2026 are used up (2,023 of 2,000). Steps 4 and 5 wait for the reset on **2026-11-01**. Steps 1–3 can be done now; they change nothing visitors see.

## 1. Cloudflare for SaaS on `a-hillah.com` (dev account)

1. Go to <https://dash.cloudflare.com> and sign in.
2. In the account list, choose **Al Ahillah Dev**.
3. Under **Domains**, click **a-hillah.com**.
4. In the left menu, click **DNS** → **Records**.
5. Click **Add record**, then fill in:
   - **Type:** `AAAA`
   - **Name:** `sites`
   - **IPv6 address:** `100::`
   - **Proxy status:** Proxied (orange cloud on)
   - **TTL:** Auto
6. Click **Save**.
7. In the left menu, click **SSL/TLS** → **Custom Hostnames**.
8. If the page offers **Enable Cloudflare for SaaS**, click it and accept.
   - The first 100 custom hostnames are free.
   - **If Cloudflare asks for a payment method or a paid plan, stop here and tell the team.** ADR-0020 assumes this costs nothing.
9. Under **Fallback Origin**, type `sites.a-hillah.com` and click **Add Fallback Origin**.
10. Wait until the fallback origin shows **Active**. Refresh the page every few minutes; it usually takes under 10 minutes.
11. Turn on alerts for changes to the dev router. A branch push can redeploy it or repoint `www` (ADR-0020):
    - Top-right **Notifications** (bell) → **Add**.
    - Add an alert for Worker deployments, then another for route changes, if the list offers them. Search the list for "Workers".
    - Send each one to the team inbox.

## 2. The custom hostname `www.alahillah.com` (dev account)

1. Still on **SSL/TLS** → **Custom Hostnames** for **a-hillah.com**, click **Add Custom Hostname**.
2. Fill in:
   - **Custom Hostname:** `www.alahillah.com`
   - **Minimum TLS Version:** `TLS 1.2`
   - **Certificate validation method:** `TXT Validation`
   - **Custom origin server:** leave empty
3. Click **Add Custom Hostname**.
4. It shows **Pending**. Click it and write down every record it lists. It may list two: a certificate `TXT` (`_acme-challenge.www…`) and, if it asks for one, an ownership `TXT` (`_cf-custom-hostname.www…`).
5. Add those `TXT` records in the **alahillah.com** zone (production account) now, as in step 6.1–6.3, each with **Proxy status** DNS only. They don't change anything visitors see.

## 3. Turnstile for the forms (dev account)

1. Still in the **Al Ahillah Dev** account, click **Turnstile** in the left menu (under **Application security** or **Protect & Connect**, depending on the dashboard version).
2. Click the widget **alahillah-forms-preview**.
3. Click **Settings** (or **Edit**).
4. Under **Hostname Management**, click **Add Hostnames**, type `alahillah.com`, and click **Add**. It covers `www.alahillah.com` too.
5. Make sure `a-hillah.com` is still in the list.
6. Click **Save**.

## 4. Merge the pull request (from 2026-11-01)

1. Open the pull request for branch `basith/alahillah-go-live` on GitHub.
2. Wait until the **validate** check is green. If it shows "no minutes" or stays queued, the minutes haven't reset yet.
3. Click **Squash and merge**, then **Confirm squash and merge**.
4. Go to **Actions** → **deploy-router**. A run starts by itself after **validate** finishes on `main`. Wait until its **dev** job is green.
   - This deploys the dev router with the `*/*` route and `SERVED_FROM_DEV_HOSTS`.
   - Demos keep working: they are still under `a-hillah.com`.

## 5. Publish (from 2026-11-01)

1. Check that forms will be built. In a terminal, run `gh variable get DEMO_FORMS_ENABLED`. It must print `true`. If not, stop and tell the team: the site would go live with its forms turned off.
2. GitHub → **Actions** → **publish** → **Run workflow**.
3. Fill in:
   - **Use workflow from:** `main`
   - **site:** `alahillah`
   - **note:** `Approved by Muhammad Basith 2026-10-22, go-live on alahillah.com from dev (ADR-0020)`
   - **target:** `dev`
4. Click **Run workflow**, then open the run.
5. A "pages differ from the latest demo" warning on **home** and **work** is expected, because the sample-website bands were removed. Any other page that differs: download **screenshot-report** and look before going on.
6. When the run is green, read the **publish** job summary. **Hosts** lists `live-alahillah.a-hillah.com, www.alahillah.com, alahillah.com`.
7. Open <https://live-alahillah.a-hillah.com/> in a private window. Check English and Arabic, and every page.
   - Don't test the form here. Forms on `live-…` hosts are refused by the dev api (a known gap); test it on `www` in step 8.

## 6. Point `www` at the dev router (production account)

Do this only after step 5 is green; otherwise visitors see the router's "unknown site" page. Today `www.alahillah.com` doesn't resolve, so adding it changes nothing on the current page.

1. On <https://dash.cloudflare.com>, switch to the **Al Ahillah** account (top-left account menu).
2. Under **Domains**, click **alahillah.com**.
3. Click **DNS** → **Records**.
4. Before changing anything, keep a copy: click **Import and Export** → **Export**, and save the file outside the repository.
5. Look for any existing record named `www`. **If one exists, stop and tell the team.** Don't edit it.
6. Click **SSL/TLS** → **Overview**. The encryption mode must be **Full** or **Full (strict)**. If it is **Flexible** or **Off**, stop and tell the team.
7. Back in **DNS** → **Records**, click **Add record**, then fill in:
   - **Type:** `CNAME`
   - **Name:** `www`
   - **Target:** `sites.a-hillah.com`
   - **Proxy status:** Proxied (orange cloud on)
   - **TTL:** Auto
8. Click **Save**.
9. Switch back to **Al Ahillah Dev** → **a-hillah.com** → **SSL/TLS** → **Custom Hostnames**. Wait until `www.alahillah.com` shows **Active** for both the hostname and the certificate (usually 5–30 minutes).
   - **If it stays Pending for more than an hour:** click the hostname and compare the `TXT` records it lists with the ones you added in step 2.5. Fix any that differ.
10. Open <https://www.alahillah.com/> in a private window. You should see the new site.

## 7. Redirect the apex to `www` (production account)

This is the moment today's page at `alahillah.com` stops. The mail records are not changed.

1. In the **Al Ahillah** account, click **alahillah.com** → **DNS** → **Records**.
   - Check that the apex `A` records (name `alahillah.com` or `@`) show **Proxied** (orange cloud). The redirect only works on proxied traffic.
   - If they are grey (DNS only), click **Edit** on each, switch **Proxy status** to Proxied, and click **Save**. This doesn't affect the `MX` or `TXT` mail records.
2. In the left menu, click **Rules** → **Overview**, then **Create rule** → **Redirect Rule**.
3. Fill in:
   - **Rule name:** `Apex to www (ADR-0020)`
   - **If incoming requests match:** Custom filter expression
   - **Field:** `Hostname`, **Operator:** `equals`, **Value:** `alahillah.com`
   - **Then:** URL redirect
   - **Type:** `Dynamic`
   - **Expression:** `concat("https://www.alahillah.com", http.request.uri.path)`
   - **Status code:** `301`
   - **Preserve query string:** on
4. Click **Deploy**.
5. Don't delete the existing apex `A` records. The rule needs a proxied record on the apex. If the rule is ever turned off, today's page comes back.

**To undo:** **Rules** → **Overview** → turn the rule off. `www` can stay as it is.

## 8. Checks

Run these in a terminal:

```bash
curl -sI https://www.alahillah.com/ | grep -iE "^HTTP|x-robots-tag|strict-transport"
```

The status should be `302` to `/en/`, with no `x-robots-tag` and with `strict-transport-security: max-age=31536000`.

```bash
curl -sI "https://alahillah.com/about/?q=1" | grep -iE "^HTTP|^location"
```

Expect `301` and `location: https://www.alahillah.com/about/?q=1`.

```bash
curl -sI http://www.alahillah.com/ | grep -iE "^HTTP|^location"
```

Expect a redirect to `https://`. If it isn't one, turn on **SSL/TLS** → **Edge Certificates** → **Always Use HTTPS** in the **alahillah.com** zone.

```bash
dig +short MX alahillah.com
```

Expect the three Zoho servers, unchanged.

Then send a test quote from <https://www.alahillah.com/en/contact/>. Check that it reaches the agency test inbox within 5 minutes. The thank-you message shows a `TEST-…` reference, which is expected on dev (ADR-0020).

## Later: at the launch gate

Follow ADR-0020 "Must do at the launch gate". Remove `servedFromDev`, the custom hostname, the Turnstile hostname, the `www` `CNAME` and the Redirect Rule. Then publish to production.
