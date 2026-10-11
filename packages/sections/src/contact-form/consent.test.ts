import { createHash } from "node:crypto";
import arSite from "@alahillah/i18n/messages/ar/site.json";
import enSite from "@alahillah/i18n/messages/en/site.json";
import { describe, expect, it } from "vitest";
import { CONSENT_TEXT_VERSION } from "./consent.ts";

/**
 * Each version of the consent texts, with the hash of what the visitor saw in each language: the
 * privacy notice and the marketing opt-in. Changing either means adding a version here and in
 * consent.ts: requests keep the version they were sent under, so old text must stay identifiable.
 * (privacy-2026-10-06 never reached a site: it was replaced before release, P1-10 review.)
 */
const VERSIONS: Record<
  string,
  { privacy: { en: string; ar: string }; marketing: { en: string; ar: string } }
> = {
  "privacy-2026-10-11": {
    privacy: {
      en: "451681e80da238188f8d48c9d5bd14531a77aa6faf3839df5ce9cfb94018dd68",
      ar: "40bbf20a97fd7d595aa549026cd9d8c29cd3d21196a9d83d05193cdc1d46d18a",
    },
    marketing: {
      en: "4c70dca93901bb1f9a3ea85e585ac5b02fdb5bf43549694eae7084a5c5b4e0f4",
      ar: "20876de002b4a122243d51679d50828cda03e54407be2625a773d4827547f69c",
    },
  },
};

const sha256 = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

describe("the consent texts", () => {
  it("have a version that matches the privacy notice and the opt-in in both languages", () => {
    expect(VERSIONS[CONSENT_TEXT_VERSION]).toEqual({
      privacy: { en: sha256(enSite.sections.formPrivacy), ar: sha256(arSite.sections.formPrivacy) },
      marketing: {
        en: sha256(enSite.sections.formMarketing),
        ar: sha256(arSite.sections.formMarketing),
      },
    });
  });

  it("use a version the api Worker accepts", () => {
    expect(CONSENT_TEXT_VERSION).toMatch(/^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/);
  });
});
