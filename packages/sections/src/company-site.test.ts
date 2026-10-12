// Al Ahillah's own site (P1-18): sites/alahillah loads through the full pipeline with the real
// section registry and passes the studio's Checks panel with both languages ready. It is built from
// the same sections and variants as any customer site: nothing in the code knows about it.
import { checkDesign, type SiteFile } from "@alahillah/engine";
import { loadSite } from "@alahillah/engine/node";
import { MODULE_KEYS, MODULES } from "@alahillah/modules";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getSection, sectionRegistry } from "./registry.ts";

const SITE = path.resolve(import.meta.dirname, "../../../sites/alahillah");
const { site, pages } = loadSite(SITE, { sectionRegistry });

function enabledModules(modules: SiteFile["modules"]): Set<string> {
  return new Set(
    MODULE_KEYS.filter((key) => MODULES[key].alwaysOn === true || modules[key]?.enabled === true),
  );
}

describe("sites/alahillah (P1-18)", () => {
  it("passes the Checks panel with no findings, both languages ready", () => {
    const ready: SiteFile = {
      ...site,
      locales: { default: "en", en: { status: "ready" }, ar: { status: "ready", reviewed: true } },
    };
    const checks = checkDesign({
      site: ready,
      pages,
      registry: sectionRegistry,
      requiresModules: (type) => getSection(type)?.requiresModules ?? [],
      enabledModules: enabledModules(ready.modules),
      pinned: { first: "Header", last: "Footer" },
    });
    expect(checks).toEqual([]);
  });

  it("is a professional service on the Al Ahillah theme, with Arabic ready", () => {
    expect(site.slug).toBe("alahillah");
    expect(site.companyId).toMatch(/^[0-9a-f-]{36}$/);
    expect(site.profile.businessType).toBe("ProfessionalService");
    expect(site.theme.preset).toBe("alahillah");
    expect(site.theme.values.fontPair).toBe("cairo");
    expect(site.locales.en.status).toBe("ready");
    expect(site.locales.ar).toEqual({ status: "ready", reviewed: true });
  });

  it("has the planned pages, with the service page outside the menu", () => {
    expect(site.pages).toEqual([
      "home",
      "services",
      "service",
      "work",
      "how-we-work",
      "about",
      "contact",
    ]);
    const service = pages.find((page) => page.id === "service");
    expect(service?.nav).toEqual({});
  });

  it("shows only the company's own photos and links only to https demo hosts", () => {
    const json = JSON.stringify(pages);
    const photoIds = json.match(/"photoId":"[^"]*"/g) ?? [];
    expect(photoIds.length).toBeGreaterThan(0);
    // Real screenshots, uploaded as company photos: no template placeholder is left.
    for (const id of photoIds) expect(id).not.toContain("placeholder:");
    const urls = json.match(/"url":"[^"]*"/g) ?? [];
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) expect(url).toMatch(/^"url":"https:\/\/demo-[a-z]+\.a-hillah\.com\/"$/);
  });
});
