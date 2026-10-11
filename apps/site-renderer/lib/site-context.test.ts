import { describe, expect, it } from "vitest";
import { editedSnapshot, sampleSnapshot } from "../test/fixture.ts";
import type { ImageManifest } from "./images/manifest.ts";
import { findRoute, type Route } from "./routes.ts";
import { languageLinks, sectionContext } from "./site-context.ts";

const NO_IMAGES: ImageManifest = { manifestVersion: 1, images: {} };

function route(locale: "en" | "ar", path: string[], snapshot = sampleSnapshot()): Route {
  const found = findRoute(snapshot, locale, path);
  if (!found) throw new Error(`no route /${locale}/${path.join("/")}/`);
  return found;
}

function context(found: Route, snapshot = sampleSnapshot()) {
  return sectionContext({
    snapshot,
    route: found,
    images: NO_IMAGES,
    forms: undefined,
    year: 2026,
  });
}

describe("the section context", () => {
  it("lists the pages that have a menu label, marking the current one", () => {
    const { site } = context(route("ar", ["about"]));
    expect(site.nav).toEqual([
      { label: "الرئيسية", href: "/ar/", current: false },
      { label: "الخدمات", href: "/ar/services/", current: false },
      { label: "من نحن", href: "/ar/about/", current: true },
      { label: "أعمالنا", href: "/ar/our-work/", current: false },
      { label: "تواصل معنا", href: "/ar/contact/", current: false },
    ]);
    expect(site.pageHrefs).not.toHaveProperty("service");
  });

  it("gives every service its page link, and the service page its service", () => {
    const deep = route("en", ["services", "c1a2b3c4-d5e6-4f70-8a1b-2c3d4e5f6a70"]);
    const ctx = context(deep);
    expect(ctx.services[0]?.href).toBe("/en/services/c1a2b3c4-d5e6-4f70-8a1b-2c3d4e5f6a70/");
    expect(ctx.currentService).toMatchObject({ name: "Deep cleaning", priceLabel: "From AED 350" });
    expect(context(route("en", [])).currentService).toBeUndefined();
  });

  it("links services to no page when the site has no service template", () => {
    const snapshot = editedSnapshot((design) => {
      design.pages = design.pages.filter((page) => page.id !== "service");
      design.site.pages = design.site.pages.filter((id) => id !== "service");
    });
    expect(context(route("en", [], snapshot), snapshot).services[0]).not.toHaveProperty("href");
  });
});

describe("the language switch", () => {
  it("opens the same page in the other language", () => {
    expect(languageLinks(sampleSnapshot(), route("en", ["about"]))).toEqual([
      { locale: "ar", href: "/ar/about/", label: "العربية" },
    ]);
    expect(languageLinks(sampleSnapshot(), route("ar", ["about"]))).toEqual([
      { locale: "en", href: "/en/about/", label: "English" },
    ]);
  });

  it("opens the other language's home page when that page isn't published there", () => {
    expect(languageLinks(sampleSnapshot(), route("en", ["offers"]))).toEqual([
      { locale: "ar", href: "/ar/", label: "العربية" },
    ]);
    expect(languageLinks(sampleSnapshot(), route("ar", ["404"]))[0]?.href).toBe("/en/");
  });

  it("offers no switch to an unpublished language", () => {
    const snapshot = editedSnapshot((design) => {
      design.site.locales.ar.reviewed = false;
    });
    expect(languageLinks(snapshot, route("en", ["about"], snapshot))).toEqual([]);
  });
});
