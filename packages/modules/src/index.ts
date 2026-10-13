// @alahillah/modules: module registry (plan §17) and website type presets (plan §4).
// Each module is defined once; the studio, renderer, api Worker and portal read the same registry.
// Section components and form schemas arrive with P1-06 / P1-05: a module refers to them by name.

export type ModuleKey =
  "display" | "services" | "quotes" | "booking" | "catalog" | "enquiries" | "orders";

export type Messages = { en: Record<string, string>; ar: Record<string, string> };

export type ModuleDefinition<Status extends string = string> = {
  key: ModuleKey;
  /** Modules that must also be enabled. */
  requires: readonly ModuleKey[];
  /** Always enabled; cannot be turned off (Business Display). */
  alwaysOn?: boolean;
  /** Section types this module adds to the studio palette (implemented in @alahillah/sections). */
  sections: readonly string[];
  /** Form keys handled by the api Worker (schemas in P1-05). */
  forms: readonly string[];
  /** Request statuses and allowed transitions (plan §20.4), for modules that create requests. */
  statuses: readonly Status[];
  transitions: Partial<Record<Status, readonly Status[]>>;
  portalTabs: readonly string[];
  /** The phase from which the module is offered (plan §4). */
  availableFrom: 1 | 2 | 3;
  messages: Messages;
};

/** Identity helper that checks a definition against the type and its own transitions. */
export function defineModule<Status extends string>(
  definition: ModuleDefinition<Status>,
): ModuleDefinition<Status> {
  for (const [from, targets] of Object.entries(definition.transitions) as [Status, Status[]][]) {
    for (const status of [from, ...targets]) {
      if (!definition.statuses.includes(status)) {
        throw new Error(`Module ${definition.key}: transition uses unknown status "${status}"`);
      }
    }
  }
  if (definition.requires.includes(definition.key)) {
    throw new Error(`Module ${definition.key} cannot require itself`);
  }
  return definition;
}

const REQUEST = ["new", "contacted", "completed", "cancelled"] as const;
const requestTransitions = {
  new: ["contacted", "cancelled"],
  contacted: ["completed", "cancelled"],
} as const;

export const MODULES: Readonly<Record<ModuleKey, ModuleDefinition>> = {
  display: defineModule({
    key: "display",
    requires: [],
    alwaysOn: true,
    // Section types in @alahillah/sections (P1-06).
    sections: [
      "Header",
      "Hero",
      "About",
      "Gallery",
      "Testimonials",
      "TrustStrip",
      "FAQ",
      "HoursContactMap",
      "ContactForm",
      "CTABand",
      "Footer",
    ],
    forms: ["contact"],
    statuses: REQUEST,
    transitions: requestTransitions,
    portalTabs: ["requests", "business-info"],
    availableFrom: 1,
    messages: { en: { name: "Business Display" }, ar: { name: "عرض النشاط التجاري" } },
  }),
  services: defineModule({
    key: "services",
    requires: ["display"],
    sections: ["ServicesGrid", "ServiceDetail"],
    forms: [],
    statuses: [],
    transitions: {},
    portalTabs: ["services"],
    availableFrom: 1,
    messages: { en: { name: "Services" }, ar: { name: "الخدمات" } },
  }),
  quotes: defineModule({
    key: "quotes",
    requires: ["services"],
    sections: ["QuoteForm"],
    forms: ["quote"],
    statuses: REQUEST,
    transitions: requestTransitions,
    portalTabs: ["requests"],
    availableFrom: 1,
    messages: { en: { name: "Quote Requests" }, ar: { name: "طلبات عروض الأسعار" } },
  }),
  booking: defineModule({
    key: "booking",
    requires: ["services"],
    sections: ["BookingForm", "BookingCta"],
    forms: ["booking"],
    statuses: ["new", "contacted", "confirmed", "completed", "cancelled"],
    transitions: {
      new: ["contacted", "cancelled"],
      contacted: ["confirmed", "cancelled"],
      confirmed: ["completed", "cancelled"],
    },
    portalTabs: ["requests"],
    availableFrom: 2,
    messages: { en: { name: "Booking Requests" }, ar: { name: "طلبات الحجز" } },
  }),
  catalog: defineModule({
    key: "catalog",
    requires: ["display"],
    sections: ["ProductGrid", "ProductDetail", "ProductSearch"],
    forms: [],
    statuses: [],
    transitions: {},
    portalTabs: ["products"],
    availableFrom: 2,
    messages: { en: { name: "Product Catalog" }, ar: { name: "كتالوج المنتجات" } },
  }),
  enquiries: defineModule({
    key: "enquiries",
    requires: ["catalog"],
    sections: ["EnquiryForm"],
    forms: ["enquiry"],
    statuses: REQUEST,
    transitions: requestTransitions,
    portalTabs: ["requests"],
    availableFrom: 2,
    messages: { en: { name: "Product Enquiries" }, ar: { name: "استفسارات المنتجات" } },
  }),
  orders: defineModule({
    key: "orders",
    requires: ["catalog"],
    sections: ["Cart", "OrderForm"],
    forms: ["order"],
    statuses: ["new", "confirmed", "ready", "completed", "cancelled"],
    transitions: {
      new: ["confirmed", "cancelled"],
      confirmed: ["ready", "cancelled"],
      ready: ["completed", "cancelled"],
    },
    portalTabs: ["requests"],
    availableFrom: 3,
    messages: { en: { name: "Order Requests" }, ar: { name: "طلبات الشراء" } },
  }),
};

export const MODULE_KEYS = Object.keys(MODULES) as ModuleKey[];

export function isModuleKey(key: string): key is ModuleKey {
  return (MODULE_KEYS as string[]).includes(key);
}

/** Website types are preset module lists (plan §4). Developers may add or remove modules. */
export const WEBSITE_TYPES = {
  "business-display": {
    modules: ["display"],
    availableFrom: 1,
    name: { en: "Business Display", ar: "عرض النشاط التجاري" },
  },
  services: {
    modules: ["display", "services", "quotes"],
    availableFrom: 1,
    name: { en: "Services", ar: "الخدمات" },
  },
  "booking-request": {
    modules: ["display", "services", "booking"],
    availableFrom: 2,
    name: { en: "Booking Request", ar: "طلب حجز" },
  },
  "product-catalog": {
    modules: ["display", "catalog", "enquiries"],
    availableFrom: 2,
    name: { en: "Product Catalog", ar: "كتالوج المنتجات" },
  },
  "order-request": {
    modules: ["display", "catalog", "orders"],
    availableFrom: 3,
    name: { en: "Order Request", ar: "طلب شراء" },
  },
} as const satisfies Record<
  string,
  { modules: readonly ModuleKey[]; availableFrom: 1 | 2 | 3; name: { en: string; ar: string } }
>;
export type WebsiteType = keyof typeof WEBSITE_TYPES;

export type ModuleIssue =
  | { kind: "unknown-module"; module: string }
  | { kind: "missing-dependency"; module: ModuleKey; requires: ModuleKey }
  | { kind: "always-on-disabled"; module: ModuleKey };

/**
 * Checks a site's module switches: unknown keys, an always-on module turned off, and every
 * enabled module's dependencies (transitively, through `requires`). Empty means valid.
 */
export function validateModules(enabled: Record<string, { enabled: boolean }>): ModuleIssue[] {
  const issues: ModuleIssue[] = [];
  const on = new Set<ModuleKey>();
  for (const [key, value] of Object.entries(enabled)) {
    if (!isModuleKey(key)) issues.push({ kind: "unknown-module", module: key });
    else if (value.enabled) on.add(key);
  }
  for (const key of MODULE_KEYS) {
    const definition = MODULES[key];
    if (definition.alwaysOn && enabled[key]?.enabled === false) {
      issues.push({ kind: "always-on-disabled", module: key });
    }
    if (definition.alwaysOn) on.add(key);
  }
  for (const key of on) {
    for (const requirement of MODULES[key].requires) {
      if (!on.has(requirement))
        issues.push({ kind: "missing-dependency", module: key, requires: requirement });
    }
  }
  return issues;
}

/** A readable sentence for each issue (for CLI and studio messages). */
export function describeModuleIssue(issue: ModuleIssue): string {
  switch (issue.kind) {
    case "unknown-module":
      return `unknown module "${issue.module}"`;
    case "missing-dependency":
      return `module "${issue.module}" requires "${issue.requires}"`;
    case "always-on-disabled":
      return `module "${issue.module}" is always on and cannot be disabled`;
  }
}

/** The module switches for a website type. */
export function modulesForWebsiteType(type: WebsiteType): Record<ModuleKey, { enabled: boolean }> {
  const selected = new Set<ModuleKey>(WEBSITE_TYPES[type].modules);
  return Object.fromEntries(
    MODULE_KEYS.map((key) => [key, { enabled: selected.has(key) }]),
  ) as Record<ModuleKey, { enabled: boolean }>;
}
