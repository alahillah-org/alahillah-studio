# P2-04 · Spreadsheet import (studio)

| Field           | Value                                           |
| --------------- | ----------------------------------------------- |
| Phase           | 2                                               |
| Depends on      | P2-02                                           |
| Suggested model | Sonnet                                          |
| Size            | M                                               |
| Plan references | §15.1                                           |
| ADRs            | ADR-0006                                        |
| Reviewers       | security-reviewer (file parsing), code-reviewer |

## Goal

Staff import hundreds of services or products from a customer's Excel or CSV file and a folder of photos in minutes, with a clear preview of what will change and no partial imports.

## Research first

- [ ] Parsing Excel (`.xlsx`) safely in Node or the browser: library maintenance, license, known vulnerabilities (prototype pollution history in some xlsx libraries). Prefer a well-maintained option, or CSV-only if risk is high. Record the decision.
- [ ] Arabic text encoding in CSV exports from Excel (UTF-8 BOM, Windows-1256). Detection and conversion.
- [ ] Matching photos by file name, and SKU-based upserts.

## Requirements

### Must

- A downloadable template sheet (EN/AR headers) for services and products: SKU, category, name_en, name_ar, description_en, description_ar, price, visible, photo files.
- Studio import wizard:
  1. upload the file and choose the photo folder;
  2. validation report (row-level errors, missing Arabic warnings, unknown categories, duplicate SKUs);
  3. dry-run preview (create, update, unchanged counts, sample rows);
  4. confirm;
  5. apply **in one transaction** via a database function (all or nothing), with photos uploaded first and linked;
  6. result summary.
     Then the site becomes pending for a rebuild.
- Upsert by SKU. Never delete products that aren't in the sheet unless the "remove missing" option is explicitly chosen and confirmed.
- Limits: 5,000 rows, 20 MB per sheet, photo checks as in P1-08.
- An import log in `activity_log`, with who, when, file name and counts.

### Must not

- No formulas or macros executed. Parse values only.

## Acceptance criteria

1. Importing the fixture (1,000 products, 300 photos) completes, with a correct preview and summary. A forced error rolls back everything.
2. Arabic text from UTF-8 and Windows-1256 CSVs imports correctly (tests).
3. Malformed or malicious files are rejected safely (fuzz-style tests with oversized cells and odd encodings).
4. security-reviewer: "Safe to merge".

## Out of scope

- Owner self-import in the portal (possible later).
