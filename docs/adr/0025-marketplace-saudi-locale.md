# ADR-0025: Marketplace locale is Saudi: SAR, Asia/Riyadh, Arabic with Latin digits and the Gregorian calendar

- **Status:** Accepted (locale tag to be confirmed by the M1-02 device test)
- **Date:** 2026-10-31
- **Deciders:** Muhammad Basith
- **Evidence:** [`docs/research/2026-10-31-marketplace-jubail/report.md`](../research/2026-10-31-marketplace-jubail/report.md) (section "Nine decisions collide", item 6), `packages/i18n/src/index.ts`, [P1-03 i18n research](../research/2026-10-04-P1-03-i18n-rtl-ui-kit.md)

## Context

Studio rule 4 hard-codes `ar-AE-u-nu-latn`, AED and `Asia/Dubai` (UTC+4), and the plan bans `ar-SA` because its default calendar is Islamic (Umm al-Qura) and its default digits are Arabic-Indic. The marketplace serves Saudi Arabia (UTC+3, SAR).

## Options considered

1. **Reuse the UAE settings.** Wrong currency and a one-hour time error on every slot.
2. **`ar-SA` defaults.** Hijri dates and Arabic-Indic digits by default, inconsistent across browsers.
3. **`ar-SA-u-nu-latn-ca-gregory`** with explicit SAR and `Asia/Riyadh`, passed as configuration to `@alahillah/i18n`.

## Decision

- Option 3. `@alahillah/i18n` gains a **locale profile** parameter (`studio-ae` default, `market-sa`). The studio's default output must not change.
- Money is stored as integer **halalas** and formatted as SAR. All slot times are stored as `timestamptz` and displayed in `Asia/Riyadh`.
- Saudi phone numbers are normalised to E.164 (`+9665XXXXXXXX`).
- If the M1-02 device test shows `ar-SA-u-nu-latn-ca-gregory` misbehaving on a supported browser, fall back to `ar-u-nu-latn-ca-gregory` with SAR and `Asia/Riyadh`, and record it here as a dated note.

## Consequences

- Rule 4's logical-class requirement still applies; only the locale tag differs per product.
- Lint that forbids `ar-SA` must allow the full `market-sa` tag inside marketplace workspaces only.
