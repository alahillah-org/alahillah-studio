// Al Ahillah's own site (P1-18): sites/alahillah loads through the full pipeline with the real
// section registry and passes the studio's Checks panel with both languages ready. It is built from
// the same sections and variants as any customer site: nothing in the code knows about it.
import { checkDesign, type SiteFile } from "@alahillah/engine";
import { loadSite } from "@alahillah/engine/node";
import { MODULE_KEYS, MODULES } from "@alahillah/modules";
import { readdirSync, readFileSync } from "node:fs";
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

  // Demo hosts expire after 14 days (plan §19.3), so the live site links to none of them.
  it("shows only the company's own photos and links to no demo host", () => {
    const json = JSON.stringify(pages);
    const photoIds = json.match(/"photoId":"[^"]*"/g) ?? [];
    expect(photoIds.length).toBeGreaterThan(0);
    // Real screenshots, uploaded as company photos: no template placeholder is left.
    for (const id of photoIds) expect(id).not.toContain("placeholder:");
    expect(json).not.toContain("a-hillah.com");
  });
});

// ADR-0020: serving a site's own domains from the dev account is an exception for Al Ahillah's
// own site only; a customer site needs the launch gate.
it("lets no site but sites/alahillah opt into servedFromDev", () => {
  const sitesDir = path.resolve(SITE, "..");
  const optedIn = readdirSync(sitesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .filter((entry) => {
      const file = path.join(sitesDir, entry.name, "site.json");
      const json = JSON.parse(readFileSync(file, "utf8")) as {
        domains?: { servedFromDev?: boolean };
      };
      return json.domains?.servedFromDev === true;
    })
    .map((entry) => entry.name);
  expect(optedIn).toEqual(["alahillah"]);
});
