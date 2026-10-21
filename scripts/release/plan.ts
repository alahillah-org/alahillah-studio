// What a release will do, decided from the design's site.json before anything is built (plan
// §18.3, §19): which hostnames get which pointer, whether forms are on and with which Turnstile
// site key, what publish mirrors into the database, and the checks that stop a publish.
//
//   node scripts/release/plan.ts --site-dir sites/<slug> --kind demo|production \
//        --target dev|production --out plan.json
//
// Environment: DEMO_FORMS_ENABLED=true turns forms on for dev-account releases (off until the
// precondition in docs/runbooks/workers.md section 3.1 step 0 is recorded).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { siteFile, type SiteFile } from "@alahillah/engine";
import { MODULES, type ModuleKey } from "@alahillah/modules";
import { z } from "zod";
import { assertSiteSlug, RESERVED_PREFIX } from "./changed-sites.ts";
import { target as targetOf, type Target } from "./targets.ts";

export type Kind = "demo" | "production";

export type PointerPlan =
  | { host: string; type: "site"; mode: "demo" | "live" }
  | { host: string; type: "redirect"; to: string };

export type ReleasePlan = {
  slug: string;
  kind: Kind;
  target: Target["name"];
  defaultLocale: "en" | "ar";
  /** Every pointer to write; the site pointers first, so redirects never point at nothing. */
  pointers: PointerPlan[];
  /** The host the release is checked on (served bytes, screenshots). */
  checkHost: string;
  forms: { apiUrl: string; siteKey: string } | null;
  /** What publish mirrors into `sites` (production only). */
  settings: {
    hostnames: string[];
    modules: SiteFile["modules"];
    turnstileGroup: string | null;
    /** The visitor's confirmation email (P1-13), and the business address replies go to. */
    notifications: { visitorConfirmation: boolean; replyTo: string | null };
  } | null;
  /** Reasons the release must not go ahead. Empty when it may. */
  problems: string[];
};

const siteKeysSchema = z.record(
  z.string(),
  z
    .string()
    .regex(/^0x[A-Za-z0-9_-]{22}$/)
    .nullable(),
);
export type SiteKeys = z.infer<typeof siteKeysSchema>;

export function readSiteKeys(): SiteKeys {
  return siteKeysSchema.parse(
    JSON.parse(readFileSync(new URL("./turnstile-site-keys.json", import.meta.url), "utf8")),
  );
}

/** Does any enabled module take a form (contact, quote, booking, enquiry, order)? */
export function hasForms(modules: SiteFile["modules"]): boolean {
  return Object.entries(modules).some(
    ([key, value]) => value.enabled && (MODULES[key as ModuleKey]?.forms.length ?? 0) > 0,
  );
}

export function demoHost(slug: string, t: Target): string {
  return `${assertSiteSlug(slug)}.${t.previewDomain}`;
}

/** The dev account's stand-in for a site's production domains (one level deep, P0-04). */
export function devLiveHost(slug: string, t: Target): string {
  return `${RESERVED_PREFIX}${assertSiteSlug(slug)}.${t.previewDomain}`;
}

/** The canonical domain serves the site; every other domain redirects to it. */
function domainPointers(domains: SiteFile["domains"], problems: string[]): PointerPlan[] {
  const hosts = domains.production;
  const canonical = domains.canonical ?? (hosts.length === 1 ? hosts[0] : undefined);
  if (hosts.length === 0) problems.push("site.json has no production domains");
  if (hosts.length > 1 && domains.canonical === null) {
    problems.push("site.json needs a canonical domain when it has more than one");
  }
  return canonical
    ? [
        { host: canonical, type: "site", mode: "live" },
        ...hosts
          .filter((host) => host !== canonical)
          .map((host): PointerPlan => ({ host, type: "redirect", to: canonical })),
      ]
    : [];
}

export function planRelease(args: {
  site: SiteFile;
  kind: Kind;
  target: Target;
  siteKeys: SiteKeys;
  devFormsEnabled: boolean;
}): ReleasePlan {
  const { site, kind, target: t, siteKeys } = args;
  const problems: string[] = [];
  const formsWanted = hasForms(site.modules);
  let pointers: PointerPlan[];
  let forms: ReleasePlan["forms"] = null;
  let turnstileGroup: string | null = site.domains.turnstileGroup ?? null;

  if (t.name === "dev") {
    // Every dev-account host is under the preview domain, covered by the preview widget, except
    // a site's own domains when site.json opts in (ADR-0020); live-<slug> stays the check host.
    const host = kind === "demo" ? demoHost(site.slug, t) : devLiveHost(site.slug, t);
    pointers = [{ host, type: "site", mode: kind === "demo" ? "demo" : "live" }];
    if (kind === "production" && site.domains.servedFromDev === true) {
      pointers = [...pointers, ...domainPointers(site.domains, problems)];
    }
    turnstileGroup = "preview";
    const previewKey = siteKeys["preview"] ?? null;
    if (formsWanted && args.devFormsEnabled) {
      if (previewKey === null)
        problems.push("DEMO_FORMS_ENABLED is on but the preview site key is not recorded");
      else forms = { apiUrl: t.formsApiUrl, siteKey: previewKey };
    }
  } else {
    if (kind === "demo") throw new Error("demos run in the dev account only (ADR-0012)");
    pointers = domainPointers(site.domains, problems);
    if (formsWanted) {
      if (turnstileGroup === null) {
        problems.push(
          "forms are on but site.json has no domains.turnstileGroup (runbook workers.md 3.3)",
        );
      } else {
        const key = siteKeys[turnstileGroup] ?? null;
        if (key === null)
          problems.push(`no Turnstile site key recorded for group ${turnstileGroup}`);
        else forms = { apiUrl: t.formsApiUrl, siteKey: key };
      }
    }
  }

  if (kind === "production") {
    // Plan §18.3: Arabic is published only when complete and reviewed, and a publish needs it.
    if (site.locales.ar.status !== "ready" || !site.locales.ar.reviewed) {
      problems.push("Arabic is not marked ready and reviewed in site.json (plan §18.3)");
    }
    if (site.companyId === null) problems.push("site.json has no companyId");
    if (site.status !== "approved" && site.status !== "live") {
      problems.push(`site.json status is "${site.status}"; publish needs "approved" or "live"`);
    }
    // A visitor's confirmation must have somewhere for the reply to go (plan §21).
    if (site.notifications?.visitorConfirmation === true && site.profile.email === undefined) {
      problems.push(
        "notifications.visitorConfirmation is on but site.json has no profile.email to reply to",
      );
    }
  }

  const siteHosts = pointers.map((p) => p.host);
  const checkHost = pointers.find((p) => p.type === "site")?.host ?? "";
  return {
    slug: site.slug,
    kind,
    target: t.name,
    defaultLocale: site.locales.default,
    pointers,
    checkHost,
    forms,
    settings:
      kind === "production"
        ? {
            hostnames: siteHosts,
            modules: site.modules,
            turnstileGroup,
            notifications: {
              visitorConfirmation: site.notifications?.visitorConfirmation ?? false,
              replyTo: site.profile.email ?? null,
            },
          }
        : null,
    problems,
  };
}

function main(argv: string[]) {
  const { values } = parseArgs({
    args: argv,
    options: {
      "site-dir": { type: "string" },
      kind: { type: "string" },
      target: { type: "string" },
      out: { type: "string" },
    },
    strict: true,
  });
  if (!values["site-dir"] || !values.out) throw new Error("--site-dir and --out are required");
  const kind = z.enum(["demo", "production"]).parse(values.kind);
  const site = siteFile.parse(
    JSON.parse(readFileSync(join(values["site-dir"], "site.json"), "utf8")),
  );
  const plan = planRelease({
    site,
    kind,
    target: targetOf(values.target),
    siteKeys: readSiteKeys(),
    devFormsEnabled: process.env.DEMO_FORMS_ENABLED === "true",
  });
  writeFileSync(values.out, `${JSON.stringify(plan, null, 2)}\n`);
  console.log(JSON.stringify(plan));
  if (plan.problems.length > 0) {
    for (const problem of plan.problems) console.error(`::error::${problem}`);
    process.exit(1);
  }
}

if (import.meta.main) {
  try {
    main(process.argv.slice(2));
  } catch (error: unknown) {
    console.error(`::error::${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
