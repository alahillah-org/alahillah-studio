# M1-02 · Saudi locale profile in `@alahillah/i18n`

| Field           | Value                             |
| --------------- | --------------------------------- |
| Phase           | Marketplace 1                     |
| Depends on      | M1-01                             |
| Suggested model | Sonnet                            |
| Size            | S (≤1 day)                        |
| Plan references | docs/plan/marketplace-plan.md §10 |
| ADRs            | ADR-0025, ADR-0007                |
| Reviewers       | code-reviewer, rtl-i18n-reviewer  |

## Goal

Marketplace screens show riyals, Riyadh time and Arabic with Latin digits and Gregorian dates. Studio output stays exactly as it is.

## Context

`packages/i18n/src/index.ts` hard-codes AED, `Asia/Dubai` and `ar-AE-u-nu-latn`. ADR-0025 adds a `market-sa` locale profile.

## Research first (before any code)

Record answers in `docs/research/YYYY-MM-DD-M1-02-saudi-locale.md`.

- [ ] How `ar-SA-u-nu-latn-ca-gregory` behaves in `Intl.NumberFormat`, `Intl.DateTimeFormat` and `use-intl` in current Chrome, Safari (iOS) and Samsung Internet. Test real devices or BrowserStack, and capture screenshots of the date, time and currency output.
- [ ] How SAR renders in Arabic and English (`ر.س` vs the new riyal symbol U+20C1 and font support). Recommend one display.
- [ ] Saudi mobile number formats and a validation approach (E.164 `+9665XXXXXXXX`, local `05XXXXXXXX`).

## Requirements

### Must

- Add a locale profile parameter to `@alahillah/i18n` (`studio-ae` default, `market-sa`). Formatters take the profile; the studio's calls stay unchanged.
- Add `formatMoneyHalalas()`, slot date/time formatting in `Asia/Riyadh`, and `normaliseSaudiMobile()` / `isSaudiMobile()` in `packages/market-domain`.
- Scope the lint rule that bans `ar-SA` so the full `market-sa` tag is allowed only inside marketplace workspaces.
- Use the fallback in ADR-0025 if research shows the tag misbehaving, and add a dated note to the ADR.

### Must not

- Change any studio snapshot, test or rendered output.

## Deliverables

- `packages/i18n` profile support and tests
- `packages/market-domain` money, time and phone helpers
- ESLint config scoping; research note

## Acceptance criteria

1. Existing i18n tests pass unchanged. The studio's E2E screenshots are unchanged.
2. `formatMoneyHalalas(4550, 'ar', 'market-sa')` and `'en'` produce the agreed SAR strings with Latin digits.
3. A slot stored as `2026-11-01T13:00:00Z` displays as 4:00 pm (Riyadh), with a Gregorian date in both languages.
4. Phone helpers accept `0551234567`, `+966551234567` and `966551234567`, normalise all three to E.164, and reject landlines and non-Saudi numbers.

## Tests to write

- Unit: profile formatting EN/AR, money, timezone across midnight, phone normalisation table.

## Out of scope

- Translating UI messages (each feature prompt adds its own).

## Stop and ask if

- Supporting both profiles needs a breaking change in `@alahillah/i18n`'s public API.

## Handoff

- Update `docs/prompts/README.md`; dated note in ADR-0025 if the tag changed
