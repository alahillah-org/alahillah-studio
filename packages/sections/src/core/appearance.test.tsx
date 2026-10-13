import { TINT_WEIGHT } from "@alahillah/engine";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { getSection, localize, renderSection } from "../registry.ts";
import { sampleContext } from "../sample.ts";
import { ICON_NAMES } from "./icon-names.ts";
import { SectionIcon } from "./icons.tsx";
import { autoColumns, cardGrid } from "./ui.tsx";

describe("automatic card grid (P1-19 acceptance criterion 3)", () => {
  it("fills every row, or centres a last row of at least two, for 1 to 6 cards", () => {
    const rows = (count: number) => {
      const columns = autoColumns(count);
      const last = count % columns;
      return { columns, last };
    };
    expect([1, 2, 3, 4, 5, 6].map((count) => autoColumns(count))).toEqual([1, 2, 3, 4, 3, 3]);
    for (const count of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const { last } = rows(count);
      // Never one card alone under full rows.
      expect(last === 1 && count > 1, `${count} cards`).toBe(false);
    }
  });

  it("keeps the section's own grid unless the site asks for the automatic one", () => {
    expect(cardGrid(undefined, 4, "sm:grid-cols-2 lg:grid-cols-3")).toEqual({
      list: "grid gap-6 sm:grid-cols-2 lg:grid-cols-3",
      item: "",
    });
    const auto = cardGrid("auto", 4, "sm:grid-cols-2 lg:grid-cols-3");
    expect(auto.list).toBe("flex flex-wrap justify-center gap-6");
    expect(auto.item).toContain("lg:basis-[calc((100%-4.5rem)/4)]");
  });
});

describe("curated icons", () => {
  it("renders every stored name, decorative, and mirrors only the directional ones in Arabic", () => {
    for (const name of ICON_NAMES) {
      const html = renderToStaticMarkup(<SectionIcon name={name} />);
      expect(html, name).toContain('aria-hidden="true"');
      const flips = ["arrow-right", "arrow-left", "chevron-right", "send", "truck"].includes(name);
      expect(html.includes("rtl:-scale-x-100"), name).toBe(flips);
    }
  });
});

describe("new optional looks (default: unchanged)", () => {
  const render = (type: string, props: Record<string, unknown>, locale: "en" | "ar" = "en") => {
    const section = getSection(type);
    if (!section) throw new Error(type);
    const stored = { type, props: { ...section.defaultProps, id: "s", ...props } };
    const localized = localize(stored, locale);
    if (!localized) throw new Error(`${type} hidden in ${locale}`);
    return renderToStaticMarkup(
      <>{renderSection(localized, sampleContext(locale, "/placeholders"))}</>,
    );
  };

  it("numbers highlights for steps, with Western digits in Arabic", () => {
    const html = render("About", { variant: "highlights", numbered: true }, "ar");
    expect(html).toContain("<ol");
    expect(html).toMatch(/>1<\/span>/);
  });

  it("says when testimonials and facts are samples, in the page's language", () => {
    expect(render("Testimonials", { sample: true })).toContain(
      "Sample reviews, shown to illustrate this design.",
    );
    expect(render("TrustStrip", { sample: true }, "ar")).toContain("أرقام نموذجية");
    expect(render("Testimonials", {})).not.toContain("data-sample-note");
  });

  it("uses the background prop, and the section's own tone without it", () => {
    expect(render("Testimonials", { background: "gradient" })).toContain("bg-linear-to-b");
    expect(render("Testimonials", {})).toContain("color-mix(in_oklab,var(--color-primary)_6%");
  });
});

describe("gradient background contrast (code review P1-19)", () => {
  it("runs from the theme's contrast-checked tint (TINT_WEIGHT) to white, nothing darker", () => {
    // themeContrastProblems checks primary text on white and on the 6% tint; the gradient must stay
    // between those two, so every preset that passes the theme check passes here too.
    expect(TINT_WEIGHT).toBe(0.06);
    const html = renderToStaticMarkup(
      <>
        {renderSection(
          localize(
            {
              type: "Testimonials",
              props: {
                ...getSection("Testimonials")?.defaultProps,
                id: "g",
                background: "gradient",
              },
            },
            "en",
          ) ?? { type: "Testimonials", props: {} },
          sampleContext("en", "/p"),
        )}
      </>,
    );
    expect(html).toContain("from-[color-mix(in_oklab,var(--color-primary)_6%,white)] to-white");
  });
});
