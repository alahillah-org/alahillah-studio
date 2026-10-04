import { describe, expect, it } from "vitest";
import {
  defineModule,
  describeModuleIssue,
  MODULE_KEYS,
  MODULES,
  modulesForWebsiteType,
  validateModules,
  WEBSITE_TYPES,
  type WebsiteType,
} from "./index";

describe("validateModules", () => {
  it("accepts every website type preset", () => {
    for (const type of Object.keys(WEBSITE_TYPES) as WebsiteType[]) {
      expect(validateModules(modulesForWebsiteType(type)), type).toEqual([]);
    }
  });

  it("enforces dependencies: booking requires services", () => {
    const issues = validateModules({ display: { enabled: true }, booking: { enabled: true } });
    expect(issues).toEqual([
      { kind: "missing-dependency", module: "booking", requires: "services" },
    ]);
    expect(describeModuleIssue(issues[0]!)).toBe('module "booking" requires "services"');
  });

  it("checks each enabled module's own dependencies (orders → catalog)", () => {
    expect(validateModules({ orders: { enabled: true } })).toContainEqual({
      kind: "missing-dependency",
      module: "orders",
      requires: "catalog",
    });
  });

  it("reports unknown modules", () => {
    expect(validateModules({ display: { enabled: true }, payments: { enabled: true } })).toEqual([
      { kind: "unknown-module", module: "payments" },
    ]);
  });

  it("keeps Business Display always on", () => {
    expect(validateModules({ display: { enabled: false } })).toEqual([
      { kind: "always-on-disabled", module: "display" },
    ]);
    // Leaving it out is fine: it is on anyway.
    expect(validateModules({ services: { enabled: true } })).toEqual([]);
  });

  it("ignores a disabled module's dependencies (disabling is not uninstalling)", () => {
    expect(validateModules({ booking: { enabled: false } })).toEqual([]);
  });
});

describe("the registry", () => {
  it("has a definition for every key, with English and Arabic names", () => {
    for (const key of MODULE_KEYS) {
      expect(MODULES[key].key).toBe(key);
      expect(MODULES[key].messages.en["name"]).toBeTruthy();
      expect(MODULES[key].messages.ar["name"]).toMatch(/[؀-ۿ]/);
    }
  });

  it("has the same message keys in English and Arabic", () => {
    for (const key of MODULE_KEYS) {
      const { en, ar } = MODULES[key].messages;
      expect(Object.keys(ar).sort(), key).toEqual(Object.keys(en).sort());
    }
  });

  it("only requires modules that exist", () => {
    for (const key of MODULE_KEYS) {
      for (const requirement of MODULES[key].requires) expect(MODULE_KEYS).toContain(requirement);
    }
  });

  it("refuses a definition whose transitions use an unknown status, or that requires itself", () => {
    const base = {
      key: "quotes" as const,
      sections: [],
      forms: [],
      portalTabs: [],
      availableFrom: 1 as const,
      messages: { en: {}, ar: {} },
    };
    expect(() =>
      defineModule({ ...base, requires: [], statuses: ["new"], transitions: { new: ["done"] } }),
    ).toThrow('unknown status "done"');
    expect(() =>
      defineModule({ ...base, requires: ["quotes"], statuses: [], transitions: {} }),
    ).toThrow("cannot require itself");
  });

  it("offers each website type no earlier than its modules", () => {
    for (const type of Object.values(WEBSITE_TYPES)) {
      for (const key of type.modules)
        expect(MODULES[key].availableFrom).toBeLessThanOrEqual(type.availableFrom);
    }
  });
});
