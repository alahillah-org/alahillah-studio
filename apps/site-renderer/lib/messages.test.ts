import { describe, expect, it } from "vitest";
import { LANGUAGE_NAME, MESSAGES } from "./messages";

// The type forces both locales to have every key; this catches an English string pasted into
// the Arabic messages (or the reverse).
const ARABIC = /[؀-ۿ]/;

describe("MESSAGES", () => {
  it.each(Object.keys(MESSAGES.en) as (keyof typeof MESSAGES.en)[])("%s is translated", (key) => {
    expect(MESSAGES.en[key].trim()).not.toBe("");
    expect(MESSAGES.en[key]).not.toMatch(ARABIC);
    expect(MESSAGES.ar[key]).toMatch(ARABIC);
  });

  it("names each language in that language", () => {
    expect(LANGUAGE_NAME).toEqual({ en: "English", ar: "العربية" });
  });
});
