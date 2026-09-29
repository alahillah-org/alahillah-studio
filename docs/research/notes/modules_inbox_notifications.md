# Per-site modules, business-owner requests inbox, notifications, and form spam protection (research as of 29 Sep 2026)

Scope: a 1–2 dev UAE agency, fewer than 30 customer sites, Next.js + TypeScript + PostgreSQL, self-hosting preferred. Modules are Business Display (always on), Services, Product Catalog, Booking Requests and Order Requests. Business owners get an inbox only. The inbox is bilingual EN/AR. Demo sites send form submissions to a test destination.

Source-quality note: primary docs (Cloudflare, Meta, Next.js, Better Auth, Payload, Shopify, Resend, Postmark, Zod, OWASP, WordPress) were fetched directly unless marked "(search summary)". Vendor blogs and SEO "guide" sites are marked as secondary. Some items are older than 2025 and are flagged inline.

---

## 1. Module/feature architecture: module registry, per-site enablement, lessons from Shopify/WordPress/Payload/Medusa, interaction with the section library

### Takeaway
Use a code-level module registry: a typed `defineModule()` object per module that declares its sections, collections/tables, routes, form handlers, inbox views, settings schema and i18n strings. Store per-site enablement in a plain `site_modules` table in Postgres. OpenFeature, Unleash and GrowthBook are overkill here. They solve short-lived rollout flags, while module enablement is a permanent, commercial "entitlement". Borrow three ideas from the ecosystems: Shopify's `available_if` (sections declare which module they need, and the editor and renderer hide them when it is off), Payload/WordPress "disable ≠ uninstall" (switching a module off never drops its data or schema), and Medusa's module isolation (each module owns its tables and service, and links to other modules only through IDs).

### Cited Findings
- **Payload plugin shape**: a plugin is a higher-order function `(pluginOptions) => (incomingConfig: Config): Config`. It must spread existing collections (`...(config.collections || [])`), and it must run existing hooks such as `onInit` before adding its own. Payload recommends that plugins "provide a way to disable the plugin without uninstalling it", which keeps the database schema consistent for migrations — [Payload docs: Build your own plugin](https://payloadcms.com/docs/plugins/build-your-own)
- **Payload multi-tenant plugin**: it adds a `tenant` field to each chosen collection, filters list views and relationship fields by the selected tenant, and "rejects writes that assign a tenant the user is not a member of". `userHasAccessToAllTenants` provides super-admins. `isGlobal: true` gives "1 doc per tenant" for settings. It warns that by default it "cleans up documents when a tenant is deleted" — [Payload docs: Multi-tenant plugin](https://payloadcms.com/docs/plugins/multi-tenant)
- **Medusa v2 modules**: each module is "a reusable package of functionalities related to a single domain or integration". It lives in `src/modules/<name>` with `models/` (data models in Medusa's DML), a service extending `MedusaService`, an `index.ts` module definition and auto-generated migrations. Modules are registered in `medusa-config.ts` via `modules: [{ resolve: "./src/modules/blog" }]` — [Medusa docs: Modules](https://docs.medusajs.com/learn/fundamentals/modules)
- **Shopify theme app extensions**:
  - App blocks (`target: "section"`) are placed by the merchant inside sections. App embed blocks (`target: "head" | "body" | "compliance_head"`) float or inject and are "deactivated after an app is installed" until the merchant turns them on.
  - `available_if` points to a boolean app-data metafield. When it is true, "the block is rendered and available in the theme editor".
  - `enabled_on`/`disabled_on` restrict blocks to certain templates.
  - Folders are `blocks/`, `assets/`, `snippets/` and `locales/` (schema and storefront translations).
  - Source: [Shopify dev: Theme app extension configuration](https://shopify.dev/docs/apps/build/online-store/theme-app-extensions/configuration); overview at [Shopify dev: Theme app extensions](https://shopify.dev/docs/apps/build/online-store/theme-app-extensions)
- **WordPress plugin lifecycle**: deactivation hooks are for things like flushing caches and permalinks. Removing options and tables belongs only in uninstall (`register_uninstall_hook()` or `uninstall.php`, guarded by `WP_UNINSTALL_PLUGIN`). The docs note that "less experienced developers sometimes make the mistake of using the deactivation hook" for data removal — [WordPress Plugin Handbook: Uninstall methods](https://developer.wordpress.org/plugins/plugin-basics/uninstall-methods/) (undated evergreen doc)
- **Feature flags vs entitlements**: a feature flag answers a technical question ("should this code path run now?"). Flags are owned by engineering and usually short-lived. An entitlement answers a commercial question ("does this customer have the right to this capability?"). It is permanent and lives as long as the plan does. Merging the two into one toggle system ties billing to deploys — [Featureflow: Feature flags vs entitlements](https://www.featureflow.com/blog/feature-flags-vs-entitlements); similar argument in [StackBE: Entitlements over feature flags](https://stackbe.io/blog/entitlements-over-feature-flags/) (search summary)
- **Flag tooling status (2026)**:
  - OpenFeature is a CNCF-incubating, Apache-2.0, vendor-neutral flag API spec.
  - GrowthBook is open-core: mostly MIT, with enterprise directories under a commercial licence, and it ships OpenFeature providers.
  - Unleash is an established self-hostable OSS flag server (since 2015).
  - Sources: [FlagShark: OSS flag tools compared 2026](https://flagshark.com/blog/open-source-feature-flag-tools-compared-2026/), [GrowthBook: OSS feature flag tools](https://www.growthbook.io/insights/best-open-source-feature-flagging-tools), [GrowthBook OpenFeature docs](https://docs.growthbook.io/lib/openfeature) (search summaries; vendor-authored)

### Inferences
- **Recommended registry shape.** It is a single TypeScript source of truth, imported by the editor, the site renderer, the form API and the inbox:
  ```ts
  // modules/booking/index.ts
  export default defineModule({
    key: 'booking', version: 1, dependsOn: ['business'], alwaysOn: false,
    label: { en: 'Booking requests', ar: 'طلبات الحجز' },
    settingsSchema: z.object({ services: z.array(...), leadTimeHours: z.number().default(24) }),
    sections: [bookingFormSection, bookingCtaSection],   // each section: { key, requiresModules, propsSchema, Component }
    routes: [{ path: '/book', page: BookingPage }],       // site-renderer routes registered only if enabled
    forms: { booking: { schema: bookingSubmissionSchema, handler: createBookingRequest } },
    inbox: { kind: 'booking', statuses: BOOKING_STATUSES, transitions, ListRow, DetailView },
    notifications: { onCreate: ['owner.email', 'owner.push'], onStatus: { Confirmed: ['customer.email'] } },
    i18n: { en: {...}, ar: {...} },
  });
  ```
  The registry is a static array `[business, services, catalog, booking, orders]`. There is no runtime plugin loading and no npm packaging. The Payload `(config) => config` shape is useful if you use Payload for the studio, but a plain object registry is simpler if you don't.
- **Per-site enablement.** Use a `site_modules(site_id, module_key, enabled, settings jsonb, enabled_at, disabled_at)` table, or a `modules jsonb` column on `sites`. Website types ("Restaurant", "Salon") are presets that map to a module list, copied when the site is created. A flag service adds another server, SDK and cache to run, with no benefit when fewer than 30 sites change module state a few times a year. Reconsider only if you later need gradual rollouts of new studio code. That is a different problem, and even then an env-var or DB flag is enough at this scale.
- **Toggle semantics.** Borrow from WordPress and Payload: turning a module off hides its sections, routes, form endpoints and nav links, but keeps its data and inbox history. The inbox can show a read-only "archived" tab. A separate explicit "purge module data" admin action handles deletion and fits PDPL retention (Q5). All modules share one schema, so migrations never depend on which modules a site has.
- **Section library interaction (Shopify `available_if` analogue).**
  - Each section declares `requiresModules: ModuleKey[]`.
  - The editor palette filters out sections whose modules are off.
  - The renderer skips (and logs) sections whose modules are off, so a template cloned with a "Book now" section degrades safely.
  - Enabling a module can insert its default sections into the relevant pages. Disabling it marks them hidden but does not delete them, so re-enabling restores the layout.
  - The validator should flag cross-module links (for example, a CTA button pointing to `/book` while booking is off).
- **Medusa-style isolation.** Orders never foreign-key into catalog rows for price or name; they snapshot them (see Q5). Services and catalog can share a generic `listing` table with a `kind` column, which cuts the build roughly in half.

### Gaps
- I found no published case study of a small agency using OpenFeature/Unleash/GrowthBook specifically for per-client module toggles, so the "overkill" verdict is reasoned from the flag-vs-entitlement distinction, not from an empirical comparison.
- I did not fetch the Medusa "module links" page. Cross-module link details are from background knowledge and are left out of the cited findings.

---

## 2. Requests inbox for business owners: auth, magic link/OTP, WhatsApp/SMS OTP, tenant scoping (RLS vs app checks), PWA, push, same-app vs separate

### Takeaway
Use **Better Auth**, self-hosted in the studio's Next.js app with Postgres. Auth.js is now in maintenance under the Better Auth team, and Lucia is deprecated. Use its **email OTP** plugin as the primary login: magic links break when corporate mail scanners pre-click them. Phone/WhatsApp OTP can be added later through the phone-number plugin with a custom sender. Serve the inbox from the same app under a separate subdomain or route group, with an owner role scoped to one site. Enforce tenant scoping in a single data-access layer (every query takes `siteId` from the session). Postgres RLS is optional defence-in-depth. Make the inbox an installable PWA with Web Push (iOS 16.4+ only when installed to the home screen), with email as the fallback channel.

### Cited Findings
- **Auth.js → Better Auth (22 Sep 2025)**: Auth.js (formerly NextAuth.js) is now maintained by the Better Auth team. They "keep addressing security patches and urgent issues". The team "strongly recommend[s] new projects to start with Better Auth unless there are some very specific feature gaps". Migration guides are available — [Better Auth blog: Auth.js is now part of Better Auth](https://better-auth.com/blog/authjs-joins-better-auth); [Auth.js migration guide](https://authjs.dev/getting-started/migrate-to-better-auth); [HN discussion](https://news.ycombinator.com/item?id=45389293)
- **Better Auth joins Vercel (7 Jul 2026)**: Vercel "shares our commitment to keeping auth open source, framework and platform agnostic". The move removes pressure to build a proprietary hosted service, and the stated mission is helping "developers own their auth" — [Better Auth blog: Better Auth is joining Vercel](https://better-auth.com/blog/better-auth-joins-vercel). *(Risk note: this is governance and vendor concentration news, not a licence change; watch it.)*
- **Lucia deprecated (March 2025)**: the npm package was maintained until March 2025, and its adapters were deprecated by the end of 2024. Lucia is now a learning resource for implementing sessions yourself — [lucia-auth/lucia GitHub](https://github.com/lucia-auth/lucia); [Lucia "A fresh start" discussion #1714](https://github.com/lucia-auth/lucia/discussions/1714)
- **Better Auth passwordless plugins**:
  - **Magic Link**: an emailed one-time link.
  - **Email OTP**: codes for `sign-in`, `email-verification` and `forget-password`.
  - **Phone Number**: SMS OTP with a pluggable sender, which extends the user schema and can auto-create users on verification.
  - Sources: [Better Auth: Email OTP](https://better-auth.com/docs/plugins/email-otp), [Better Auth: Magic link](https://better-auth.com/docs/plugins/magic-link) (search summary)
- **Better Auth organization plugin**:
  - It supports organizations, members, invitations, an active organization in the session, and optional teams.
  - Default roles are owner, admin and member; `createAccessControl` defines custom resource/action permissions.
  - `allowUserToCreateOrganization` can be a function that restricts who creates orgs.
  - Lifecycle hooks include `beforeCreateOrganization` and member/invitation hooks.
  - Source: [Better Auth docs: Organization](https://www.better-auth.com/docs/plugins/organization)
- **Magic-link failure mode**: corporate scanners (Microsoft Defender Safe Links, Mimecast, etc.) open links before the user does, which uses up single-use tokens. Fixes are to make the GET page only verify and require a POST button to sign in, or to use numeric OTP codes (the approach Slack moved to). Sources:
  - [Microsoft Learn: Safe Links overview](https://learn.microsoft.com/en-us/defender-office-365/safe-links-about)
  - [Ghost forum: magic links fail with Safe Links](https://forum.ghost.org/t/magic-links-don-t-work-when-outlook-safe-links-are-enabled/18033) (older than 2025, still relevant)
  - [better-auth issue #5550: magic link multiple attempts](https://github.com/better-auth/better-auth/issues/5550) (search summary)
- **RLS vs app-level filtering**:
  - A shared schema with a `tenant_id` column is the cheapest option but risky: "a single missing WHERE organizationId clause leaks data across tenants".
  - When app-level filtering fails, it returns all tenants' data. When RLS fails, it returns nothing.
  - With Drizzle, set the tenant via `SET LOCAL` inside a transaction (never session-level `SET` behind a pooler).
  - Many practitioners keep explicit filters and RLS together.
  - Sources: [ECOSIRE: Drizzle + Postgres RLS (2026)](https://ecosire.com/blog/drizzle-orm-postgres-rls-multitenancy), [The Road to Enterprise: Postgres RLS for multi-tenant SaaS](https://theroadtoenterprise.com/blog/postgres-rls-multi-tenant-saas), [DEV: Drizzle RLS in Next.js](https://dev.to/u11d/implementing-postgres-row-level-security-in-nextjs-the-drizzle-multi-tenant-pattern-428l) (search summaries; practitioner blogs)
- **Next.js PWA + Web Push** (official guide, Next.js 16.3.6 docs, updated 30 Jul 2026):
  - The manifest goes in `app/manifest.ts`. Push uses the `web-push` library with VAPID keys, a service worker and Server Actions to store subscriptions.
  - Web Push works on "iOS 16.4+ for applications installed to the home screen", Safari 16 on macOS 13+, Chromium and Firefox.
  - The docs advise against relying on `beforeinstallprompt` (it doesn't work on iOS Safari).
  - Offline support can use Serwist or the experimental `useOffline` hook.
  - Source: [Next.js: Progressive Web Applications guide](https://nextjs.org/docs/app/guides/progressive-web-apps)
- **SMS OTP cost reference**: Twilio lists **$0.1176 per outbound SMS** to UAE numbers, with alphanumeric sender ID via sales — [Twilio SMS pricing UAE](https://www.twilio.com/en-us/sms/pricing/ae) (page undated; check before use). UAE sender IDs need TDRA registration (see Q3).
- **WhatsApp OTP cost reference**: UAE authentication-template rates are about **AED 0.04–0.06 per message** — [Remarketly UAE WhatsApp pricing, Jun 2026](https://remarketly.io/whatsapp-api-pricing) (secondary; confirm on Meta's rate card)

### Inferences
- **Auth choice.** Better Auth plus the Drizzle or Prisma adapter, all in Postgres. Clerk and WorkOS are hosted SaaS and do not fit the self-host preference (see Gaps).
- **Tenancy model.**
  - Use one Better Auth *organization per customer site* (or per business, if a business may own two sites later).
  - Roles: `agency_admin` (all orgs, via a global user role), `owner` and `staff` (per org).
  - Custom access-control statements: `request: ['read','updateStatus','addNote','export']`, `settings: ['read']`.
  - Owners never get content-editing permissions, so the studio editor routes check `agency_admin` only.
  - Turn off self-service org creation (`allowUserToCreateOrganization: false`) and invite owners from the studio.
- **Login UX for owners.** Email OTP (a 6-digit code, 10-minute expiry, rate-limited) is the default. It avoids the Safe Links problem and works on phones with copy/paste. If you also offer magic links, use the GET-verify/POST-consume pattern. Add WhatsApp OTP later through the phone-number plugin's custom `sendOTP`, pointed at the Cloud API with an authentication template (about AED 0.05 per login). Use long-lived sessions (30–90 days) on the installed PWA so logins are rare.
- **Scoping enforcement.**
  - All inbox reads and writes go through one `requestsRepo` whose functions require `ctx.siteId` taken from the session's active org, never from the URL.
  - Add a lint rule or test that forbids raw table access outside the repo.
  - Add RLS policies (`USING (site_id = current_setting('app.site_id')::uuid)`) on `requests`, `request_events` and `order_items` only if time allows. With fewer than 30 tenants and 1–2 devs, the app layer plus tests is enough, and RLS is cheap insurance you can add later.
- **Same app or separate.** Same Next.js app, same database, separate host (`inbox.<agency>.ae`) mapped to an `(inbox)` route group through middleware. Benefits: shared registry (inbox views come from the module definitions), one deploy, one auth. The separate subdomain keeps a separate PWA scope, manifest, icons and cookie. Put `dir="rtl"` and locale in the inbox layout from the user's saved preference.
- **Push notifications.** Store `push_subscriptions(user_id, endpoint, keys, ua, created_at)` and send through `web-push` from a job after a request is created. Because iOS push needs home-screen install, the onboarding flow should show an "Install app" step (the guide's `InstallPrompt` pattern), and email should stay the always-on fallback.

### Gaps
- I did not fetch Clerk or WorkOS pricing pages this pass. The claim that they are hosted, not self-hostable, is background knowledge and should be verified if they are shortlisted.
- I found no primary data on Better Auth's phone-number plugin working with WhatsApp specifically. Pairing a custom `sendOTP` with the WhatsApp Cloud API is an inference.
- I did not verify Auth.js v5's formal release status (beta vs stable) in 2026. The Better Auth post does not state it.

---

## 3. Notifications: transactional email, WhatsApp (wa.me vs Cloud API, 2025 pricing, UAE rates), SMS in UAE (TDRA), what is practical

### Takeaway
For a tiny agency the practical stack is:
1. **Email** through a hosted provider (Resend or Postmark; Amazon SES if cost matters most, and it has a UAE region), sent from one agency-owned notifications domain with `Reply-To` set to the business or customer, using React Email templates in EN and AR.
2. **Web Push** to the owner's installed inbox PWA.
3. **WhatsApp click-to-chat (`wa.me`) buttons** in the inbox, so the owner messages the customer from their own WhatsApp at no cost and with no Meta onboarding.

Treat the WhatsApp Cloud API (per-message since 1 Jul 2025; UAE utility templates about AED 0.04–0.06, marketing about AED 0.16–0.18) as a paid phase-2 add-on. Avoid SMS unless a client insists: TDRA sender-ID registration, about $0.12 per message, and rules on promotional content.

### Cited Findings
**Email providers**
- **Resend** — [Resend pricing](https://resend.com/pricing):
  - Free: 3,000 emails per month, 100 per day cap, 3 domains, 30-day retention.
  - Pro: $20/mo for 50k or $35/mo for 100k emails, $0.90 per 1k overage, 10 domains.
  - Scale: from $90/mo for 100k, 1,000 domains.
  - Marketing/broadcasts are priced separately by contacts.
- **Postmark** — [Postmark pricing](https://postmarkapp.com/pricing):
  - Free developer tier: 100 emails per month.
  - Basic: $15/mo for 10k, $1.80 per 1k overage, 5 custom sending domains, 5 servers.
  - Pro: $16.50/mo, $1.30 per 1k, 10 domains.
  - Platform: $18/mo, $1.20 per 1k, unlimited domains.
  - 45-day retention by default; separate transactional and broadcast message streams.
- **Amazon SES** — [MailBlast: SES pricing 2026](https://www.mailblast.io/blog/ses/amazon-ses-pricing), [SaaSPricePulse](https://www.saaspricepulse.com/blog/amazon-ses-pricing-per-1000-emails-2026), [AWS Fundamentals: SES regions](https://awsfundamentals.com/regions/service/amazon-simple-email-service-ses) (secondary sources):
  - $0.10 per 1,000 emails, with no monthly minimum.
  - Accounts created on or after 15 Jul 2025 get no SES-specific free tier (new-account AWS credits instead). The old 3,000/month free tier is a legacy benefit.
  - SES is available in AWS me-central-1 (Middle East – UAE).
- **Brevo** — [Email Vendor Selection: Brevo pricing](https://www.emailvendorselection.com/brevo-pricing/), [EmailToolTester](https://www.emailtooltester.com/en/reviews/brevo/pricing/) (secondary sources):
  - Free plan: 300 emails per day, *shared* between marketing and transactional.
  - Starter from about $9/mo for 5k emails.
- **React Email 5.0**: Tailwind 4 support, a dark-mode switcher, 8 new components, React 19.2 and Next.js 16 support, and upload of templates to Resend's visual editor — [Resend blog: React Email 5.0](https://resend.com/blog/react-email-5) (exact release date not confirmed in my fetch; there is an open issue about Tailwind `dark:` rules being dropped with tailwindcss 4.3.3: [react-email #3662](https://github.com/resend/react-email/issues/3662))
- **Mailpit** (for demo and test routing): a free OSS single-binary/Docker SMTP catcher with a web UI and API. Its SMTP relay supports an allowlist of accepted recipients, and it can auto-forward — [Mailpit docs](https://mailpit.axllent.org/docs/); [Mailpit site](https://mailpit.axllent.org/)

**WhatsApp**
- **Click to chat**: `https://wa.me/<number>` with the full international number and no `+`, leading zeros or dashes. `?text=` takes a URL-encoded prefilled message — [WhatsApp Help: How to use click to chat](https://faq.whatsapp.com/5913398998672934)
- **Cloud API pricing model** — [Meta for Developers: WhatsApp pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing):
  - Since **1 Jul 2025**, Meta charges per delivered *template* message by category and recipient country code.
  - Marketing templates are always charged. Utility templates are free inside an open 24-hour customer-service window. Authentication templates are charged. Service (non-template) messages are free.
  - All messages are free for 72 hours in Free Entry Point windows (Click-to-WhatsApp ads, Page CTA).
  - Volume tiers lower utility/auth rates and reset monthly.
  - 2026 changes: local-currency billing (INR 1 Jan 2026, BRL 1 Jul 2026), a max-price option for the Marketing Messages API, and an AI-provider pricing policy from 16 Feb 2026.
  - The UAE is a standalone market with "recent pricing increases for marketing and utility/authentication".
- **UAE rates (secondary sources)**: marketing about AED 0.16–0.18, utility about AED 0.039–0.057, authentication about AED 0.04–0.06, with BSP markup of 2–5%+ — [Remarketly, Jun 2026](https://remarketly.io/whatsapp-api-pricing). UAE marketing rates rose on 1 Oct 2025, to about AED 0.183 per marketing message and about AED 0.058 per utility/auth message — [SleekFlow UAE pricing](https://sleekflow.io/blog/whatsapp-business-price-uae) (search summary). *These should be confirmed against Meta's downloadable rate card.*
- **Coexistence**: since May 2025 (beta March 2025), a business can link its existing WhatsApp Business *app* number to the Cloud API without losing chat history. Messages are mirrored both ways, app-sent messages stay free, and API messages follow Cloud API pricing. A number already on another provider's API must be removed there first — [Wati: Introducing Coexistence](https://support.wati.io/en/articles/11822402-introducing-whatsapp-coexistence), [Chakra: Coexistence worldwide](https://chakrahq.com/article/whatsapp-coexistence-business-app-register-cloud-api/), [Meta: Onboard Business app users](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users/) (search summaries)

**SMS in the UAE**
- **TDRA sender-ID rules**:
  - Businesses must pre-register an alphanumeric sender ID with TDRA and get approval from both operators, e& (Etisalat) and du.
  - Promotional sender IDs must carry the **"AD-" prefix**, mandatory since 3 Nov 2020 (older than 2025, still cited as current in 2026 sources).
  - Sender IDs are at most 11 characters including "AD-". Numeric-only IDs are not supported for A2P.
  - Marketing SMS needs documented prior consent, cannot be sent between 21:00 and 07:00, and must offer the **7726** opt-out code.
  - Sources: [Telerivet: UAE SMS compliance](https://www.telerivet.com/blog/uae-sms-compliance-tdra-ad-prefix), [Sent.dm: UAE SMS guidance](https://www.sent.dm/resources/ae-sms-guidance) (search summaries; vendor guides)
- **Approval timelines (measured Q1 2026)**: 5–10 business days for UAE-local companies and 20–25 business days for international companies — [Message Central: TDRA sender ID approval 2026](https://www.messagecentral.com/blog/tdra-sender-id-approval-real-timelines) (vendor blog)
- **Cost reference**: Twilio lists $0.1176 per SMS to the UAE — [Twilio](https://www.twilio.com/en-us/sms/pricing/ae)

### Inferences
- **Owner alerts ("new booking/order/enquiry")**:
  - Email plus Web Push costs almost nothing. At fewer than 30 sites, volume is likely a few thousand emails a month, which fits Resend Free (3k/mo, 100/day; the daily cap is the risk) or Postmark Basic ($15/mo).
  - SES is cheapest and UAE-hosted, but you build bounce/complaint handling and a dashboard yourself.
  - Sending an owner alert over WhatsApp would be a *business-initiated utility template*. It is usually outside a 24-hour window, so it is charged (about AED 0.05 each), and it needs a Meta Business verification, WABA and approved templates per language.
- **Sending domain.** Send everything from one agency domain (e.g. `notify@<agency>mail.ae`) with `From: "<Business name> via <Agency>"` and `Reply-To:` set to the business's email (for customer-facing mail) or the customer's email (for owner alerts). Verifying each customer's own domain would hit Postmark Basic's 5-domain and Resend Pro's 10-domain limits, and would mean DNS work for every client. Offer per-client domains only as an upsell.
- **Customer-facing updates** ("your booking is confirmed", "your order is ready"):
  - v1: when the owner changes status, the inbox shows a "Send on WhatsApp" button that opens `wa.me/<customerPhone>?text=<status template in customer's language>` from the owner's phone. This is free, needs no Meta onboarding, keeps the conversation in the owner's WhatsApp (which UAE SMBs already use), and fits "manual confirmation".
  - Email confirmation is automatic if the customer gave an email.
  - v2 (paid add-on): Cloud API utility templates, possibly with Coexistence so the owner keeps using the WhatsApp Business app.
- **SMS**: skip for v1. The sender-ID registration per client (or one agency sender ID) and the per-message cost bring little benefit over WhatsApp in the UAE.
- **Demo sites**:
  - Add `site.mode ∈ {demo, live}` to the site record.
  - In demo mode, the notification dispatcher rewrites every recipient to a test destination: a self-hosted Mailpit inbox, or a single agency test mailbox. WhatsApp buttons point at an agency test number, and Web Push goes to agency users only.
  - Demo form submissions are stored with `is_test=true` and excluded from analytics and retention exports.
  - Put this rewrite inside the dispatcher, not in each form handler, so no module can bypass it.
- **Implementation pattern.** Write an outbox table (`notifications(id, site_id, channel, to, template, locale, payload, status, attempts, sent_at)`) in the same transaction as the request. A worker (pg-boss/graphile-worker on Postgres, or a cron route) sends and retries. This gives an audit trail and makes demo-mode rewriting trivial.

### Gaps
- I could not fetch Meta's official per-country rate card (CSV/PDF), so exact UAE USD/AED rates for Q3 2026 come from secondary BSP blogs with ranges. Confirm before quoting a price to clients.
- The Meta pricing page did not state an end date for "free utility templates within the service window". One search snippet mentioned "through September 2026", but it was not corroborated, so it is left out.
- I found no primary TDRA document on A2P SMS rules. The findings rely on SMS-vendor guides (TDRA FAQ page: [tdra.gov.ae/en/FAQs](https://tdra.gov.ae/en/FAQs), not fetched).
- Self-hosted SMTP (Postal, Stalwart, etc.) was not researched in depth. It is generally not advisable for a 1–2 person team because of IP reputation and deliverability work (no citation gathered).

---

## 4. Form spam protection and abuse: Turnstile, hCaptcha, honeypots, self-hosted rate limiting, Zod validation, file uploads

### Takeaway
Layer the defences:
1. A **honeypot plus minimum fill time** on every form (free and invisible).
2. **Cloudflare Turnstile** in Managed or Invisible mode, **always verified server-side** (tokens are single-use and valid for 300 s).
3. A **Postgres-backed rate limiter** (`rate-limiter-flexible`'s `RateLimiterPostgres`) keyed by IP + site + form.
4. **Zod 4** schemas shared between client and server.
5. Strict **upload rules** (OWASP), or no uploads at all in v1.

Turnstile's free plan covers the agency: 20 widgets × 10 hostnames, unlimited challenges. Only the Enterprise tier has an "any hostname" widget, so plan to add customer domains to widgets, about 5 sites per widget if each has apex + www.

### Cited Findings
- **Turnstile plans**:
  - Free: "Up to 20 widgets", "10 hostnames per widget", unlimited challenges, 7-day analytics lookback, pre-clearance supported. It has no "Any hostname" widget, no ephemeral IDs and no branding removal.
  - Enterprise: unlimited widgets, 200 hostnames per widget, any-hostname, 30-day analytics.
  - Source: [Cloudflare Turnstile docs: Plans](https://developers.cloudflare.com/turnstile/plans/)
  - Conflicting figures exist: community threads report the dashboard or docs showing 20 widgets / 15 hostnames vs 10 / 10 — [Cloudflare Community](https://community.cloudflare.com/t/free-plan-shows-only-10-widgets-10-hostnames-docs-say-20-15/798159), [cloudflare-docs issue #22720](https://github.com/cloudflare/cloudflare-docs/issues/22720). Treat **10 hostnames per widget** as the safe number.
- **Turnstile modes**: Managed (recommended; chooses between non-interactive and a checkbox based on risk), Non-interactive (a visible spinner, no interaction) and Invisible — [Cloudflare Turnstile docs: Widgets](https://developers.cloudflare.com/turnstile/concepts/widget/)
- **Turnstile server validation**:
  - Send `POST https://challenges.cloudflare.com/turnstile/v0/siteverify` with `secret`, `response`, and optional `remoteip` and `idempotency_key`.
  - Tokens are at most 2048 characters, valid for **300 seconds**, and single-use. Replays return `timeout-or-duplicate`.
  - The response includes `hostname` and `action` to check.
  - "The client-side widget alone does not protect your forms."
  - Source: [Cloudflare Turnstile docs: Server-side validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)
- **hCaptcha**: the free (Publisher) plan always shows image challenges, with no passive/invisible mode. Pro costs about $99/mo billed annually (100k units) or $139 month-to-month — [Prosopo hCaptcha pricing](https://prosopo.io/tools/hcaptcha-pricing-calculator/) (competitor-authored), [hCaptcha pricing](https://www.hcaptcha.com/pricing) (search summary)
- **Honeypots and time traps**:
  - A hidden field that bots fill and humans don't, plus rejecting submissions faster than a threshold.
  - Hide the field from assistive technology with `aria-hidden` and `tabindex="-1"` so screen-reader users aren't caught.
  - Honeypots don't stop bots that render pages like a real browser.
  - Sources: [Clearout: honeypots vs modern bots](https://clearout.io/blog/honeypots-vs-modern-bots-form-spam/), [Friendly Captcha: Honeypot CAPTCHA](https://friendlycaptcha.com/insights/honeypot-captcha/), [spatie/laravel-honeypot](https://github.com/spatie/laravel-honeypot) (search summaries)
  - Vendor claims that honeypots cut spam by "up to 80%" or "99.5% with time checks" are unverified marketing figures, so don't rely on them.
- **Self-hosted rate limiting**:
  - `rate-limiter-flexible` supports Redis, memory, Memcached, MongoDB, MySQL and **PostgreSQL** (`RateLimiterPostgres` with `storeClient`, `points`, `duration`) — [rate-limiter-flexible wiki: PostgreSQL](https://github.com/animir/node-rate-limiter-flexible/wiki/PostgreSQL)
  - In Server Actions, read the IP via `headers()`. Counters need a shared atomic store once there is more than one instance — [Next.js Weekly: Rate-limiting Server Actions](https://nextjsweekly.com/blog/rate-limiting-server-actions), [DEV: rate limiting in App Router](https://dev.to/ahmed_mahmoud360/rate-limiting-in-the-nextjs-app-router-field-notes-on-middleware-redis-and-the-server-action-2lh2) (search summaries)
- **Zod 4**: stable since **8 Jul 2025**. It parses strings about 14× faster, arrays 7× and objects 6.5× faster than Zod 3, and has up to 100× fewer TypeScript type instantiations. `@zod/mini` is about 1.9 KB gzipped — [Zod v4 release notes](https://zod.dev/v4); [InfoQ, Aug 2025](https://www.infoq.com/news/2025/08/zod-v4-available/)
- **OWASP file upload controls**:
  - Allowlist extensions (never a denylist) and verify MIME type and magic bytes (don't trust `Content-Type`).
  - Enforce size limits at the proxy, framework and code levels.
  - Rename files to random IDs, store them outside the web root (or in non-executable object storage), and scan them for malware.
  - Source: [OWASP File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) (evergreen)

### Inferences
- **One form pipeline shared by all modules**:
  1. Zod parse of the module's `forms[x].schema` (bilingual error messages through a Zod error map).
  2. Honeypot plus `renderedAt` minimum of about 3 s. On failure, return a fake 200 so bots learn nothing.
  3. Turnstile siteverify, checking that `hostname` matches the site's domain and that `action` equals the form key.
  4. Rate limit, e.g. 5 per 10 min per IP+site+form and 50 per day per site, through `RateLimiterPostgres` (no Redis needed at this scale).
  5. Normalise UAE phone numbers to E.164 (+9715…).
  6. Insert the request, its status event and a notification-outbox row in one transaction.
- **Turnstile across about 30 customer domains.** Each site's form renders on its own domain, so the widget must allow that hostname. With 10 hostnames per widget, group sites into widgets (for example 5 sites × apex + www), and store `turnstile_sitekey` on each site record. Studio preview domains need their own widget. Cloudflare publishes dummy test sitekeys for development (verify on the Turnstile testing docs page). Demo sites can use them.
- **Uploads.** Keep them out of v1 forms if possible (quote requests rarely need them). If needed: images/PDF only, at most 5 MB, at most 3 files, magic-byte check (`file-type` package), re-encode images with sharp, random keys in private S3-compatible storage (MinIO or R2), and signed URLs to view from the inbox.
- **Alternatives.** hCaptcha's free tier always shows image puzzles, which hurts conversion on SMB sites, so Turnstile is the better free option. Friendly Captcha and ALTCHA (self-hosted proof-of-work) are worth a look if avoiding Cloudflare matters (not researched in depth here).

### Gaps
- I did not fetch the Turnstile "testing" docs page, so the dummy sitekey values and behaviour are not cited.
- I found no independent, methodologically sound measurement of honeypot effectiveness against 2025–2026 bots.
- ALTCHA and Friendly Captcha were not researched in this pass.

---

## 5. Data model tips (order snapshots, status history, per-site numbering, retention) and UAE PDPL basics

### Takeaway
Model all three request types as one `requests` table plus type-specific detail tables:
- an append-only `request_events` table for status history and audit (who, when, from→to, note);
- per-site human-friendly numbers (e.g. `BK-0042`) from a counter row updated with `UPDATE … RETURNING` in the same transaction (Postgres sequences leave gaps);
- `order_items` that copy name, SKU, unit price, quantity, options and line total when the order is placed.

For the PDPL: law-firm sources as of March 2026 say the **Executive Regulations have still not been issued** and the UAE Data Office is **not fully operational**. Enforcement is limited, but the law's core duties apply: a lawful basis or consent, purpose limitation, retention no longer than necessary, data-subject rights with one-month responses, "immediate" breach notification, and restrictions on cross-border transfers. SEO/consultancy sites claiming the regulations were issued conflict with this. A small agency should apply GDPR-lite hygiene.

### Cited Findings
- **Gapless per-tenant numbering**:
  - Postgres sequences are never rolled back: they guarantee unique numbers, not gapless ones.
  - Use a per-tenant counter row incremented with `UPDATE … RETURNING` inside the same transaction that writes the document, taking the number as late as possible.
  - A benchmark across 1,000 tenants with 8 concurrent sessions and 10% rollbacks found only the counter-row method gave zero duplicates and zero gaps. Taking the number last gave 746 inserts/s versus 94/s when taken first.
  - Sources: [CYBERTEC: Sequences vs invoice numbers](https://www.cybertec-postgresql.com/en/postgresql-sequences-vs-invoice-numbers/) (older than 2025, still valid), [daily.dev: Invoice numbers per tenant without gaps](https://daily.dev/posts/invoice-numbers-per-tenant-in-postgresql-without-gaps-atf7tf7wl), [kimmobrunfeldt gapless counter how-to](https://github.com/kimmobrunfeldt/howto-everything/blob/master/postgres-gapless-counter-for-invoice-purposes.md) (search summaries)
- **PDPL basics** — [DLA Piper Data Protection Laws of the World – UAE (updated 27 Jan 2025)](https://www.dlapiperdataprotection.com/countries/uae-general/law.html):
  - Processing needs consent unless an exception applies, such as contract performance, legal obligations or protecting the data subject's interests.
  - Rights: access, portability (machine-readable), correction/deletion, restriction, stopping processing, and objection to automated decisions. Controllers must respond within **one calendar month**, extendable by two months for complex requests.
  - Breaches must be reported to the Data Office "immediately".
  - A DPO is required only for high-risk processing (new or large-scale technology, systematic profiling, large-volume sensitive data).
  - **No registration requirement.**
  - The penalties Cabinet decision had not been published. The Cybercrime Law Art. 13 (AED 50k–500k) may apply to misuse of nationals' data.
  - DIFC, ADGM and Dubai Healthcare City have separate regimes.
- **Status in 2026** — [Chambers Global Practice Guides: Data Protection & Privacy 2026 – UAE, Trends & Developments by BSA Law, updated 10 Mar 2026](https://practiceguides.chambers.com/practice-guides/data-protection-privacy-2026/uae/trends-and-developments):
  - "The Implementing Regulations ... have yet to be issued."
  - The UAE Data Office "has not yet become fully operational", and TDRA is the de facto point of contact.
  - "Limited enforcement activity", with organisations taking "risk-based" GDPR-aligned approaches.
  - Transfers between mainland and free zones are treated as international transfers needing contractual safeguards.
- **Conflicting claims**: several consultancy/SEO sites say the Executive Regulations were issued (as "Cabinet Resolution No. 33 of 2024" or "in 2026") and that 2026 is "full enforcement" — [ITSEC](https://itsecnow.com/regulators/pdpl-executive-regulations-2026), [UAE Expert Hub](https://www.uaeexperthub.com/uae-data-protection-law-pdpl/), [eShield](https://eshieldconsulting.com/uae-pdpl-compliance-guide-2026/). **These contradict the law-firm sources above and were not corroborated. Treat them as unreliable** unless the user confirms against the official UAE legislation portal.
- **Cross-border transfers (Arts. 22–23)**: transfers are allowed to "adequate" jurisdictions (those with data protection law and a regulator, or covered by an agreement with the UAE). Otherwise they are allowed under contractual safeguards (SCC-like), express consent, or contract necessity — [ABS Partners: Cross-border transfers under UAE PDPL](https://abspartners.ae/cross-border-data-transfers-uae-pdpl/), [Kayrouz & Associates (2026)](https://www.kayrouzandassociates.com/insights/cross-border-data-transfers-under-uae-law-in-2026) (search summaries; law-firm sites). The Data Office adequacy list is not yet published — [DLA Piper](https://www.dlapiperdataprotection.com/countries/uae-general/law.html)
- **Marketing consent for SMS** must be documented (date, time, content) — [Telerivet](https://www.telerivet.com/blog/uae-sms-compliance-tdra-ad-prefix) (search summary)

### Inferences
- **Suggested schema (Postgres)**:
  - `requests(id uuid, site_id, type enum('enquiry','quote','product_enquiry','booking','order'), number int, display_no text, status text, locale, customer_name, customer_phone, customer_email, message, source_page, is_test bool, consent_at, consent_text_version, created_at, updated_at, purged_at)`, with `UNIQUE(site_id, type, number)`.
  - `booking_details(request_id, service_id, service_name_snapshot, preferred_date, preferred_time_window, party_size)`.
  - `order_details(request_id, fulfilment enum('delivery','collection'), address jsonb, emirate, subtotal, delivery_fee, total, currency 'AED')`.
  - `order_items(id, request_id, product_id NULL, name_en, name_ar, sku, unit_price, qty, options jsonb, line_total)`. These are **snapshots**: the product FK is nullable and informational only, so deleting or repricing products never changes past orders. Store money as integer fils or `numeric(12,2)`.
  - `request_events(id, request_id, site_id, actor_user_id NULL, actor_kind enum('customer','owner','agency','system'), from_status, to_status, note, created_at)`. This is append-only (no UPDATE/DELETE grants) and acts as the audit log.
  - `site_counters(site_id, type, next_no)`, incremented with `UPDATE … SET next_no = next_no + 1 RETURNING next_no - 1` at the end of the insert transaction.
- **Status machines** live in the module registry. Examples: booking `New→Contacted→Confirmed→Completed | Cancelled`; order `Received→Confirmed→Preparing→Ready|Dispatched→Completed | Rejected|Cancelled`. They are validated server-side through a `transitions` map, and each change writes a `request_events` row plus optional notification outbox rows.
- **PDPL-minded defaults for the agency** (the agency is likely the *processor*, the business owner the *controller*):
  - Each form shows a short bilingual privacy notice and purpose ("to respond to your booking/order"). The lawful basis is contract performance or pre-contract steps, so no separate consent tick is needed for the request itself.
  - A separate, *unticked* marketing opt-in if anything promotional is sent.
  - `consent_at` and `consent_text_version` stored on the request.
  - Retention: auto-purge or anonymise customer PII 24 months after the last activity (configurable per site). Keep order totals and items for accounting, but null out names and phones.
  - Data-subject request tooling: export or delete by phone/email per site.
  - A simple processor agreement (DPA) clause in the agency's client contract.
  - Hosting in the UAE (e.g. AWS me-central-1 or a UAE VPS), or document the transfer basis if data sits in the EU/US.
  - Keep a breach-response checklist given the "immediate" notification wording.
- **Demo data**: `is_test=true` rows are purged automatically after, e.g., 30 days.

### Gaps
- I found no primary copy of the PDPL text or an official Data Office statement fetched this pass, and whether the Executive Regulations exist is contested (law firms: not issued as of Mar 2026; SEO sites: issued). This needs verification against the official UAE legislation portal (uaelegislation.gov.ae) before advising clients.
- I found no authoritative guidance on specific retention periods for SMB order/enquiry data under the PDPL. The 24-month default is a reasoned suggestion, not a legal requirement. UAE commercial/tax record-keeping periods (e.g. VAT) were not researched here.
- No source was fetched specifically on the order-item snapshot pattern (e.g. Shopify/Medusa line-item fields). It is presented as standard practice in the inferences.

---

## 6. Effort estimates for 1–2 developers

### Takeaway
No published benchmarks exist for this exact scope. The estimates below are reasoned from the components above and assume one experienced full-stack TypeScript developer, the Next.js/Postgres/Better Auth stack, a shared form pipeline, and a generic "listing" model reused by Services and Catalog. Roughly **9–13 developer-weeks** gets a production v1 of the registry plus all five modules, the bilingual inbox PWA and email/push notifications. WhatsApp Cloud API integration adds about 1.5–3 weeks, mostly Meta onboarding and template approval.

### Cited Findings
- I found no sourced effort benchmarks for building these modules. The only related data points are tooling facts that reduce effort:
  - Better Auth ships email OTP, magic link, phone and organization/RBAC as plugins — [Better Auth org plugin](https://www.better-auth.com/docs/plugins/organization), [Email OTP](https://better-auth.com/docs/plugins/email-otp)
  - Next.js has an official PWA + Web Push recipe — [Next.js PWA guide](https://nextjs.org/docs/app/guides/progressive-web-apps)
  - Turnstile integration is a widget plus a single siteverify call — [Cloudflare docs](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)
  - `rate-limiter-flexible` has a ready Postgres store — [wiki](https://github.com/animir/node-rate-limiter-flexible/wiki/PostgreSQL)

### Inferences
Estimates are in developer-weeks for one developer. Two developers compress this by about 35–40%, not 50%, because of integration overhead.

| Component | Scope | Est. |
|---|---|---|
| Module registry + per-site toggles + section `requiresModules` filtering in editor/renderer | `defineModule`, `site_modules`, presets per website type, validator for cross-module links | 1–1.5 |
| Shared form pipeline | Zod 4, honeypot/time trap, Turnstile verify, Postgres rate limiter, E.164 phone, outbox, demo-mode rewrite | 1–1.5 |
| Business Display (always-on) | Contact/hours/WhatsApp+call buttons/map/social/contact form/gallery/testimonials/FAQ sections (mostly section-library work; the enquiry form uses the pipeline) | 1.5–2 |
| Services | Categories, service pages, quote-request form → inbox (shares "listing" model with catalog) | 0.75–1 |
| Product Catalog | Categories, listings, detail pages, search/filter (Postgres full-text + filters; AR text search needs care), product-enquiry form | 1.5–2 |
| Booking Requests | Service + preferred date/time window form, status machine, owner/customer notifications | 0.75–1 |
| Order Requests | Cart (client-side, localStorage), qty, delivery/collection, address (emirate/area), minimum order/delivery fee settings, order snapshots, status machine, printable order view | 2–3 |
| Requests inbox (PWA, EN/AR RTL) | Better Auth email OTP, org-per-site roles, list/filter/search, detail + status change + notes + history, `wa.me` "message customer" buttons, CSV export, manifest + Web Push + install prompt | 2–3 |
| Notifications | React Email templates (EN/AR × ~8 events), provider integration (Resend/Postmark/SES), push dispatch, retries | 0.75–1 |
| PDPL hygiene | Privacy-notice snippets, consent fields, retention purge job, DSAR export/delete tool | 0.5–1 |
| **Optional: WhatsApp Cloud API** | Meta Business verification, WABA/number setup (or Coexistence), template approval in EN/AR, webhook for delivery status, per-site opt-in and cost tracking | 1.5–3 (calendar time longer due to Meta approvals) |

- **Biggest schedule risks**: Arabic search and RTL layout QA in the catalog and inbox; order-request edge cases (delivery zones, out-of-stock, owner edits to an order after submission; decide whether owners can edit items, and if so, record it in `request_events`); and iOS push only working after home-screen install (onboarding and support effort).
- **Sequencing for a tiny team**:
  - First, registry + form pipeline + Business Display + inbox (enquiries only) + email.
  - Then Booking, then Services/Catalog, then Orders.
  - WhatsApp Cloud API only when a paying client needs automated WhatsApp.

### Gaps
- I found no empirical estimates or case studies from comparable agency builds, so all figures above are unsourced judgment and should be presented as rough planning ranges.
- The estimates exclude the studio editor/section library itself, hosting/deploy automation, and per-site domain/SSL provisioning, which other research streams cover.
