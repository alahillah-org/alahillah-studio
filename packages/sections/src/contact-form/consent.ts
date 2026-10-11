// The privacy notice and the marketing opt-in every request form shows (plan §23, UAE PDPL). Each
// request stores the version the visitor saw (requests.consent_text_version) next to their opt-in
// (requests.marketing_opt_in), so the version must change whenever the English or Arabic text of
// either (site.json `sections.formPrivacy`, `sections.formMarketing`) changes: consent.test.ts pins
// all four texts to this version.
export const CONSENT_TEXT_VERSION = "privacy-2026-10-11";
