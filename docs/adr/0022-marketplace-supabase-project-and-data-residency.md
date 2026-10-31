# ADR-0022: A separate Supabase project for the marketplace; production region decided after the SDAIA consultation

- **Status:** Accepted (production region open; see Decision)
- **Date:** 2026-10-31
- **Deciders:** Muhammad Basith
- **Evidence:** [`docs/research/2026-10-31-marketplace-jubail/report.md`](../research/2026-10-31-marketplace-jubail/report.md) (sections "PDPL localisation" and "Infrastructure"), [legal notes Q4](../research/2026-10-31-marketplace-jubail/notes/ksa-legal-regulatory.md), [technical notes](../research/2026-10-31-marketplace-jubail/notes/marketplace-technical-architecture.md), [P0-00 Supabase research](../research/2026-09-29-p0-00-supabase-resend-deepl.md)

## Context

The studio's Supabase project is in Frankfurt (ADR-0002), and a project's region is fixed at creation. For the marketplace, Al Ahillah (or the Saudi entity) becomes a **controller** of Saudi consumers' personal data. Today Saudi PDPL allows transfer abroad with SDAIA standard contractual clauses and a transfer risk assessment, but SDAIA's draft rules (consultation 6 Oct – 5 Nov 2026) would require storage inside the Kingdom. Supabase has no Middle East region; Google Cloud Dammam exists and an AWS Saudi region is targeted for late 2026.

## Options considered

1. **Reuse the studio project.** Least setup; mixes two controllers, two jurisdictions and two blast radii; a forced move would drag the studio along.
2. **New Supabase project in Frankfurt now, portable by design.** Fast start, allowed today with SCCs; migration risk if localisation is adopted.
3. **Self-host Postgres/Supabase in a Saudi region now.** Compliant either way; operational load too high for two developers before any revenue.

## Decision

- The marketplace uses its **own Supabase projects** (`market-dev`, later `market-prod`), never the studio's.
- **Development and staging run in Frankfurt now** with synthetic or imported business data only.
- **The production region is decided by a follow-up ADR** after the SDAIA consultation outcome and a lawyer's opinion, and before the first real customer signs up. Until then, no real consumer personal data goes into any project.
- **Portability is a requirement:** plain Postgres (PostGIS, pg_trgm, plpgsql, pg_cron), auth hooks behind HTTPS endpoints we control (the `api` Worker), no Supabase-only feature where a standard one exists, and a documented export/restore runbook.

## Consequences

- Prompt M1-01 creates the project and the latency spike page; M1-12 (launch hardening) runs the measurement from Jubail (moved from M1-01 on 2026-10-31) and cannot finish until the region ADR exists.
- If localisation is adopted, the fallback is self-hosted Supabase or managed Postgres in a Saudi region; budget a migration spike.
- Privacy policy, records of processing and SDAIA registration are tracked in M1-12 and need a lawyer.
