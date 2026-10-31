# M1-02 research: Saudi locale profile (`ar-SA-u-nu-latn-ca-gregory`, SAR, Saudi mobiles)

- **Date:** 2026-10-31
- **Prompt:** [M1-02](../prompts/marketplace-1/M1-02-saudi-locale.md)
- **ADRs:** [ADR-0025](../adr/0025-marketplace-saudi-locale.md), ADR-0007
- **Installed versions:** Node 24.21.0 (ICU 78.3, CLDR 48.0, Unicode 17.0), `use-intl` 4.14.9, Playwright 1.63.0 (pinned image `mcr.microsoft.com/playwright:v1.63.0-noble@sha256:eff16c30…`: Chromium 153.0.8010.12, Firefox 155.0, WebKit 26.6)
- **Screenshots:** [`2026-10-31-M1-02-saudi-locale/`](2026-10-31-M1-02-saudi-locale/) (`chromium.png`, `firefox.png`, `webkit.png`)

## Summary

1. `ar-SA-u-nu-latn-ca-gregory` gives Latin digits and Gregorian dates in Node, Chromium, Firefox and WebKit, with output **identical** to `ar-AE-u-nu-latn` and to the ADR-0025 fallback `ar-u-nu-latn-ca-gregory`. No fallback needed on the engines tested here. Real iOS Safari and Samsung Internet are **not yet tested** (checklist at the end).
2. Bare `ar-SA` is unsafe, confirming the plan's ban: Arabic-Indic digits everywhere, and in **WebKit the Hijri (Umm al-Qura) calendar** (`٢١ جمادى الأولى ١٤٤٨ هـ`).
3. SAR display: use CLDR's output, `ر.س.` in Arabic and `SAR` in English. The new riyal sign U+20C1 is not emitted by CLDR 48 and no font we ship covers it (renders as a missing-glyph box in all three engines).
4. `en-SA` is not a CLDR locale; every engine resolves it to `en` (US patterns: `Nov 1, 2026`, `4:00 PM`). Usable, but noted.
5. Saudi mobiles: national `5XXXXXXXX` (9 digits), E.164 `+9665XXXXXXXX`. libphonenumber treats `52x` and `5799x` as unallocated.

## Decisions (2026-10-31, Muhammad Basith: "choose the best, not the easy option")

| Question    | Decision                                                                      | Why                                                                                                                                                |
| ----------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Arabic tag  | `ar-SA-u-nu-latn-ca-gregory` (no fallback)                                    | Correct on every engine tested; device check pending.                                                                                              |
| English tag | **`en-001`**, not `en-SA` (plan §10 and ADR-0025 updated)                     | `en-SA` falls back to US English: `11/1/2026` reads as 11 January. `en-001` is day-first, 12-hour, identical across engines (§1b).                 |
| Money       | Always two decimals: `SAR 45.00`, `‏45.00 ر.س.‏`                              | CLDR default for SAR, Saudi invoice convention, aligned totals, no dependence on `trailingZeroDisplay` support.                                    |
| Riyal sign  | `ر.س.` / `SAR`, not U+20C1                                                    | §2: not emitted by CLDR 48, no shipped font has it.                                                                                                |
| Phones      | Allocated mobile ranges only (libphonenumber pattern, dated, in one constant) | Catches typos before a paid OTP SMS; refuses numbers that can't receive one. A test table pins every prefix.                                       |
| Lint        | New rule `alahillah/pinned-intl-locale`                                       | §4: the ban was prose only. Refuses `ar-SA…`/`en-SA…` tags (exact market tag allowed in i18n and marketplace code) and un-pinned Arabic in `Intl`. |

## 1. How the tag behaves (`Intl.NumberFormat`, `Intl.DateTimeFormat`, `use-intl`)

Probe: `2026-11-01T13:00:00Z` (the AC slot) and `2026-11-01T21:30:00Z` (00:30 next day in Riyadh), `timeZone: "Asia/Riyadh"`, 45.50 SAR. Script run unchanged in Node and in each browser via the pinned Playwright image.

| Tag                          | Resolved (all four engines)             | Long date                  | Time      | Across midnight         | SAR (`symbol`) |
| ---------------------------- | --------------------------------------- | -------------------------- | --------- | ----------------------- | -------------- |
| `ar-SA-u-nu-latn-ca-gregory` | `ar-SA-u-ca-gregory-nu-latn`, latn      | `الأحد، 1 نوفمبر 2026`     | `4:00 م`  | `02‏/11‏/2026، 12:30 ص` | `‏45.50 ر.س.‏` |
| `ar-u-nu-latn-ca-gregory`    | same output                             | same                       | same      | same                    | same           |
| `ar-AE-u-nu-latn` (studio)   | same output                             | same                       | same      | same                    | same           |
| `ar-SA`                      | Chromium/Firefox/Node: gregory + `arab` | `الأحد، ١ نوفمبر ٢٠٢٦`     | `٤:٠٠ م`  | Arabic-Indic digits     | `‏٤٥٫٥٠ ر.س.‏` |
| `ar-SA`                      | **WebKit 26.6: `islamic-umalqura`**     | `٢١ جمادى الأولى ١٤٤٨ هـ`  | `٤:٠٠ م`  | Hijri                   | `‏٤٥٫٥٠ ر.س.‏` |
| `en-SA`                      | resolves to `en`                        | `Sunday, November 1, 2026` | `4:00 PM` | `Nov 2, 2026, 12:30 AM` | `SAR 45.50`    |

- Arabic output contains U+200F (RLM) marks around the number and currency, as with the studio tag. Tests must compare against exact strings including them, or strip them deliberately.
- `use-intl` 4.14.9 `createFormatter({ locale: "ar-SA-u-nu-latn-ca-gregory", timeZone: "Asia/Riyadh" })` passes the tag straight to `Intl`: `dateTime(…, { dateStyle: "full", timeStyle: "short" })` → `الأحد، 1 نوفمبر 2026 في 4:00 م`; `en-SA` → `Sunday, November 1, 2026 at 4:00 PM`. So providers can take the tag like the studio's.
- `Asia/Riyadh` is fixed UTC+3 with no DST, so a slot's local date changes at 21:00 UTC.

Sources: [ECMA-402 Unicode extension keys `nu`/`ca`](https://tc39.es/ecma402/#sec-intl.datetimeformat-internal-slots); [CLDR 48 release](https://cldr.unicode.org/downloads/cldr-48); [use-intl `createFormatter`](https://next-intl.dev/docs/usage/dates-times); local runs above (screenshots in the folder).

### 1b. English tag candidates

Same probe, all four engines (WebKit drops the comma after the weekday for `en-GB` only):

| Tag      | Resolves to | Numeric date | Medium date   | Time (default) |
| -------- | ----------- | ------------ | ------------- | -------------- |
| `en-SA`  | `en`        | `11/1/2026`  | `Nov 1, 2026` | `4:00 PM`      |
| `en-GB`  | `en-GB`     | `01/11/2026` | `1 Nov 2026`  | `16:00`        |
| `en-001` | `en-001`    | `01/11/2026` | `1 Nov 2026`  | `4:00 pm`      |
| `en-AE`  | `en-AE`     | `01/11/2026` | `1 Nov 2026`  | `4:00 PM`      |

`en-AE` would also work but names the wrong country for a Saudi product; `en-001` is the neutral CLDR choice and matches acceptance criterion 3 (`4:00 pm`) exactly.

## 2. SAR display

- CLDR 48 SAR symbol in Arabic is `ر.س.‏`; `narrowSymbol` gives the same. English (any `en-*`) gives `SAR`. No engine emits U+20C1 SAUDI RIYAL SIGN (added in Unicode 17.0, 2025).
- Fonts: none of the `@fontsource` faces in `pnpm-workspace.yaml` (Inter, Alexandria, Noto Kufi Arabic, Cairo, Readex Pro, IBM Plex Sans Arabic) list U+20C1 in their `unicode-range`; the system fonts in the pinned image don't either (missing-glyph box in all screenshots).
- **Decision:** Arabic `45.50 ر.س.` via `currencyDisplay: "symbol"`, English `SAR 45.50`. Revisit U+20C1 when CLDR emits it and a shipped font covers it. (Studio precedent: `formatAed` avoids the new dirham sign U+20C3 for the same reason.)
- Decimals: halalas are 1/100 riyal, so amounts with halalas need two decimals (`45.50`, not `45.5`). Whole amounts can show `45` via `trailingZeroDisplay: "stripIfInteger"` (ECMA-402 NumberFormat v3; Chrome 106, Safari 15.4, Firefox 116) or always `45.00`. Decision for the user (see plan).

Sources: [Unicode 17.0 (U+20C1)](https://www.unicode.org/versions/Unicode17.0.0/); [Unicode chart U+20A0–U+20CF (lists U+20C1 SAUDI RIYAL SIGN)](https://www.unicode.org/charts/PDF/U20A0.pdf); [MDN `trailingZeroDisplay`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat/NumberFormat#trailingzerodisplay).

## 3. Saudi mobile numbers

From libphonenumber `resources/PhoneNumberMetadata.xml` (territory `SA`, master fetched 2026-10-31):

- Country code 966, national prefix `0`, international prefix `00`.
- Mobile: `579[0-8]\d{5}|5(?:[013-689]\d|7[0-8])\d{6}` (9 national digits starting with 5; `52x` and `5799x` unallocated).
- Fixed line: `1…` (e.g. `13 xxx xxxx` Eastern Province incl. Jubail), toll-free `800…`, unified/premium `92…`.

Accepted input forms: `05XXXXXXXX`, `5XXXXXXXX`, `+9665XXXXXXXX`, `9665XXXXXXXX`, `009665XXXXXXXX`, with spaces, dashes, dots or parentheses, and Arabic-Indic (`٠-٩`) or Persian (`۰-۹`) digits, which Arabic keyboards produce. Output: E.164 `+9665XXXXXXXX`.

Options considered: the **libphonenumber range** above (rejects unallocated ranges; must be updated when a new range opens) or **`5\d{8}`** (never stale, but lets typos through to a paid SMS). Chosen: the range, in one dated constant with a test table per prefix. No new dependency: `libphonenumber-js` would bring metadata for every country to validate one.

Sources: [libphonenumber metadata](https://github.com/google/libphonenumber/blob/master/resources/PhoneNumberMetadata.xml).

## 4. Lint

The plan bans `ar-SA` (technical-plan §22, `.claude/rules/ui-rtl.md`), but before M1-02 no ESLint rule or hook enforced it (`eslint.config.js`, `packages/config/eslint/plugin.js`, `lefthook.yml`). M1-02 adds `alahillah/pinned-intl-locale` (see Decisions). It checks string literals, so a tag built at runtime isn't caught; formatting through `@alahillah/i18n` stays the rule.

## Device checklist (to run on real phones)

**Status 2026-10-31:** waived by Muhammad Basith for M1-02 sign-off. No real device was tested; the engine tests above (WebKit 26.6 for iOS Safari, Chromium 153 for Samsung Internet) stand in. The checklist below moved to M1-12 (Research first).

Not run: no device or BrowserStack access from this session. The probe page [`probe.html`](2026-10-31-M1-02-saudi-locale/probe.html) runs the exact options of the `market-sa` profile and shows PASS/FAIL per check. It passes all 9 checks in Chromium 153, Firefox 155 and WebKit 26.6 at 390 px.

1. Open `probe.html` in **iOS Safari** (served from any HTTPS URL; a private link is offered in the M1-02 summary).
2. The top line must read **All 9 checks PASS**. Key values: `الأحد، 1 نوفمبر 2026` (not `جمادى`), `4:00 م`, `45.50 ر.س.`, `Sunday, 1 November 2026`, `4:00 pm`, `SAR 45.50`.
3. Repeat in **Samsung Internet**.
4. Screenshot both full pages (the user-agent line is included) and add them to this folder.
5. Any FAIL showing Hijri dates or Arabic-Indic digits: apply the ADR-0025 fallback (`ar-u-nu-latn-ca-gregory`) and add a dated note there. Any other FAIL: send the screenshot before changing code.
