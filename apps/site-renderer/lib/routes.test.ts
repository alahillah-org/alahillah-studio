import { describe, expect, it } from "vitest";
import { editedSnapshot, sampleSnapshot } from "../test/fixture.ts";
import { rendererProblems } from "./renderable.ts";
import {
  alternatesOf,
  fileFor,
  findRoute,
  hrefFor,
  publishedLocales,
  routeProblems,
  routesFor,
} from "./routes.ts";

const paths = (locale: "en" | "ar") =>
  routesFor(sampleSnapshot(), locale).map((route) => `${route.kind} ${route.path.join("/")}`);

describe("routes of the sample site (acceptance criterion 1)", () => {
  it("publish pages, service pages and the 404 page in English", () => {
    expect(paths("en")).toEqual([
      "page ",
      "page services",
      "page about",
      "page our-work",
      "page contact",
      "page offers",
      "service services/c1a2b3c4-d5e6-4f70-8a1b-2c3d4e5f6a70",
      "service services/c2b3c4d5-e6f7-4081-9b2c-3d4e5f6a7b81",
      "service services/c3c4d5e6-f708-4192-8c3d-4e5f6a7b8c92",
      "service services/c4d5e6f7-0819-42a3-9d4e-5f6a7b8c9da3",
      "service services/c5e6f708-192a-43b4-8e5f-6a7b8c9daeb4",
      "not-found 404",
    ]);
  });

  it("leave out of Arabic the page and service that have no Arabic, never showing English", () => {
    const ar = paths("ar");
    expect(ar).not.toContain("page offers");
    expect(ar).not.toContain("service services/c5e6f708-192a-43b4-8e5f-6a7b8c9daeb4");
    expect(ar).toHaveLength(paths("en").length - 2);
  });

  it("never publish the service template at its own slug", () => {
    expect(findRoute(sampleSnapshot(), "en", ["service-template"])).toBeNull();
  });

  it("build trailing-slash links that match the exported files", () => {
    expect(hrefFor("ar", [])).toBe("/ar/");
    expect(hrefFor("en", ["services", "x"])).toBe("/en/services/x/");
    expect(fileFor({ locale: "en", path: [] })).toBe("en/index.html");
    expect(fileFor({ locale: "ar", path: ["404"] })).toBe("ar/404/index.html");
  });

  it("pair each page with the same page in the other language", () => {
    const snapshot = sampleSnapshot();
    expect(
      alternatesOf(snapshot, "page:about").map((route) => hrefFor(route.locale, route.path)),
    ).toEqual(["/en/about/", "/ar/about/"]);
    expect(alternatesOf(snapshot, "page:offers").map((route) => route.locale)).toEqual(["en"]);
  });
});

describe("published locales", () => {
  it("publish Arabic only when it is ready and reviewed", () => {
    const unreviewed = editedSnapshot((design) => {
      design.site.locales.ar.reviewed = false;
    });
    expect(publishedLocales(unreviewed)).toEqual(["en"]);
    expect(routesFor(unreviewed, "ar")).toEqual([]);
    const draftEnglish = editedSnapshot((design) => {
      design.site.locales.en.status = "draft";
      design.site.locales.default = "ar";
    });
    expect(publishedLocales(draftEnglish)).toEqual(["ar"]);
  });

  it("refuse to publish a ready locale that lost its home page, rather than drop the language", () => {
    expect(() =>
      editedSnapshot((design) => {
        const home = design.pages.find((page) => page.id === "home");
        if (home) delete home.seo.ar;
      }),
    ).toThrow(/locale "ar" is published but has no home page/);
  });
});

describe("what the renderer refuses to publish", () => {
  it("passes the sample site", () => {
    expect(rendererProblems(sampleSnapshot())).toEqual([]);
  });

  it("reserves 404 and services/… for its own pages", () => {
    const snapshot = editedSnapshot((design) => {
      const about = design.pages.find((page) => page.id === "about");
      const offers = design.pages.find((page) => page.id === "offers");
      if (about) about.slug = { en: "404", ar: "about" };
      if (offers) offers.slug = { en: "services/old-offer" };
    });
    expect(routeProblems(snapshot)).toEqual([
      'pages/about.json: slug.en "404": "404" is reserved',
      'pages/offers.json: slug.en "services/old-offer": "services/…" is reserved for service pages',
    ]);
  });

  it("refuses non-ASCII slugs until Arabic slugs are tested end to end (P0-03)", () => {
    const snapshot = editedSnapshot((design) => {
      const about = design.pages.find((page) => page.id === "about");
      if (about) about.slug = { en: "about", ar: "من-نحن" };
    });
    expect(routeProblems(snapshot)).toEqual([
      'pages/about.json: slug.ar "من-نحن": only a-z, 0-9 and hyphens until non-ASCII slugs are supported',
    ]);
  });

  it("allows one service template per locale", () => {
    const snapshot = editedSnapshot((design) => {
      const service = design.pages.find((page) => page.id === "service");
      if (service)
        design.pages.push({
          ...structuredClone(service),
          id: "service-b",
          slug: { en: "b", ar: "b" },
        });
      design.site.pages.push("service-b");
    });
    expect(routeProblems(snapshot)).toContain(
      "en: one service template page allowed, found service, service-b",
    );
  });

  it("refuses a section this renderer has no component for", () => {
    const snapshot = sampleSnapshot();
    expect(
      rendererProblems({ ...snapshot, sections: [...snapshot.sections, "Hero@2", "Carousel3D@1"] }),
    ).toEqual([
      "section Hero@2: this renderer renders Hero@1",
      "section Carousel3D is not in this renderer's registry",
    ]);
  });
});
