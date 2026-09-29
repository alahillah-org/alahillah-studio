# P2-06 · PDPL data tooling

| Field           | Value                            |
| --------------- | -------------------------------- |
| Phase           | 2                                |
| Depends on      | P1-16                            |
| Suggested model | Opus                             |
| Size            | M                                |
| Plan references | §23                              |
| ADRs            | ADR-0002                         |
| Reviewers       | security-reviewer, code-reviewer |

## Goal

Al Ahillah can answer data-subject requests (export or delete a person's data) for any customer business within days, retention rules run automatically, and every action is logged.

## Research first

- [ ] UAE PDPL (Federal Decree-Law 45/2021):
  - data-subject rights (access, correction, erasure, portability);
  - response timelines;
  - processor obligations;
  - cross-border transfer conditions;
  - **current status of the executive regulations** (sources disagreed in September 2026; confirm with a lawyer, a human task).
- [ ] Identifying a person across requests (email or phone matching), and what must be kept for legitimate business records vs erased.

## Requirements

### Must

- Staff tooling (studio or portal staff view, `aal2`):
  - search a company's requests by email or phone;
  - **export** matching records (JSON + CSV, bilingual field labels);
  - **erase or anonymize** (replace personal fields; keep counts and order totals for business records), with a confirmation step.
- Database functions for export and anonymize (staff only, audited in `activity_log`, tested).
- A retention job: anonymize requests older than the company's retention setting (default 24 months). Configurable per company.
- A data-subject request log: received date, due date, status, handled by.
- Documentation: `docs/runbooks/data-requests.md` (EN), plus a bilingual template reply to the requester.

### Must not

- No hard deletes that break request numbering or audit history. Never export another company's data.

## Acceptance criteria

1. Export for a test person returns all of their records across request types for that company only (test).
2. Anonymize removes personal fields and keeps aggregates and numbering. It's audited (test).
3. The retention job anonymizes only rows past the configured period (test with fixed dates).
4. security-reviewer: "Safe to merge". The runbook has been reviewed by a human and by legal counsel where possible.
