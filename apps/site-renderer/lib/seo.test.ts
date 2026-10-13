import { describe, expect, it } from "vitest";
import { editedSnapshot, sampleSnapshot } from "../test/fixture.ts";
import { findRoute, publishedLocales, routesFor, type Route } from "./routes.ts";
import {
  languageAlternates,
  pageText,
  titleWithSiteName,
  robotsFile,
  routeMetadata,
  siteOrigin,
  sitemapEntries,
} from "./seo.ts";

const ORIGIN = "https://www.brightclean.example";

function route(
  snapshot: ReturnType<typeof sampleSnapshot>,
  locale: "en" | "ar",
  path: string[],
): Route {
  const found = findRoute(snapshot, locale, path);
  if (!found) throw new Error(`no route /${locale}/${path.join("/")}/`);
  return found;
}

function metadata(snapshot: ReturnType<typeof sampleSnapshot>, found: Route) {
  return routeMetadata({
    snapshot,
    route: found,
    text: pageText(snapshot, found, { title: "Page not found" }),
    image: { src: "/_img/abc/og-500-500.jpg", width: 1200, height: 630, alt: "Bright Clean" },
    releaseId: "r-2026-10-06",
  });
}

describe("canonical and hreflang (acceptance criterion 2)", () => {
  it("use absolute URLs on the production host, with x-default for the default language", () => {
    const snapshot = sampleSnapshot();
    const about = metadata(snapshot, route(snapshot, "ar", ["about"]));
    expect(about.metadataBase?.toString()).toBe(`${ORIGIN}/`);
    expect(about.alternates).toEqual({
      canonical: `${ORIGIN}/ar/about/`,
      languages: {
        en: `${ORIGIN}/en/about/`,
        ar: `${ORIGIN}/ar/about/`,
        "x-default": `${ORIGIN}/en/about/`,
      },
    });
  });

  it("are reciprocal: every page in a set lists the same set", () => {
    const snapshot = sampleSnapshot();
    for (const locale of publishedLocales(snapshot)) {
      for (const page of routesFor(snapshot, locale)) {
        if (page.kind === "not-found") continue;
        const own = languageAlternates(snapshot, page, ORIGIN);
        for (const [lang, url] of Object.entries(own)) {
          if (lang === "x-default") continue;
          const other = routesFor(snapshot, lang as "en" | "ar").find(
            (candidate) =>
              `${ORIGIN}/${candidate.locale}/${candidate.path.map((p) => `${p}/`).join("")}` ===
              url,
          );
          expect(other, url).toBeDefined();
          if (other) expect(languageAlternates(snapshot, other, ORIGIN)).toEqual(own);
        }
      }
    }
  });

  it("omit a language that doesn't publish the page, and unpublished languages", () => {
    const snapshot = sampleSnapshot();
    expect(metadata(snapshot, route(snapshot, "en", ["offers"])).alternates?.languages).toEqual({
      en: `${ORIGIN}/en/offers/`,
      "x-default": `${ORIGIN}/en/offers/`,
    });
    const englishOnly = editedSnapshot((design) => {
      design.site.locales.ar.reviewed = false;
    });
    expect(
      metadata(englishOnly, route(englishOnly, "en", ["about"])).alternates?.languages,
    ).toEqual({
      en: `${ORIGIN}/en/about/`,
      "x-default": `${ORIGIN}/en/about/`,
    });
    // An Arabic-default site: x-default follows the default language.
    const arabicDefault = editedSnapshot((design) => {
      design.site.locales.default = "ar";
    });
    expect(
      metadata(arabicDefault, route(arabicDefault, "en", [])).alternates?.languages?.["x-default"],
    ).toBe(`${ORIGIN}/ar/`);
  });

  it("are left out without a production host, rather than written as relative URLs", () => {
    const demo = editedSnapshot((design) => {
      design.site.domains = { production: [], canonical: null };
    });
    expect(siteOrigin(demo)).toBeNull();
    const home = metadata(demo, route(demo, "en", []));
    expect(home.alternates).toBeUndefined();
    expect(home.metadataBase).toBeUndefined();
    expect(home.openGraph).not.toHaveProperty("images");
    expect(home.openGraph).not.toHaveProperty("url");
    expect(sitemapEntries(demo)).toEqual([]);
    expect(robotsFile(demo)).toEqual({ rules: { userAgent: "*", allow: "/" } });
  });
});

describe("titles, descriptions and Open Graph", () => {
  it("use the page's SEO text in its own language", () => {
    const snapshot = sampleSnapshot();
    const home = metadata(snapshot, route(snapshot, "ar", []));
    expect(home.title).toBe("برايت كلين · تنظيف المنازل والمكاتب في دبي");
    expect(home.description).toBe(
      "عمّال تنظيف مدرّبون للمنازل والمكاتب في دبي. أسعار واضحة وردود سريعة عبر واتساب.",
    );
    expect(home.openGraph).toMatchObject({
      type: "website",
      siteName: "برايت كلين",
      url: `${ORIGIN}/ar/`,
      locale: "ar_AE",
      alternateLocale: ["en_AE"],
      images: [
        { url: `${ORIGIN}/_img/abc/og-500-500.jpg`, width: 1200, height: 630, alt: "Bright Clean" },
      ],
    });
    expect(home.other).toEqual({ release: "r-2026-10-06" });
  });

  it("name a service page after the service, described by the service", () => {
    const snapshot = sampleSnapshot();
    const service = route(snapshot, "en", ["services", "c1a2b3c4-d5e6-4f70-8a1b-2c3d4e5f6a70"]);
    expect(pageText(snapshot, service, { title: "" })).toEqual({
      title: "Deep cleaning · Bright Clean",
      description: "Every room, top to bottom, with our own equipment.",
    });
  });

  it("keep the not-found page out of search, without canonical or alternates", () => {
    const snapshot = sampleSnapshot();
    const notFound = metadata(snapshot, route(snapshot, "ar", ["404"]));
    expect(notFound).toEqual({
      title: "Page not found · برايت كلين",
      robots: { index: false },
      other: { release: "r-2026-10-06" },
    });
  });
});

describe("sitemap and robots", () => {
  it("list every page and service page of every language once, with its alternates", () => {
    const snapshot = sampleSnapshot();
    const entries = sitemapEntries(snapshot);
    expect(entries).toHaveLength(12 + 10 - 2);
    expect(entries.every((entry) => entry.url.startsWith(`${ORIGIN}/`))).toBe(true);
    expect(entries.some((entry) => entry.url.includes("/404/"))).toBe(false);
    expect(entries.find((entry) => entry.url === `${ORIGIN}/ar/services/`)).toEqual({
      url: `${ORIGIN}/ar/services/`,
      alternates: {
        languages: {
          en: `${ORIGIN}/en/services/`,
          ar: `${ORIGIN}/ar/services/`,
          "x-default": `${ORIGIN}/en/services/`,
        },
      },
    });
  });

  it("allow crawling and name the sitemap", () => {
    expect(robotsFile(sampleSnapshot())).toEqual({
      rules: { userAgent: "*", allow: "/" },
      sitemap: `${ORIGIN}/sitemap.xml`,
    });
  });
});

describe("titleWithSiteName (P1-19)", () => {
  it("adds the business name once, and leaves titles that already name it", () => {
    expect(titleWithSiteName("Home and office cleaning", "Palm Cleaning")).toBe(
      "Home and office cleaning · Palm Cleaning",
    );
    expect(titleWithSiteName("Al Ahillah · Mobile apps", "Al Ahillah")).toBe(
      "Al Ahillah · Mobile apps",
    );
    expect(titleWithSiteName("تنظيف المنازل", "بالم للتنظيف")).toBe("تنظيف المنازل · بالم للتنظيف");
    expect(titleWithSiteName("Anything", "")).toBe("Anything");
  });
});
