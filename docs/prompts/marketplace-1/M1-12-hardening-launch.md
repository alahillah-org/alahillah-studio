# M1-12 · Marketplace hardening and launch readiness

| Field           | Value                                               |
| --------------- | --------------------------------------------------- |
| Phase           | Marketplace 1                                       |
| Depends on      | M1-01 … M1-11                                       |
| Suggested model | Opus                                                |
| Size            | M (2–3 days)                                        |
| Plan references | docs/plan/marketplace-plan.md §11, §14              |
| ADRs            | ADR-0022, ADR-0023, ADR-0024, ADR-0026              |
| Reviewers       | code-reviewer, security-reviewer, rtl-i18n-reviewer |

## Goal

The marketplace is safe to open to real laundries and customers in Jubail: production project in the agreed region, legal pages live, account deletion working, monitoring in place and every Phase 1 completion criterion checked.

## Context

Plan §14 lists the Phase 1 completion criteria. ADR-0022 requires a production-region ADR before real customer data. Several items need a Saudi lawyer or accountant; this prompt tracks and implements their outputs and does not replace them.

## Research first (before any code)

Record answers in `docs/research/YYYY-MM-DD-M1-12-launch.md`.

- [ ] **Latency from Jubail** (moved from M1-01 on 2026-10-31; manual, Muhammad Basith): run the spike in `apps/market/latency/README.md` from a phone on STC or Mobily against throwaway Frankfurt and Mumbai projects. Record p50/p95 for REST read, RPC and Realtime subscribe (≥ 50 requests each) in the M1-01 research note §5.4 and a dated note in ADR-0022, then delete the throwaway projects and the spike Worker. Feeds the production-region ADR below.
- [ ] **Real-device locale check** (moved from M1-02 on 2026-10-31; manual, Muhammad Basith): open `docs/research/2026-10-31-M1-02-saudi-locale/probe.html` in iOS Safari and Samsung Internet. Every check must PASS; add both screenshots to that folder. Hijri dates or Arabic-Indic digits trigger the ADR-0025 fallback.
- [ ] The SDAIA consultation outcome (closed 5 Nov 2026) and the lawyer's opinion → write the production-region ADR.
- [ ] PDPL obligations for this launch: privacy notice content, consent records, data subject requests, records of processing, registration on the national data governance platform, breach notice within 72 hours.
- [ ] E-commerce law pages: seller identity, terms, cancellation and complaints. Laundry damage and loss policy.
- [ ] Apple and Google account-deletion requirements, and a web deletion link (even before native apps).

## Requirements

### Must

- Create `market-prod` in the decided region, with migrations applied by CI, backups verified by a restore test, and the export/restore runbook from ADR-0022.
- **Legal pages, Arabic first:**
  - privacy notice;
  - terms for customers;
  - partner terms (subscription, seller responsibility);
  - damage and loss policy.

  Show the operating company's legal name and CR on every page footer. Text comes from the lawyer; this prompt builds the pages.

- **Account deletion** in both apps and via a web link. It removes personal data and keeps order records the law requires, anonymised.
- **Monitoring:** error tracking for the apps and Worker (choose with ADR-0008), outbox dead-letter alerts, daily SMS/WhatsApp cost alert, and an uptime check.
- A security review of all RLS and RPCs, a rate-limit review, a secrets scan, and a dependency audit.
- Full E2E pass (EN/AR × 360/1280) on staging with seeded data. Run a manual launch checklist with one real friendly laundry.

### Must not

- Put any real customer data in a project whose region hasn't been decided by ADR.
- Publish legal text that hasn't been reviewed by the lawyer.

## Deliverables

- Production-region ADR (next number); production project and CI; legal pages; deletion flows; monitoring; launch checklist in `docs/`

## Acceptance criteria

1. Every item in plan §14 is checked, with evidence (test names, screenshots or links).
2. A restore from backup into a scratch project succeeds and is timed.
3. Account deletion E2E passes in both apps. Deleted users' orders remain only in anonymised form.
4. Security-reviewer and rtl-i18n-reviewer findings are fixed or ticketed with a reason.

## Tests to write

- E2E: account deletion; legal pages present in EN/AR; full regression.
- Database (pgTAP): deletion function; RLS regression across all tables.

## Out of scope

- Native apps, payments and reviews (later phases).

## Stop and ask if

- Latency from Jubail to Frankfurt p95 is above 400 ms for reads (moved from M1-01).

- The lawyer or accountant output conflicts with ADR-0023 or ADR-0026.
- The required region isn't available on Supabase (that triggers the self-host decision).

## Handoff

- Update `docs/prompts/README.md`, plan §13 status, and write the M2 prompts
- Remove the M1-01 latency spike files once results are recorded (`apps/market/latency/README.md` lists them)
