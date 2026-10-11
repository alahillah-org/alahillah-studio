// "Save as template" (plan §14.2, P1-07): only from a site with a published production release.
// prepareTemplate() builds everything in memory and a diff for the preview; writing happens only
// after the developer confirmed it (writeTemplate in a new folder, never overwriting).
import {
  canonicalJson,
  catalogSeedFromRows,
  customerPhotoIds,
  templateFromSite,
  type CatalogRow,
  type NewTemplateInput,
  type PageFile,
  type SectionRegistry,
  type SiteFile,
  type TemplateDocument,
} from "@alahillah/engine/node";
import { lineDiff, type DiffLine } from "./diff.ts";

export type PreparedTemplate = {
  doc: TemplateDocument;
  /** Per file: site file → template file. */
  files: { file: string; diff: DiffLine[] }[];
  /** Customer details still in the text (e.g. a phone number in an FAQ answer). Saving is refused. */
  findings: CustomerDataFinding[];
};

export type CustomerDataFinding = { file: string; path: string; found: string };

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/;
// 7 or more digits (Latin or Arabic-Indic), optionally after "+", with spaces, dots or hyphens
// between. Standing alone: digits inside an id or a word ("a7257762b") are not a phone number.
const PHONE =
  /(?<![0-9A-Za-z\u0660-\u0669])\+?[0-9\u0660-\u0669](?:[ .-]?[0-9\u0660-\u0669]){6,}(?![0-9A-Za-z\u0660-\u0669])/;
/** Generated values, never customer text. */
const SKIPPED_KEYS = new Set(["id", "photoId", "pageId", "_v"]);

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Whole words only: a company called "Spa" must not flag "spacious". */
const asWord = (needle: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])${escape(needle.trim())}(?![\\p{L}\\p{N}])`, "iu");
const digitsOf = (text: string) =>
  text.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\D/g, "");

/**
 * Plan §14.2 removes the customer's details from the profile, but owners also write them into page
 * text and service names. Every string about to be written is checked for emails, phone numbers
 * (and the company's own, in any spacing), the company's name and address, its domains and its id.
 */
export function findCustomerData(doc: TemplateDocument, site: SiteFile): CustomerDataFinding[] {
  const { profile } = site;
  const words = [
    site.companyId,
    ...site.domains.production,
    profile.name.en,
    profile.name.ar,
    profile.email,
    profile.location.address?.en,
    profile.location.address?.ar,
  ]
    .filter((value): value is string => typeof value === "string" && value.trim().length >= 3)
    .map((needle) => ({ needle: needle.trim(), pattern: asWord(needle) }));
  const phones = [profile.phone, profile.whatsapp]
    .filter((value): value is string => typeof value === "string")
    .map(digitsOf)
    .filter((digits) => digits.length >= 7)
    // The local part too: "050 123 4567" for +971 50 123 4567.
    .flatMap((digits) => [digits, digits.slice(-9)]);
  const ownPhone = (value: string) => {
    const digits = digitsOf(value);
    return phones.find((phone) => digits.includes(phone));
  };
  const findings: CustomerDataFinding[] = [];
  const visit = (file: string, value: unknown, path: string) => {
    if (typeof value === "string") {
      const found =
        EMAIL.exec(value)?.[0] ??
        PHONE.exec(value)?.[0] ??
        ownPhone(value) ??
        words.find(({ pattern }) => pattern.test(value))?.needle;
      if (found) findings.push({ file, path: path || "(file)", found });
    } else if (Array.isArray(value)) {
      value.forEach((item, index) => visit(file, item, `${path}.${index}`));
    } else if (value && typeof value === "object") {
      for (const [key, child] of Object.entries(value)) {
        if (!SKIPPED_KEYS.has(key)) visit(file, child, path ? `${path}.${key}` : key);
      }
    }
  };
  visit("site.json", doc.template, "");
  visit("catalog-seed.json", doc.catalogSeed, "");
  for (const page of doc.pages) visit(`pages/${page.id}.json`, page, "");
  // Photo ids are skipped as text above, but a real one is a company's photo (security H1).
  for (const page of doc.pages) {
    for (const photoId of customerPhotoIds([page])) {
      findings.push({ file: `pages/${page.id}.json`, path: "photoId", found: photoId });
    }
  }
  // Files in writing order, paths sorted within each file: a stable list for the preview.
  const fileOrder = [...new Set(findings.map((finding) => finding.file))];
  return findings.sort(
    (a, b) => fileOrder.indexOf(a.file) - fileOrder.indexOf(b.file) || a.path.localeCompare(b.path),
  );
}

export function prepareTemplate(
  site: { site: SiteFile; pages: readonly PageFile[] },
  catalog: readonly CatalogRow[],
  input: NewTemplateInput,
  registry: SectionRegistry,
): PreparedTemplate {
  const { template, pages } = templateFromSite(site, input, registry);
  const doc: TemplateDocument = { template, pages, catalogSeed: catalogSeedFromRows(catalog) };
  const files = [
    { file: "site.json", diff: lineDiff(canonicalJson(site.site), canonicalJson(template)) },
    { file: "catalog-seed.json", diff: lineDiff("", canonicalJson(doc.catalogSeed)) },
    ...pages.map((page, index) => ({
      file: `pages/${page.id}.json`,
      diff: lineDiff(canonicalJson(site.pages[index]), canonicalJson(page)),
    })),
  ];
  return { doc, files, findings: findCustomerData(doc, site.site) };
}

/** The site's live state in Supabase decides whether it may become a template. */
export function canSaveAsTemplate(
  siteRow: { mode: string; live_release_id: string | null } | null,
): boolean {
  return siteRow !== null && siteRow.mode === "production" && siteRow.live_release_id !== null;
}
