import { describe, expect, it } from "vitest";
import { applyDocumentLocale, homePath, intlTag, localeFromPath, TIME_ZONE } from "./locale";

describe("localeFromPath", () => {
  it("is Arabic by default", () => {
    expect(localeFromPath("/")).toBe("ar");
    expect(localeFromPath("/jubail/laundry")).toBe("ar");
  });

  it("is English under /en", () => {
    expect(localeFromPath("/en")).toBe("en");
    expect(localeFromPath("/en/")).toBe("en");
    expect(localeFromPath("/en/jubail/laundry")).toBe("en");
  });

  it("does not treat a path that only starts with the letters en as English", () => {
    expect(localeFromPath("/enterprise")).toBe("ar");
  });
});

describe("homePath", () => {
  it("has no prefix for Arabic and /en/ for English", () => {
    expect(homePath("ar")).toBe("/");
    expect(homePath("en")).toBe("/en/");
  });
});

describe("applyDocumentLocale", () => {
  it("sets lang and dir on <html>", () => {
    const documentElement = { lang: "", dir: "" };
    applyDocumentLocale({ documentElement } as unknown as Document, "ar");
    expect(documentElement).toEqual({ lang: "ar", dir: "rtl" });
    applyDocumentLocale({ documentElement } as unknown as Document, "en");
    expect(documentElement).toEqual({ lang: "en", dir: "ltr" });
  });
});

describe("market-sa formatting (ADR-0025)", () => {
  it("gives IntlProvider the Saudi tags, not the studio's", () => {
    expect(intlTag("ar")).toBe("ar-SA-u-nu-latn-ca-gregory");
    expect(intlTag("en")).toBe("en-001");
  });

  it("shows times in Riyadh", () => {
    expect(TIME_ZONE).toBe("Asia/Riyadh");
  });
});
