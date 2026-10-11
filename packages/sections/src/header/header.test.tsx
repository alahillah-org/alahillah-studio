import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { localize, renderSection } from "../registry.ts";
import { sampleContext } from "../sample.ts";
import { header } from "./index.ts";

function render(variant: string, languages: boolean) {
  const section = localize(
    { type: "Header", props: { id: "site-header", ...header.defaultProps, variant } },
    "en",
  );
  if (!section) throw new Error("the header renders");
  const ctx = sampleContext("en", "/p");
  const site = languages
    ? { ...ctx.site, languages: [{ locale: "ar" as const, href: "/ar/about/", label: "العربية" }] }
    : ctx.site;
  return renderToStaticMarkup(renderSection(section, { ...ctx, site }));
}

describe("Header language switch", () => {
  it.each(["inline", "centered", "contact-bar"])(
    "%s: links to the same page in the other language, labelled in that language",
    (variant) => {
      const html = render(variant, true);
      expect(html).toMatch(
        /<a href="\/ar\/about\/" hrefLang="ar" lang="ar" class="[^"]*">العربية<\/a>/,
      );
    },
  );

  it("adds nothing when the site has one language (and in the studio gallery)", () => {
    for (const variant of ["inline", "centered", "contact-bar"]) {
      expect(render(variant, false)).not.toContain("hrefLang");
    }
  });
});
