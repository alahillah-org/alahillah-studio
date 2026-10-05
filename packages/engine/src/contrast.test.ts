import { describe, expect, it } from "vitest";
import { contrastRatio, ON_DARK, ON_LIGHT, onColor, relativeLuminance } from "./contrast.ts";
import { THEME_PRESETS, themeContrastProblems, themeToCssVariables, themeValues } from "./theme.ts";

describe("contrast", () => {
  it("matches the WCAG reference values", () => {
    expect(relativeLuminance("#FFFFFF")).toBeCloseTo(1, 5);
    expect(relativeLuminance("#000000")).toBe(0);
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrastRatio("#777777", "#FFFFFF")).toBeCloseTo(4.48, 2);
  });

  it("picks dark text on light fills and white text on dark fills", () => {
    expect(onColor("#D5A021")).toBe(ON_LIGHT);
    expect(onColor("#173B57")).toBe(ON_DARK);
  });

  it("gives every preset AA text: primary on white, and text on primary and accent", () => {
    for (const [name, values] of Object.entries(THEME_PRESETS)) {
      const vars = themeToCssVariables(values);
      expect(contrastRatio(values.primary, "#FFFFFF"), `${name} primary`).toBeGreaterThanOrEqual(
        4.5,
      );
      for (const fill of ["primary", "accent"] as const) {
        const text = vars[`--color-on-${fill}`] ?? "";
        expect(contrastRatio(values[fill], text), `${name} on ${fill}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("refuses a primary colour too light to be text on white", () => {
    const result = themeValues.safeParse({ ...THEME_PRESETS["fresh-blue"], primary: "#D5A021" });
    expect(result.error?.issues[0]?.path).toEqual(["primary"]);
  });

  it("checks primary on its tint too, and that some text colour works on the accent", () => {
    // 4.6:1 on white passes alone, but drops below 4.5:1 on the 6% tint.
    expect(contrastRatio("#727272", "#FFFFFF")).toBeGreaterThan(4.5);
    expect(themeContrastProblems({ primary: "#727272", accent: "#D5A021" })).toEqual([
      "primary: must contrast 4.5:1 as text on white and on its tint",
    ]);
    // Mid-grey: neither white nor dark text reaches 4.5:1.
    expect(themeContrastProblems({ primary: "#173B57", accent: "#7A7A7A" })).toEqual([
      "accent: no text colour reaches 4.5:1 on it",
    ]);
    for (const values of Object.values(THEME_PRESETS))
      expect(themeContrastProblems(values)).toEqual([]);
  });
});
