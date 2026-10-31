import { siteFile, type SiteFile } from "@alahillah/engine";
import { describe, expect, it } from "vitest";
import { planRelease, type SiteKeys } from "./plan.ts";
import { TARGETS } from "./targets.ts";

const KEY = "0x4AAAAAAAAAAAAAAAAAAAAA";
const keys: SiteKeys = { preview: KEY, prod_01: "0x4BBBBBBBBBBBBBBBBBBBBB" };

function site(
  change: Partial<SiteFile> = {},
  domains: Partial<SiteFile["domains"]> = {},
): SiteFile {
  return siteFile.parse({
    schemaVersion: 1,
    slug: "palm-grooming",
    companyId: "11111111-1111-4111-8111-111111111111",
    status: "approved",
    provenance: { template: null, commit: null },
    profile: { name: { en: "Palm", ar: "بالم" } },
    theme: {
      tokenSchemaVersion: 1,
      preset: "fresh-blue",
      values: {
        primary: "#173B57",
        accent: "#D5A021",
        fontPair: "alexandria-noto-kufi",
        radius: "rounded",
      },
    },
    modules: { display: { enabled: true }, services: { enabled: true } },
    locales: { default: "ar", en: { status: "ready" }, ar: { status: "ready", reviewed: true } },
    domains: {
      production: ["www.palm.ae", "palm.ae"],
      canonical: "www.palm.ae",
      turnstileGroup: "prod_01",
      ...domains,
    },
    pages: ["home"],
    ...change,
  });
}

describe("planRelease: demos", () => {
  it("serves a demo at <slug>.<preview domain> with forms off by default", () => {
    const plan = planRelease({
      site: site(),
      kind: "demo",
      target: TARGETS.dev,
      siteKeys: keys,
      devFormsEnabled: false,
    });
    expect(plan).toMatchObject({
      pointers: [{ host: "palm-grooming.a-hillah.com", type: "site", mode: "demo" }],
      checkHost: "palm-grooming.a-hillah.com",
      defaultLocale: "ar",
      forms: null,
      settings: null,
      problems: [],
    });
  });

  it("turns forms on with the preview key only when DEMO_FORMS_ENABLED is set", () => {
    const plan = planRelease({
      site: site(),
      kind: "demo",
      target: TARGETS.dev,
      siteKeys: keys,
      devFormsEnabled: true,
    });
    expect(plan.forms).toEqual({ apiUrl: TARGETS.dev.formsApiUrl, siteKey: KEY });
    const missing = planRelease({
      site: site(),
      kind: "demo",
      target: TARGETS.dev,
      siteKeys: { preview: null },
      devFormsEnabled: true,
    });
    expect(missing.problems).toEqual([
      "DEMO_FORMS_ENABLED is on but the preview site key is not recorded",
    ]);
  });

  it("does not require Arabic review, a company or an approved status for a demo", () => {
    const draft = site({
      status: "draft",
      companyId: null,
      locales: { default: "en", en: { status: "ready" }, ar: { status: "draft", reviewed: false } },
    });
    expect(
      planRelease({
        site: draft,
        kind: "demo",
        target: TARGETS.dev,
        siteKeys: keys,
        devFormsEnabled: false,
      }).problems,
    ).toEqual([]);
  });

  it("refuses demos in the production account", () => {
    expect(() =>
      planRelease({
        site: site(),
        kind: "demo",
        target: TARGETS.production,
        siteKeys: keys,
        devFormsEnabled: false,
      }),
    ).toThrow("dev account only");
  });
});

describe("planRelease: publish", () => {
  it("in the dev account, publishes to live-<slug> and mirrors the preview group", () => {
    const plan = planRelease({
      site: site(),
      kind: "production",
      target: TARGETS.dev,
      siteKeys: keys,
      devFormsEnabled: false,
    });
    expect(plan.pointers).toEqual([
      { host: "live-palm-grooming.a-hillah.com", type: "site", mode: "live" },
    ]);
    expect(plan.settings).toEqual({
      hostnames: ["live-palm-grooming.a-hillah.com"],
      modules: { display: { enabled: true }, services: { enabled: true } },
      turnstileGroup: "preview",
      notifications: { visitorConfirmation: false, replyTo: null },
    });
  });

  it("in the dev account, also points the site's own domains when site.json opts in (ADR-0020)", () => {
    const plan = planRelease({
      site: site({}, { servedFromDev: true }),
      kind: "production",
      target: TARGETS.dev,
      siteKeys: keys,
      devFormsEnabled: false,
    });
    expect(plan.pointers).toEqual([
      { host: "live-palm-grooming.a-hillah.com", type: "site", mode: "live" },
      { host: "www.palm.ae", type: "site", mode: "live" },
      { host: "palm.ae", type: "redirect", to: "www.palm.ae" },
    ]);
    expect(plan.checkHost).toBe("live-palm-grooming.a-hillah.com");
    expect(plan.settings?.hostnames).toEqual([
      "live-palm-grooming.a-hillah.com",
      "www.palm.ae",
      "palm.ae",
    ]);
    expect(plan.settings?.turnstileGroup).toBe("preview");
    expect(plan.problems).toEqual([]);
  });

  it("never points a site's own domains from a dev demo, even when site.json opts in", () => {
    const plan = planRelease({
      site: site({}, { servedFromDev: true }),
      kind: "demo",
      target: TARGETS.dev,
      siteKeys: keys,
      devFormsEnabled: false,
    });
    expect(plan.pointers).toEqual([
      { host: "palm-grooming.a-hillah.com", type: "site", mode: "demo" },
    ]);
  });

  it("stops a dev publish that opts in without a canonical domain", () => {
    const plan = planRelease({
      site: site({}, { servedFromDev: true, canonical: null }),
      kind: "production",
      target: TARGETS.dev,
      siteKeys: keys,
      devFormsEnabled: false,
    });
    expect(plan.problems).toContain("site.json needs a canonical domain when it has more than one");
  });

  it("mirrors the visitor's confirmation and the business address replies go to (P1-13)", () => {
    const plan = planRelease({
      site: site({
        profile: {
          name: { en: "Palm", ar: "بالم" },
          email: "hello@palm.ae",
          hours: [],
          location: {},
          social: {},
        },
        notifications: { visitorConfirmation: true },
      }),
      kind: "production",
      target: TARGETS.production,
      siteKeys: keys,
      devFormsEnabled: false,
    });
    expect(plan.settings?.notifications).toEqual({
      visitorConfirmation: true,
      replyTo: "hello@palm.ae",
    });
    expect(plan.problems).toEqual([]);
  });

  it("stops a publish that confirms to visitors without a business address to reply to", () => {
    const plan = planRelease({
      site: site({ notifications: { visitorConfirmation: true } }),
      kind: "production",
      target: TARGETS.production,
      siteKeys: keys,
      devFormsEnabled: false,
    });
    expect(plan.problems).toEqual([
      "notifications.visitorConfirmation is on but site.json has no profile.email to reply to",
    ]);
  });

  it("in production, points the canonical host at the site and redirects the others", () => {
    const plan = planRelease({
      site: site(),
      kind: "production",
      target: TARGETS.production,
      siteKeys: keys,
      devFormsEnabled: false,
    });
    expect(plan.pointers).toEqual([
      { host: "www.palm.ae", type: "site", mode: "live" },
      { host: "palm.ae", type: "redirect", to: "www.palm.ae" },
    ]);
    expect(plan.forms).toEqual({ apiUrl: "https://api.alahillah.com", siteKey: keys["prod_01"] });
    expect(plan.settings?.hostnames).toEqual(["www.palm.ae", "palm.ae"]);
    expect(plan.settings?.turnstileGroup).toBe("prod_01");
    expect(plan.problems).toEqual([]);
  });

  it("stops a publish when Arabic is not reviewed, the site isn't approved or has no company", () => {
    const plan = planRelease({
      site: site({
        status: "draft",
        companyId: null,
        locales: {
          default: "en",
          en: { status: "ready" },
          ar: { status: "ready", reviewed: false },
        },
      }),
      kind: "production",
      target: TARGETS.dev,
      siteKeys: keys,
      devFormsEnabled: false,
    });
    expect(plan.problems).toEqual([
      "Arabic is not marked ready and reviewed in site.json (plan §18.3)",
      "site.json has no companyId",
      'site.json status is "draft"; publish needs "approved" or "live"',
    ]);
  });

  it("stops a production publish without domains, a canonical host, a group or its site key", () => {
    const noDomains = planRelease({
      site: site({}, { production: [], canonical: null }),
      kind: "production",
      target: TARGETS.production,
      siteKeys: keys,
      devFormsEnabled: false,
    });
    expect(noDomains.problems).toContain("site.json has no production domains");
    const noCanonical = planRelease({
      site: site({}, { canonical: null }),
      kind: "production",
      target: TARGETS.production,
      siteKeys: keys,
      devFormsEnabled: false,
    });
    expect(noCanonical.problems).toContain(
      "site.json needs a canonical domain when it has more than one",
    );
    const noGroup = siteFile.parse({
      ...site(),
      domains: { production: ["www.palm.ae"], canonical: null },
    });
    expect(
      planRelease({
        site: noGroup,
        kind: "production",
        target: TARGETS.production,
        siteKeys: keys,
        devFormsEnabled: false,
      }).problems,
    ).toEqual([
      "forms are on but site.json has no domains.turnstileGroup (runbook workers.md 3.3)",
    ]);
    const unknownGroup = planRelease({
      site: site({}, { turnstileGroup: "prod_09" }),
      kind: "production",
      target: TARGETS.production,
      siteKeys: keys,
      devFormsEnabled: false,
    });
    expect(unknownGroup.problems).toEqual(["no Turnstile site key recorded for group prod_09"]);
  });
});
