# P1-14 · My Business portal

| Field           | Value                                               |
| --------------- | --------------------------------------------------- |
| Phase           | 1                                                   |
| Depends on      | P1-08, P1-11, P1-13                                 |
| Suggested model | Opus                                                |
| Size            | L                                                   |
| Plan references | §16, §20.4, §22, §23                                |
| ADRs            | ADR-0006                                            |
| Reviewers       | security-reviewer, rtl-i18n-reviewer, code-reviewer |

## Goal

Business owners sign in on their phone with an email code and:

- see and manage their enquiries and quote requests;
- reply via WhatsApp or a call in one tap;
- manage their services and categories;
- see their website update automatically.

All of it in English or Arabic.

## Context

The portal uses only the publishable key plus the user session. RLS is the security boundary (`.claude/rules/portal.md`). The catalog editors come from P1-08. Hosting: a static build served by Cloudflare. Research the best option: Workers static assets vs Pages vs the router.

## Inherited from Phase 0 (P0-06, 2026-10-04)

From the [Phase 0 findings](../../research/2026-10-04-P0-06-phase-0-findings.md) (section 5) and the spike notes it cites:

- **Replace** the P0-05 portal spike page. After custom SMTP: email codes only (remove the pasted-link fallback), `inputMode="numeric"`, the Site URL set to the portal's address (P0-05).
- Hosted auth settings and reading Storage errors from the response body (P0-02); a warning when an Arabic field has no Arabic characters; EN/AR Playwright at 360 and 1280 px; a company switcher (P0-05).

## Research first

- [ ] Supabase email OTP sign-in in a SPA: code entry UX, expiry, resend limits, session persistence and refresh, sign-out everywhere. Why not magic links (corporate scanners use them up).
- [ ] PWA: `vite-plugin-pwa` (check maintenance) vs a hand-written manifest and service worker. Installability on iOS and Android. Update prompts. Offline shell. Research, then pick.
- [ ] Client routing for the SPA (React Router vs TanStack Router: maintenance, bundle size) and data fetching/caching (TanStack Query vs simple hooks).
- [ ] Hosting a Vite SPA on Cloudflare (Workers static assets with SPA fallback) at `portal.<agency-domain>`, including cache headers.

## Requirements

### Must

- **Sign-in:**
  - email → 6-digit code → session;
  - bilingual errors (wrong or expired code, too many attempts);
  - language switch before sign-in;
  - remembers the language.
- **Company switcher** for users with more than one company; agency staff see all (with `aal2`; the staff login flow is reused from the studio research).
- **Requests tab:**
  - New / In progress / Done filters;
  - list with number, name, type, time (Asia/Dubai, relative + absolute);
  - detail with status actions (allowed transitions only), notes and history (`request_events`);
  - one-tap WhatsApp (`wa.me` with a prefilled bilingual message) and `tel:` buttons.
- **Services and Categories tabs:** the P1-08 components.
- **Website status:** "Updating your website…", "Website updated at …", or "Update failed; our team has been notified", from the `sites` and `site_releases` state.
- **PWA:** installable, app icons, name "My Business · Al Ahillah", offline shell with a clear offline message.
- **Accessibility and mobile-first:** 360px first, large tap targets, RTL correct.
- **First-login onboarding:** a short bilingual tour explaining the tabs, and the "add to home screen" hint (needed later for iOS push).
- **Deploy:** CI job (dev on merge, prod with approval). A runbook for inviting owners.

### Must not

- No design editing. No secret key. No direct GitHub or Worker admin calls.
- No personal data cached offline beyond what the browser session needs; clear it on sign-out.

## Deliverables

- `apps/portal/src/**`, PWA assets, tests, the deploy workflow, `docs/runbooks/owner-onboarding.md` (EN + AR owner instructions).

## Acceptance criteria

1. E2E (EN and AR, 360 and 1280): sign in with a code (local Supabase email capture), view requests, change status (invalid transitions not offered), add a note, open the WhatsApp link (correct URL), edit a service, and see the website status change after the mocked build.
2. Owner A can't reach company B's data through the UI or by manipulating API calls (tests with a crafted request).
3. The PWA manifest and service worker pass an automated installability check: Lighthouse 12+ has no PWA category, so a Chromium Playwright test checks that the service worker controls the page, that `Page.getInstallabilityErrors` reports none, and the manifest fields and icons. The offline shell works (an offline reload shows the shell and the offline message). Reworded 2026-10-12, see [PWA research](../../research/2026-10-12-P1-14-pwa.md).
4. The bundle contains no secret key (automated grep). Lighthouse mobile Accessibility ≥ 95.
5. security, rtl and code reviewers: all "Ready" / "Safe to merge".

## Tests to write

- Unit: status transition UI logic, the WhatsApp message builder, time formatting (Asia/Dubai). E2E: the flows above in both locales.

## Out of scope

- Products and business info (P2-03), push notifications (P2-05), export (P3-02).

## Follow-ups

Done 2026-10-12 (Muhammad Basith). Research: [OTP sign-in](../../research/2026-10-12-P1-14-supabase-otp-auth.md), [PWA](../../research/2026-10-12-P1-14-pwa.md), [routing and data](../../research/2026-10-12-P1-14-routing-and-data.md), [hosting](../../research/2026-10-12-P1-14-cloudflare-hosting.md). Runbook: [owner onboarding](../../runbooks/owner-onboarding.md).

Decisions on this prompt (2026-10-12, user): acceptance criterion 3 reworded (Lighthouse 12+ has no PWA category); codes only, the pasted-link fallback removed before custom SMTP exists; a hand-written router plus `@tanstack/react-query` 5.104.1; the Arabic app name «أعمالي · الأهلة»; the dev portal on workers.dev; the production deploy mirrors `deploy-api.yml` (typed confirmation, fails closed until the launch gate).

- **Before real owners sign in:** custom SMTP (Resend) and the code email template on the hosted projects (runbook section 2). Set the `PORTAL_DEV_*` repository variables, then run `deploy-portal` for dev (runbook section 1).
- Set the api Worker's dev `PORTAL_URL` to the dev portal address, so owner alert emails link to it (workers.md section 10.2).
- Screenshot baselines for the portal screens (EN/AR × 360/1280), generated in the pinned Docker image (`pnpm e2e:update`).
- Check the toast position above the tab bar on a real phone at 360 px in Arabic (`offset` 80).
- Real app icons from brand artwork (the crescent in `apps/portal/public/icons/icon.svg` is a placeholder), and verify the Arabic manifest swap on a real iPhone and Android phone.
- Staff: an Auth hook that refuses email-code sign-in for staff accounts (they still need TOTP for aal2); sign a password-only staff session out when it leaves `/staff` by the browser's back button.
- Narrow the e2e CSP guard from "any inline style" to Sonner's stylesheet only, and add it to `pwa.spec.ts` and `catalog.spec.ts`.
- `VITE_API_URL` is allowed and passed to the build but unused: drop it, or keep it until a feature calls the api Worker.
- Bundle size: the main chunk is about 228 KB gzipped (React DOM, supabase-js, zod from `@alahillah/data`); consider `zod/mini` for browser code or more lazy-loaded screens.
- Move the P1-08 catalog harness tests onto the real portal screens and retire `harness.html`.
- The portal e2e is heavy for a laptop: under high load the catalog specs time out at 30 s (they pass serially). Consider a per-app worker limit.
