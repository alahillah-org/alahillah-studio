import { describe, expect, it } from "vitest";
import { pageFile } from "./schemas.ts";
import { pageSlug, phone } from "./text.ts";
import {
  FONT_PAIR_IDS,
  FONT_PAIRS,
  fontPairCssVariables,
  theme,
  MARK_OPACITY,
  markTextContrast,
  THEME_PRESETS,
  themeToCssVariables,
  themeValues,
} from "./theme.ts";

describe("theme tokens", () => {
  it("has the starter presets and the Al Ahillah preset, each a valid theme", () => {
    // Append-only: a site stores its preset id.
    expect(Object.keys(THEME_PRESETS)).toEqual([
      "fresh-blue",
      "warm-sand",
      "forest",
      "alahillah",
      "alahillah-indigo",
    ]);
    for (const [preset, values] of Object.entries(THEME_PRESETS)) {
      expect(theme.safeParse({ tokenSchemaVersion: 1, preset, values }).success, preset).toBe(true);
    }
  });

  it("turns values into CSS custom properties: colours, radius and the font pair", () => {
    expect(themeToCssVariables(THEME_PRESETS.forest)).toEqual({
      "--color-primary": "#1E4D3A",
      "--color-accent": "#9BBF4D",
      "--color-on-primary": "#FFFFFF",
      "--color-on-accent": "#0F172A",
      "--radius": "0",
      "--font-pair": "cairo",
      "--font-latin-body": '"Cairo Variable"',
      "--font-latin-heading": '"Cairo Variable"',
      "--font-arabic-body": '"Cairo Variable"',
      "--font-arabic-heading": '"Cairo Variable"',
      "--text-scale-ar": "1.1",
    });
  });

  it("adds the optional tokens' variables only when a site sets them (P1-19)", () => {
    const base = THEME_PRESETS["fresh-blue"];
    const before = themeToCssVariables(base);
    expect(Object.keys(before)).not.toContain("--btn-radius");
    expect(Object.keys(before)).not.toContain("--section-py");
    expect(Object.keys(before)).not.toContain("--card-shadow");
    expect(
      themeToCssVariables({ ...base, buttonStyle: "pill", density: "airy", shadow: "raised" }),
    ).toEqual({
      ...before,
      "--btn-radius": "9999px",
      "--section-py": "5rem",
      "--section-py-sm": "7rem",
      "--card-shadow": "0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)",
    });
    expect(themeToCssVariables({ ...base, buttonStyle: "solid" })["--btn-radius"]).toBe(
      "var(--radius)",
    );
  });

  it("accepts the optional tokens only from their closed lists", () => {
    const base = THEME_PRESETS["fresh-blue"];
    expect(themeValues.safeParse({ ...base, density: "comfortable" }).success).toBe(true);
    expect(themeValues.safeParse({ ...base, density: "spacious" }).success).toBe(false);
    expect(themeValues.safeParse({ ...base, shadow: "0 0 4px red" }).success).toBe(false);
    expect(themeValues.safeParse({ ...base, buttonStyle: undefined }).success).toBe(false);
  });

  it("offers the approved font pairs of plan §22, with Inter for Latin in the default pair", () => {
    expect(FONT_PAIR_IDS).toEqual(["alexandria-noto-kufi", "ibm-plex", "cairo", "readex-pro"]);
    expect(fontPairCssVariables("alexandria-noto-kufi")).toEqual({
      "--font-latin-body": '"Inter Variable"',
      "--font-latin-heading": '"Inter Variable"',
      "--font-arabic-body": '"Noto Kufi Arabic Variable"',
      "--font-arabic-heading": '"Alexandria Variable"',
      "--text-scale-ar": "1.1",
    });
    for (const id of FONT_PAIR_IDS) {
      const scale = FONT_PAIRS[id].arabicScale;
      expect(scale >= 1.1 && scale <= 1.15, id).toBe(true);
    }
  });

  it("keeps every pair as delivered: a change needs a new id (frozen sites, rule 2)", () => {
    const families = (id: (typeof FONT_PAIR_IDS)[number]) => {
      const { latin, arabic, arabicScale } = FONT_PAIRS[id];
      return [latin.body, latin.heading, arabic.body, arabic.heading]
        .map((family) => `${family.family} ${family.weights.join("-")}`)
        .concat(String(arabicScale));
    };
    const same = (name: string, weights: string) => Array(4).fill(`${name} ${weights}`);
    expect(Object.fromEntries(FONT_PAIR_IDS.map((id) => [id, families(id)]))).toEqual({
      "alexandria-noto-kufi": [
        "Inter Variable 100-900",
        "Inter Variable 100-900",
        "Noto Kufi Arabic Variable 100-900",
        "Alexandria Variable 100-900",
        "1.1",
      ],
      "ibm-plex": [...same("IBM Plex Sans Arabic", "400-700"), "1.1"],
      cairo: [...same("Cairo Variable", "200-900"), "1.1"],
      "readex-pro": [...same("Readex Pro Variable", "200-700"), "1.1"],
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

  it("offers a bubble button whose square corner the shared CSS flips in Arabic (brand identity)", () => {
    const values = { ...THEME_PRESETS["fresh-blue"], buttonStyle: "bubble" as const };
    expect(themeValues.safeParse(values).success).toBe(true);
    expect(themeToCssVariables(values)["--btn-radius"]).toBe("var(--btn-bubble, 9999px)");
    expect(THEME_PRESETS["alahillah-indigo"].buttonStyle).toBe("bubble");
  });

  it("measures text contrast over a mark at its worst (white or black at MARK_OPACITY)", () => {
    expect(MARK_OPACITY).toBe(0.1);
    expect(markTextContrast("#3D2BFF")).toBeCloseTo(5.97, 2);
    expect(markTextContrast("#2563EB")).toBeLessThan(4.5);
  });
});
