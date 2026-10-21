# ADR-0020: alahillah.com is served from the development account until the launch gate

- **Status:** Accepted (temporary: superseded when alahillah.com moves to production at the launch gate)
- **Date:** 2026-10-22
- **Deciders:** Muhammad Basith
- **Evidence:** [`docs/runbooks/alahillah-go-live.md`](../runbooks/alahillah-go-live.md); [P1-18 research note](../research/2026-10-13-P1-18-company-site.md) section 8; Cloudflare docs: [Workers as your fallback origin](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/advanced-settings/worker-as-origin/), [O2O](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/saas-customers/how-it-works/)

## Context

- **What the user asked (2026-10-22).** Replace today's alahillah.com page with the approved company site (`sites/alahillah`), now, and pay for nothing.
- **What the rules say.**
  - ADR-0011 and ADR-0012: a live site is published to the **production** account at the launch gate.
  - ADR-0016: demos and dev publishes read the **dev** Supabase project.
  - `secrets-inventory.md` section 3b: the dev project holds no real personal data.
- **What the launch gate costs.** GitHub Team (production environment secrets on a private repository), Workers Paid on the production account, and Supabase Pro for production (`environments.md` section 7). None of it exists yet: no production R2 bucket, KV namespace, tokens or `production` environment; the production router has no storage; the production database has no migrations.
- **GitHub Actions.** The organization used its 2,000 free minutes for October 2026 (2,023 used). Every workflow, including `publish`, waits for the reset on 2026-11-01.

## Options considered

1. **The launch gate for this one site.** It is the plan's route, but it needs the three paid plans.
2. **Keep today's page until the gate.** Nothing changes until we pay.
3. **Serve alahillah.com from the dev account.** A dev publish builds `live-alahillah.a-hillah.com`. `www.alahillah.com` reaches the dev router as a Cloudflare for SaaS custom hostname on the `a-hillah.com` zone (free for up to 100 hostnames), with a proxied `CNAME` in the production zone (orange-to-orange). The apex redirects to `www` with a free Redirect Rule in the production zone, because the SaaS apex needs Enterprise.

## Decision

Option 3, **for `sites/alahillah` only**, until the launch gate.

- **Data, not code.** `site.json` opts in with `domains.servedFromDev: true`. A publish with target `dev` then points the site's own domains too (`scripts/release/plan.ts`). The check host stays `live-alahillah.a-hillah.com`. Demos never point them (in code as reviewed on `main`; see Consequences for what a branch can do).
- **Search engines.** The dev router keeps forcing `noindex` and a one-day HSTS on every host except an explicit list, `SERVED_FROM_DEV_HOSTS` = `www.alahillah.com` (`devForcesNoindex`). There the pointer decides, as in production. Every other host, including workers.dev and any other custom hostname, stays forced (fail closed).
- **Routing.** The dev router's route becomes `*/*` on the preview zone, the pattern Cloudflare documents for a Worker as the SaaS fallback origin.
- **Forms.** As on the cleaning demo: the preview Turnstile widget (with `alahillah.com` added to its hostnames) and the dev api Worker. Every submission is a test. It goes to the agency test inbox and is deleted after 7 days.
- **Canonical host.** `www.alahillah.com`; `alahillah.com` answers 301 to it.

## Consequences

- **Easier.** The company site goes live at no cost, through the release pipeline we already use, and rolls back the usual way.
- **Harder.**
  - **Any branch push can take over www.alahillah.com.** The dev credentials (`CF_DEV_KV_TOKEN`, `R2_DEV_*`, `CF_DEV_API_TOKEN`, `SUPABASE_DEV_SECRET_KEY`) are repository secrets. A branch that edits `demo.yml` or the release scripts can repoint `www`, upload any release, or redeploy the dev router, with no review. In effect the dev credentials now control a public domain, against ADR-0012's "branch workflows hold no production credential". That domain is also same-site with the future `portal.alahillah.com` and `api.alahillah.com`, so hostile Worker code there could set `Domain=alahillah.com` cookies. GitHub environments on a private repository need Team, so this can't be closed for free. The user accepts the risk until the gate. Mitigations: dev-account notifications for Worker deployments and route changes (runbook step 1), and move this site first at the gate.
  - **Real personal data in dev.** Enquiries are stored as tests in the dev project and deleted after 7 days. Any branch push can read them through `SUPABASE_DEV_SECRET_KEY`. This breaks the "no real personal data in dev" rule (`secrets-inventory.md` section 3b, entry 2026-10-22). The user accepts that risk for our own site. Reply to each enquiry within 7 days.
  - **Test references.** Visitors see a `TEST-…` reference after sending a form, and their confirmation email goes to the agency test inbox, not to them.
  - **Forms depend on `DEMO_FORMS_ENABLED`.** If that repository variable is removed, the next rebuild (publish or catalog update) ships the site with its forms off.
  - **Shared free quota.** The dev account is on the Workers Free plan: 100,000 requests a day, shared with the demos. A crawler or attacker that uses it up takes www.alahillah.com down until midnight UTC (error 1027).
  - **Unused apex pointer.** The apex never reaches the dev router (the production zone redirects it), so its dev KV pointer and `sites.hostnames` entry are unused.
  - The demo-link buttons are removed: demo hosts expire after 14 days (plan §19.3).
- **Must do at the launch gate.**
  - Move the site to production as in the P1-18 research note section 8.
  - Remove `servedFromDev` from `site.json`, `SERVED_FROM_DEV_HOSTS` from the dev router, the alahillah.com custom hostname from the preview zone, `alahillah.com` from the preview Turnstile widget, and the dev KV pointers for `www.alahillah.com` and `alahillah.com`.
  - Replace the `www` `CNAME` and the apex Redirect Rule with the router's Custom Domains.
  - Mark this ADR superseded.
- **No other site may use `servedFromDev`.** A customer site needs the launch gate. A test enforces it (`packages/sections/src/company-site.test.ts`).
