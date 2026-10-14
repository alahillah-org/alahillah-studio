import { renderToStaticMarkup } from "react-dom/server";
import { contrastRatio } from "@alahillah/engine";
import { describe, expect, it } from "vitest";
import { localize, renderSection } from "../registry.ts";
import { sampleContext } from "../sample.ts";
import { hero } from "./index.ts";

const stored = (props: Record<string, unknown> = {}) => ({
  type: "Hero",
  props: { id: "home-hero", ...hero.defaultProps, ...props },
});

function render(props: Record<string, unknown>, locale: "en" | "ar") {
  const section = localize(stored(props), locale);
  return section ? renderToStaticMarkup(renderSection(section, sampleContext(locale, "/p"))) : null;
}

describe("Hero", () => {
  it("validates its defaults and refuses unknown variants and missing titles", () => {
    expect(hero.schema.safeParse(stored().props).success).toBe(true);
    expect(hero.schema.safeParse(stored({ variant: "carousel" }).props).success).toBe(false);
    const noTitle: Record<string, unknown> = { ...stored().props };
    delete noTitle["title"];
    expect(hero.schema.safeParse(noTitle).success).toBe(false);
  });

  it("keeps the photo hero's own taller padding instead of the shared section padding", () => {
    // Regression (P1-19): the shared padding became an arbitrary class that the stylesheet puts
    // after py-24, so both on one element made the photo hero 80-96 px shorter than before.
    const html = render({ variant: "background" }, "en") ?? "";
    const section = /<section[^>]*class="([^"]*)"/.exec(html)?.[1] ?? "";
    expect(section.split(" ")).toEqual(expect.arrayContaining(["py-24", "sm:py-32"]));
    expect(section).not.toContain("--section-py");
  });

  it("renders one h1 with call and WhatsApp links from the company profile", () => {
    const html = render({}, "en") ?? "";
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('href="tel:+97141234567"');
    expect(html).toContain('href="https://wa.me/971501234567"');
  });

  it("hides a subtitle missing in Arabic, but keeps the hero", () => {
    const html = render({ subtitle: { en: "English only" } }, "ar") ?? "";
    expect(html).toContain("خدمة متميزة بالقرب منك");
    expect(html).not.toContain("English only");
  });

  it("hides the whole hero when its title is missing in Arabic", () => {
    expect(render({ title: { en: "English only" } }, "ar")).toBeNull();
  });

  it("lists its variants and optional props", () => {
    expect(hero.variants).toEqual(["split", "background", "centered"]);
    expect(hero.optionalText).toEqual([
      "eyebrow",
      "subtitle",
      "image",
      "primaryAction",
      "secondaryAction",
    ]);
  });

  it("keeps white text at AA contrast on the background variant, even over a white photo", () => {
    // bg-slate-950/65 (#020617 at 65%) over the lightest possible photo (white), in sRGB.
    const blend = [2, 6, 23].map((channel) => Math.round(0.65 * channel + 0.35 * 255));
    const hex = `#${blend.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
    expect(contrastRatio("#FFFFFF", hex)).toBeGreaterThanOrEqual(4.5);
    const html = render({ variant: "background" }, "en") ?? "";
    expect(html).toContain("bg-slate-950/65");
  });

  it("uses dark text when the background variant's photo is hidden (no Arabic alt text)", () => {
    const image = { photoId: "placeholder:hero", alt: { en: "A clean flat" } };
    const ar = render({ variant: "background", image }, "ar") ?? "";
    expect(ar).toContain("خدمة متميزة بالقرب منك");
    expect(ar).not.toContain("hero.svg");
    expect(ar).not.toContain("text-white");
    expect(render({ variant: "background", image }, "en")).toContain("text-white");
  });
});
