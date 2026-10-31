# ADR-0025: Marketplace locale is Saudi: SAR, Asia/Riyadh, Arabic with Latin digits and the Gregorian calendar

- **Status:** Accepted (Arabic tag confirmed in M1-02 on the WebKit and Chromium engines; real-device check moved to M1-12 on 2026-10-31; English tag amended 2026-10-31, see Notes)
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

## Notes

### 2026-10-31: M1-02 results (Muhammad Basith)

- **Arabic tag confirmed** on the engines available: `ar-SA-u-nu-latn-ca-gregory` gives Latin digits and Gregorian dates in Node 24.21 (ICU 78.3), Chromium 153, Firefox 155 and WebKit 26.6, identical to `ar-AE-u-nu-latn`. No fallback. Bare `ar-SA` gives Hijri dates in WebKit. Real iOS Safari and Samsung Internet were **not** tested on a device: on 2026-10-31 Muhammad Basith waived that check and accepted the engine tests instead (iOS Safari runs WebKit, Samsung Internet runs Chromium; the probe passes 9/9 in WebKit 26.6 and Chromium 153 at 390 px). Moved to M1-12: run `probe.html` on both devices; if either misbehaves, apply the fallback above and add a note here.
- **English tag changed from `en-SA` to `en-001`** (International English). CLDR has no `en-SA`, so every engine falls back to US English and prints `11/1/2026` for 1 November, which a Saudi reader takes as 11 January. `en-001` is a real CLDR locale: day-first (`1 Nov 2026`), 12-hour (`4:00 pm`), identical across engines. `en-GB` was rejected: 24-hour by default and inconsistent in WebKit.
- **Money display:** always two decimals, `SAR 45.00` / `45.00 ر.س.` (CLDR default for SAR, Saudi invoice convention). The riyal sign U+20C1 is not used until CLDR emits it and a shipped font covers it.
- **Phones:** only allocated mobile ranges (libphonenumber `SA` mobile pattern) normalise to E.164.
- **Lint:** `alahillah/pinned-intl-locale` enforces the ban (there was no rule before); the full tag is allowed in `packages/i18n/src` and marketplace workspaces only.
- Evidence: [`docs/research/2026-10-31-M1-02-saudi-locale.md`](../research/2026-10-31-M1-02-saudi-locale.md).
