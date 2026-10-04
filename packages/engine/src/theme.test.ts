import { describe, expect, it } from "vitest";
import { pageFile } from "./schemas.ts";
import { pageSlug, phone } from "./text.ts";
import { theme, THEME_PRESETS, themeToCssVariables, themeValues } from "./theme.ts";

describe("theme tokens", () => {
  it("has three starter presets, each a valid theme", () => {
    expect(Object.keys(THEME_PRESETS)).toEqual(["fresh-blue", "warm-sand", "forest"]);
    for (const [preset, values] of Object.entries(THEME_PRESETS)) {
      expect(theme.safeParse({ tokenSchemaVersion: 1, preset, values }).success, preset).toBe(true);
    }
  });

  it("turns values into CSS custom properties: colours, radius and the font pair", () => {
    expect(themeToCssVariables(THEME_PRESETS.forest)).toEqual({
      "--color-primary": "#1E4D3A",
      "--color-accent": "#9BBF4D",
      "--radius": "0",
      "--font-pair": "cairo",
      "--font-latin": '"Cairo"',
      "--font-arabic": '"Cairo"',
    });
  });

  it("refuses free CSS: only #RRGGBB colours, listed font pairs and radii", () => {
    const base = THEME_PRESETS["fresh-blue"];
    expect(themeValues.safeParse({ ...base, primary: "red; background: url(x)" }).success).toBe(
      false,
    );
    expect(themeValues.safeParse({ ...base, fontPair: "comic-sans" }).success).toBe(false);
    expect(themeValues.safeParse({ ...base, radius: "12px" }).success).toBe(false);
  });
});

describe("text identifiers", () => {
  it("accepts Arabic page slugs and the empty home slug, and refuses unsafe ones", () => {
    for (const ok of ["", "about", "services/cuts", "من-نحن", "خدمات/قصات", "عروض-2026"]) {
      expect(pageSlug.safeParse(ok).success, ok).toBe(true);
    }
    // Arabic-Indic digits, tashkeel and tatweel make look-alike URLs.
    for (const bad of [
      "/about",
      "about/",
      "About",
      "a b",
      "../x",
      "a//b",
      "a--b",
      "عروض-٢٠٢٦",
      "مَن",
      "خـدمات",
    ]) {
      expect(pageSlug.safeParse(bad).success, bad).toBe(false);
    }
  });

  it("requires NFC so the build and the router agree on a slug's bytes", () => {
    // Arabic decomposes into marks, which the pattern already refuses; Hangul decomposes into
    // letters only, so it shows the NFC check itself.
    const decomposed = "가".normalize("NFD");
    expect([...decomposed]).toHaveLength(2);
    expect(pageSlug.safeParse(decomposed).error?.issues[0]?.message).toBe("must be Unicode NFC");
    expect(pageSlug.safeParse("가").success).toBe(true);
  });

  it("accepts international phone numbers only", () => {
    expect(phone.safeParse("+971 4 000 0000").success).toBe(true);
    expect(phone.safeParse("04 000 0000").success).toBe(false);
  });

  it("allows a page to omit one language entirely (it is hidden there)", () => {
    const page = {
      id: "offers",
      slug: { en: "offers" },
      nav: { en: "Offers" },
      seo: { en: { title: "Offers", description: "" } },
      puck: { root: {}, content: [] },
    };
    expect(pageFile.safeParse(page).success).toBe(true);
  });
});
