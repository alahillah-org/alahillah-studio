# P1-16 · Hardening and launch readiness

| Field           | Value                                               |
| --------------- | --------------------------------------------------- |
| Phase           | 1                                                   |
| Depends on      | P1-12, P1-14, P1-15, P1-19                          |
| Suggested model | Opus                                                |
| Size            | M                                                   |
| Plan references | §23, §25, §26, §28                                  |
| ADRs            | all                                                 |
| Reviewers       | security-reviewer, code-reviewer, rtl-i18n-reviewer |

## Goal

The platform is safe to put in front of paying customers:

- backups exist and restores are tested;
- errors and outages alert someone;
- privacy basics are in place;
- a basic visual regression gate exists;
- every Phase 1 completion criterion (plan §28) is proven.

## Inherited from Phase 0 (P0-06, 2026-10-04)

From the [Phase 0 findings](../../research/2026-10-04-P0-06-phase-0-findings.md) (section 5) and the spike notes it cites:

- Check the launch gate (ADR-0011: branch protection, environments, production secrets); test restoring the nightly dump into a throwaway project, never on a laptop (P0-00).
- Before any real customer demo: the unlock rate limit (P1-12). Re-check plan limits and GitHub Actions minutes; add a payment method or GitHub Team at the gate, or earlier if minutes pass ~1,500 a month (P0-06 D5).

## Inherited from P1-13 (2026-10-12)

- At the launch gate (GitHub Team, ADR-0011): decide and record `workers.md` section 3.1 step 0, then turn demo forms on (preview Turnstile widget, `TURNSTILE_SECRET_PREVIEW`, the preview site key, `DEMO_FORMS_ENABLED`, a Contact form on the test site) and check live that a form submission's owner email reaches the test inbox within 60 s (P1-13 acceptance criterion 1 was shown through the cron path only).
- Production email: `workers.md` section 10.4 (production domain and key, move the Resend webhook, quota).

## Inherited from P1-15 (2026-10-12)

- The launch checklist has a per-site line "a fluent person has read the Arabic site texts (name, date)" before `ar.reviewed` is set and the site is published (ADR-0018). The templates' Arabic was AI-reviewed only; a fluent person should also read the three templates once and sign the P1-15 research note §4. Exception: Al Ahillah's own site (`sites/alahillah`) is AI-reviewed only, by the user's decision (ADR-0019).

## Inherited from P1-18 (2026-10-13)

- **The first production publish is alahillah.com** (`sites/alahillah`, Al Ahillah's own site). The launch checklist lists it as the first site to publish, using the go-live notes in the [P1-18 research note](../../research/2026-10-13-P1-18-company-site.md) §8. That covers:
  - a production company and its catalog;
  - the domains and the Turnstile group;
  - the path A DNS steps, with the Zoho mail records (MX, SPF, DKIM, DMARC, verification) left untouched;
  - replacing the expiring demo links on the site.

## Inherited from the alahillah.com go-live (2026-10-22)

- alahillah.com went live from the **development** account before the gate ([ADR-0020](../../adr/0020-alahillah-com-served-from-dev-before-the-gate.md), [runbook](../../runbooks/alahillah-go-live.md)). Its enquiries are stored as tests in the dev project and deleted after 7 days. Moving it to production is still the first production publish: follow ADR-0020 "Must do at the launch gate".

## Research first

- [ ] Supabase Pro backups (daily, 7 days) and how to restore. `pg_dump` from GitHub Actions to R2 (connection string handling, encryption at rest, retention).
- [ ] Error monitoring: Sentry for Workers and the Vite SPA (`@sentry/cloudflare`, `@sentry/react`), free tier limits, PII scrubbing. Alternatives if unsuitable.
- [ ] Uptime monitoring options with a free tier and multi-location checks (one check per live hostname), with alerts to email or WhatsApp.
- [ ] Minimum UAE PDPL practices for a processor: privacy notice content, consent text versioning, retention. Confirm the current status of the executive regulations with a lawyer (human task).

## Requirements

### Must

- **Backups:**
  - `backup.yml` runs a nightly `pg_dump` (dev and prod, separate) to R2 with 30-day retention and encryption;
  - a restore runbook;
  - **one restore test performed and documented**.
- **Monitoring:**
  - Sentry (or the chosen tool) in the api Worker, router and portal, with PII scrubbing;
  - uptime checks for every live hostname, the portal and the api;
  - alert routing documented.
- **Basic visual regression:** `regression.yml` screenshots every live site's key pages (EN/AR, mobile/desktop) on PRs that change `packages/sections` or `packages/engine`, and compares them with the live release screenshots. The full matrix comes in P2-07.
- **Privacy:**
  - bilingual privacy notice text on every form;
  - consent checkbox wording versioned (`consent_text_version`);
  - retention purge job active (24 months, configurable);
  - a DPA clause template for customer contracts in `docs/legal/` (marked "for lawyer review").
- **Security pass:**
  - security-reviewer over the whole codebase;
  - dependency audit (`pnpm audit` + GitHub advisories);
  - secret scan of the git history;
  - rotate any secret that ever leaked.
- **Launch checklist** `docs/runbooks/launch-checklist.md` from plan §25 (manual checks) with sign-off fields.
- **Phase 1 completion:** a table proving each plan §28 criterion with evidence links.

### Must not

- No production data in dev. No personal data sent to monitoring tools.

## Deliverables

- Workflows, monitoring setup, runbooks (backup/restore, incident response, launch checklist), legal templates, completion report `docs/research/YYYY-MM-DD-P1-16-phase-1-completion.md`.

## Acceptance criteria

1. A restore from last night's backup into a scratch project succeeded. Time and steps are documented.
2. A test error in each app appears in monitoring without personal data. Uptime alerts fire on a simulated outage.
3. The regression workflow flags an intentional visual change to a section used by a live site.
4. Every plan §28 criterion is ✅ with evidence. At least three paying customers are live (business milestone).
5. Security review: no Critical or High findings open.

## Out of scope

- The full regression matrix and security rebuild automation (P2-07), Phase 2 modules.
