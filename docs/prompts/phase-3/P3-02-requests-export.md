# P3-02 · Export requests to Excel

| Field           | Value                            |
| --------------- | -------------------------------- |
| Phase           | 3                                |
| Depends on      | P1-14                            |
| Suggested model | Sonnet                           |
| Size            | S                                |
| Plan references | §16                              |
| Reviewers       | security-reviewer, code-reviewer |

## Goal

Owners download their requests (filtered by type, status and date range) as an Excel-compatible file with bilingual column headers.

## Research first

- [ ] CSV with a UTF-8 BOM (opens correctly in Excel with Arabic) vs generating `.xlsx` (library maintenance and security). Prefer CSV with a BOM unless `.xlsx` is required.
- [ ] Formula injection protection in CSV (cells starting with `=`, `+`, `-`, `@`).

## Requirements

### Must

- Portal Export button with filters. Generated client-side from RLS-protected data (no new server path). Arabic headers when the portal is in Arabic.
- Escaping that prevents formula injection.
- Every export is logged in `activity_log` (who, filters, row count).

## Acceptance criteria

1. The exported file opens in Excel with correct Arabic text (manual check documented). Formula-injection payloads are neutralized (unit test).
2. Only the owner's company data is exported (test).
