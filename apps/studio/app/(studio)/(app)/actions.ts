"use server";

// Studio server actions (P1-07). Each is a public POST endpoint, so each one first checks the
// caller's token (requireStaff: aal2 + agency staff) and validates its input; file paths only come
// from designDir(). Errors come back as values, so the form can show them.
import "server-only";
import {
  DesignError,
  loadSite,
  loadTemplate,
  writeSite,
  writeTemplate,
  type SiteFile,
} from "@alahillah/engine/node";
import { LOCALES } from "@alahillah/i18n";
import { modulesForWebsiteType, WEBSITE_TYPES, type WebsiteType } from "@alahillah/modules";
import { sectionRegistry } from "@alahillah/sections";
import { z } from "zod";
import { NotStaffError, requireStaff } from "../../../lib/server/auth";
import { currentCommit } from "../../../lib/server/commit";
import type { DiffLine } from "../../../lib/server/diff";
import { changeHints } from "../../../lib/server/git";
import { readLibrary, type LibraryEntry } from "../../../lib/server/library";
import {
  assertNoSymlinks,
  createDesignFolder,
  designDir,
  isDesignName,
  repoRoot,
  UnsafePathError,
} from "../../../lib/server/paths";
import {
  canSaveAsTemplate,
  prepareTemplate,
  type CustomerDataFinding,
} from "../../../lib/server/save-template";
import { StepError } from "../../../lib/server/steps";
import { siteFolders, supabaseStore } from "../../../lib/server/stores";
import { createSiteFromTemplate } from "../../../lib/server/use-template";

export type Result<T> = { ok: true; data: T } | { ok: false; error: string; problems?: string[] };

async function attempt<T>(work: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    if (error instanceof DesignError)
      return { ok: false, error: "The design is not valid.", problems: [...error.problems] };
    if (
      error instanceof NotStaffError ||
      error instanceof UnsafePathError ||
      error instanceof StepError
    ) {
      return { ok: false, error: error.message };
    }
    if (error instanceof z.ZodError) {
      return {
        ok: false,
        error: "Check the form.",
        problems: error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
      };
    }
    // Details (file paths, database messages) stay in the studio's terminal.
    console.error("studio action failed", error);
    return { ok: false, error: "Something went wrong. The studio's terminal shows the details." };
  }
}

const name = z
  .string()
  .refine(isDesignName, "lower-case letters, digits and single hyphens, at most 63 characters");
const text = (max: number) => z.string().trim().min(1).max(max);

// ------------------------------------------------------------------------------------- library

export type LibraryItem = LibraryEntry & {
  company: { name: { en?: string; ar?: string }; status: string } | null;
  live: boolean;
};

export async function libraryAction(token: string): Promise<Result<LibraryItem[]>> {
  return attempt(async () => {
    const { client } = await requireStaff(token);
    const root = repoRoot();
    const entries = readLibrary(root, sectionRegistry, await changeHints(root));
    const [companies, sites] = await Promise.all([
      client.from("companies").select("id, name, status"),
      client.from("sites").select("slug, mode, live_release_id"),
    ]);
    if (companies.error) throw new Error(companies.error.message);
    if (sites.error) throw new Error(sites.error.message);
    const byId = new Map(companies.data.map((row) => [row.id, row]));
    const bySlug = new Map(sites.data.map((row) => [row.slug, row]));
    return entries.map((entry) => {
      const company = entry.companyId ? byId.get(entry.companyId) : undefined;
      const site = entry.kind === "sites" ? bySlug.get(entry.name) : undefined;
      return {
        ...entry,
        company: company
          ? { name: company.name as { en?: string; ar?: string }, status: company.status }
          : null,
        live: canSaveAsTemplate(site ?? null),
      };
    });
  });
}

// --------------------------------------------------------------------------------- use template

const useTemplateInput = z.strictObject({
  template: name,
  slug: name,
  nameEn: text(200),
  nameAr: text(200),
  websiteType: z.enum(Object.keys(WEBSITE_TYPES) as [WebsiteType, ...WebsiteType[]]),
  defaultLocale: z.enum(LOCALES),
  phone: z
    .string()
    .trim()
    .regex(/^(\+[0-9][0-9 ]{6,19})?$/, "+ and digits, e.g. +971 4 123 4567"),
  whatsapp: z
    .string()
    .trim()
    .regex(/^(\+[0-9][0-9 ]{6,19})?$/, "+ and digits, e.g. +971 50 123 4567"),
  email: z.union([z.literal(""), z.email()]),
});
export type UseTemplateForm = z.input<typeof useTemplateInput>;

export async function createSiteAction(
  token: string,
  form: UseTemplateForm,
): Promise<Result<{ slug: string }>> {
  return attempt(async () => {
    const { client } = await requireStaff(token);
    const input = useTemplateInput.parse(form);
    const root = repoRoot();
    const loaded = loadTemplate(designDir(root, "templates", input.template), { sectionRegistry });
    await createSiteFromTemplate(
      {
        slug: input.slug,
        name: { en: input.nameEn, ar: input.nameAr },
        defaultLocale: input.defaultLocale,
        ...(input.phone ? { phone: input.phone } : {}),
        ...(input.whatsapp ? { whatsapp: input.whatsapp } : {}),
        ...(input.email ? { email: input.email } : {}),
        modules: modulesForWebsiteType(input.websiteType),
        template: {
          name: input.template,
          file: loaded.template,
          pages: loaded.pages,
          seed: loaded.catalogSeed,
        },
        commit: await currentCommit(root),
      },
      {
        store: supabaseStore(client),
        folders: siteFolders(root, sectionRegistry),
        registry: sectionRegistry,
      },
    );
    return { slug: input.slug };
  });
}

// ----------------------------------------------------------------------------- save as template

const saveTemplateInput = z.strictObject({
  site: name,
  template: name,
  category: name,
  titleEn: text(200),
  titleAr: text(200),
  descriptionEn: text(500),
  descriptionAr: text(500),
});
export type SaveTemplateForm = z.input<typeof saveTemplateInput>;
export type TemplatePreview = {
  files: { file: string; diff: DiffLine[] }[];
  findings: CustomerDataFinding[];
};

async function prepared(token: string, form: SaveTemplateForm) {
  const { client } = await requireStaff(token);
  const input = saveTemplateInput.parse(form);
  const root = repoRoot();
  const site = await client
    .from("sites")
    .select("company_id, mode, live_release_id")
    .eq("slug", input.site)
    .maybeSingle();
  if (site.error) throw new Error(site.error.message);
  if (!canSaveAsTemplate(site.data)) {
    throw new UnsafePathError(
      "Only a site with a published production release can become a template.",
    );
  }
  const loaded = loadSite(designDir(root, "sites", input.site), { sectionRegistry });
  // The folder must be the database's site: the catalog and the checks use its company.
  if (!site.data || loaded.site.companyId !== site.data.company_id) {
    throw new UnsafePathError(
      "sites/" + input.site + " belongs to another company than its database row.",
    );
  }
  const services = await client
    .from("services")
    .select("name, price_label, featured, sort, service_categories(name)")
    .eq("company_id", site.data?.company_id ?? "")
    .is("deleted_at", null)
    .order("sort");
  if (services.error) throw new Error(services.error.message);
  const catalog = services.data.map((row) => ({
    name: row.name as { en?: string; ar?: string },
    priceLabel: (row.price_label as { en?: string; ar?: string } | null) ?? null,
    categoryName:
      (row.service_categories?.name as { en?: string; ar?: string } | undefined) ?? null,
    featured: row.featured,
    sort: row.sort,
  }));
  const target = designDir(root, "templates", input.template);
  const result = prepareTemplate(
    loaded,
    catalog,
    {
      template: input.template,
      category: input.category,
      title: { en: input.titleEn, ar: input.titleAr },
      description: { en: input.descriptionEn, ar: input.descriptionAr },
    },
    sectionRegistry,
  );
  return { root, input, target, result };
}

export async function previewTemplateAction(
  token: string,
  form: SaveTemplateForm,
): Promise<Result<TemplatePreview>> {
  return attempt(async () => {
    const { result } = await prepared(token, form);
    return { files: result.files, findings: result.findings };
  });
}

export async function saveTemplateAction(
  token: string,
  form: SaveTemplateForm,
): Promise<Result<{ template: string }>> {
  return attempt(async () => {
    const { root, input, result } = await prepared(token, form);
    // Customer details left in the text must be removed from the site first (plan §14.2).
    if (result.findings.length > 0) {
      throw new UnsafePathError(
        `The template would still contain customer details (${result.findings.length}). Remove them from the site's text first.`,
      );
    }
    await createDesignFolder(root, "templates", input.template, async (temp) => {
      await writeTemplate(temp, result.doc, { sectionRegistry });
    });
    return { template: input.template };
  });
}

// -------------------------------------------------------------------------------- site settings

export type SiteSettings = { site: SiteFile; owners: number };

export async function loadSettingsAction(
  token: string,
  slug: string,
): Promise<Result<SiteSettings>> {
  return attempt(async () => {
    const { client } = await requireStaff(token);
    const { site } = loadSite(designDir(repoRoot(), "sites", slug), { sectionRegistry });
    // Request notifications go to the company's owner accounts (P1-05); owners are managed in the
    // portal. Their addresses live in auth, out of reach of the staff session: show how many.
    const owners = site.companyId
      ? await client
          .from("memberships")
          .select("user_id", { count: "exact", head: true })
          .eq("company_id", site.companyId)
          .eq("role", "owner")
      : null;
    if (owners?.error) throw new Error(owners.error.message);
    return { site, owners: owners?.count ?? 0 };
  });
}

export async function saveSettingsAction(
  token: string,
  slug: string,
  site: unknown,
): Promise<Result<{ written: string[] }>> {
  return attempt(async () => {
    await requireStaff(token);
    if (!isDesignName(slug)) throw new UnsafePathError("Not a valid site.");
    const dir = designDir(repoRoot(), "sites", slug);
    assertNoSymlinks(dir);
    const { site: current, pages, upgrades } = loadSite(dir, { sectionRegistry });
    // site.json in a newer file format than its pages would be inconsistent: upgrade explicitly.
    if (upgrades.some((step) => step.step === "file-format")) {
      throw new UnsafePathError(
        "This site's files use an older format. Upgrade the site before editing its settings.",
      );
    }
    // Settings never change the site's identity, status or page list: those come from the file.
    const next = {
      ...(site as Record<string, unknown>),
      slug: current.slug,
      companyId: current.companyId,
      status: current.status,
      provenance: current.provenance,
      pages: current.pages,
      schemaVersion: current.schemaVersion,
    };
    const { written } = await writeSite(
      dir,
      { site: next as SiteFile, pages },
      { sectionRegistry, siteJsonOnly: true },
    );
    return { written };
  });
}
