import { cpSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { DesignError, loadSite, loadTemplate } from "./loader.ts";
import { createSectionRegistry, type FileUpgrade, type SectionDefinition } from "./upgrades.ts";

const FIXTURES = join(import.meta.dirname, "..", "fixtures");
const site = (name: string) => join(FIXTURES, "sites", name);
const structureOnly = createSectionRegistry([], { allowUnknown: true });

function problemsOf(load: () => unknown): readonly string[] {
  try {
    load();
  } catch (error) {
    if (error instanceof DesignError) return error.problems;
    throw error;
  }
  throw new Error("expected a DesignError");
}

/** Every file in a folder, by relative path, so a test can prove nothing was written. */
function snapshotFolder(dir: string): Record<string, string> {
  const files: Record<string, string> = {};
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) {
      const path = join(entry.parentPath, entry.name);
      files[path.slice(dir.length)] = readFileSync(path, "utf8");
    }
  }
  return files;
}

/** A scratch copy of valid-site with one page file changed. */
function copyWithPage(id: string, change: (page: Record<string, unknown>) => unknown): string {
  const dir = join(mkdtempSync(join(tmpdir(), "engine-")), "valid-site");
  cpSync(site("valid-site"), dir, { recursive: true });
  const file = join(dir, "pages", `${id}.json`);
  const page = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  writeFileSync(file, JSON.stringify(change(page)));
  return dir;
}

describe("loadSite", () => {
  it("loads a valid site with its pages in site.json order", () => {
    const loaded = loadSite(site("valid-site"), { sectionRegistry: structureOnly });
    expect(loaded.site.slug).toBe("valid-site");
    expect(loaded.pages.map((page) => page.id)).toEqual(["home", "about", "offers"]);
    expect(loaded.upgrades).toEqual([]);
  });

  it("loads the repo's own test site", () => {
    const dir = join(import.meta.dirname, "..", "..", "..", "sites", "p0-05-test");
    // Its status moves with the dev release rehearsal (runbook publishing.md section 7).
    expect(loadSite(dir, { sectionRegistry: structureOnly }).site.slug).toBe("p0-05-test");
  });

  it("rejects an invalid site with one readable line per problem, prefixed by file and path", () => {
    const problems = problemsOf(() =>
      loadSite(site("invalid-site"), { sectionRegistry: structureOnly }),
    );
    expect(problems).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^site\.json: companyId: required unless the site is a draft$/),
        expect.stringMatching(/^site\.json: profile\.name: Unrecognized key: "fr"$/),
        expect.stringMatching(/^site\.json: profile\.email: /),
        expect.stringMatching(/^site\.json: theme\.values\.primary: /),
        expect.stringMatching(
          /^site\.json: domains\.canonical: must be one of domains\.production$/,
        ),
        expect.stringMatching(
          /^pages\/home\.json: puck\.content\.0\.type: a PascalCase section type$/,
        ),
        expect.stringMatching(/^pages\/home\.json: puck\.content\.0\.props\._v: /),
      ]),
    );
  });

  it("reports module dependencies once the file itself is valid", () => {
    const dir = join(mkdtempSync(join(tmpdir(), "engine-")), "valid-site");
    cpSync(site("valid-site"), dir, { recursive: true });
    const file = join(dir, "site.json");
    const json = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
    writeFileSync(file, JSON.stringify({ ...json, modules: { booking: { enabled: true } } }));
    expect(problemsOf(() => loadSite(dir, { sectionRegistry: structureOnly }))).toEqual([
      'site.json: modules: module "booking" requires "services"',
    ]);
  });

  it("accepts an optional Turnstile group under domains and reports a malformed one", () => {
    const dir = join(mkdtempSync(join(tmpdir(), "engine-")), "valid-site");
    cpSync(site("valid-site"), dir, { recursive: true });
    const file = join(dir, "site.json");
    const json = JSON.parse(readFileSync(file, "utf8")) as { domains: Record<string, unknown> };
    const withGroup = (turnstileGroup: string) =>
      writeFileSync(
        file,
        JSON.stringify({ ...json, domains: { ...json.domains, turnstileGroup } }),
      );

    withGroup("prod_01");
    expect(loadSite(dir, { sectionRegistry: structureOnly }).site.domains.turnstileGroup).toBe(
      "prod_01",
    );
    withGroup("Prod-01");
    expect(problemsOf(() => loadSite(dir, { sectionRegistry: structureOnly }))).toEqual([
      "site.json: domains.turnstileGroup: lower-case letters and digits, groups joined by _",
    ]);
  });

  it("refuses page ids that could leave the pages folder, before reading anything", () => {
    const dir = join(mkdtempSync(join(tmpdir(), "engine-")), "escape");
    cpSync(site("valid-site"), dir, { recursive: true });
    const file = join(dir, "site.json");
    const json = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
    writeFileSync(file, JSON.stringify({ ...json, pages: ["../site"] }));
    expect(problemsOf(() => loadSite(dir, { sectionRegistry: structureOnly }))).toEqual([
      "site.json: pages: must list page ids (lower-case words joined by hyphens)",
    ]);
  });

  it("reports a missing page file and a folder that does not match the slug", () => {
    const dir = join(mkdtempSync(join(tmpdir(), "engine-")), "renamed");
    cpSync(site("valid-site"), dir, { recursive: true });
    expect(problemsOf(() => loadSite(dir, { sectionRegistry: structureOnly }))).toEqual([
      'site.json: slug: "valid-site" must match its folder "renamed"',
    ]);
    writeFileSync(join(dir, "pages", "about.json"), "{ not json");
    expect(problemsOf(() => loadSite(dir, { sectionRegistry: structureOnly }))[0]).toMatch(
      /^pages\/about\.json: /,
    );
  });

  it("refuses duplicate page slugs in one locale", () => {
    const dir = join(mkdtempSync(join(tmpdir(), "engine-")), "valid-site");
    cpSync(site("valid-site"), dir, { recursive: true });
    const file = join(dir, "pages", "offers.json");
    const json = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
    writeFileSync(file, JSON.stringify({ ...json, slug: { en: "about" } }));
    expect(problemsOf(() => loadSite(dir, { sectionRegistry: structureOnly }))).toEqual([
      'pages/offers.json: slug.en: "about" is also used by about',
    ]);
  });

  it("refuses unknown section types unless the registry allows them", () => {
    const strict = createSectionRegistry([]);
    expect(problemsOf(() => loadSite(site("valid-site"), { sectionRegistry: strict }))).toContain(
      'pages/home.json: section home-hero: unknown section type "Hero"',
    );
  });

  it("reports a page without Puck's root as a readable problem, not a crash", () => {
    const dir = copyWithPage("home", (page) => ({ ...page, puck: { content: [] } }));
    expect(problemsOf(() => loadSite(dir, { sectionRegistry: structureOnly }))).toEqual([
      "pages/home.json: puck.root: Invalid input: expected record, received undefined",
    ]);
  });

  it("reports bilingual text with other keys at load time, not only at publish", () => {
    const dir = copyWithPage("about", (page) => ({
      ...page,
      nav: { en: "About", ar: "من نحن", fr: "À propos" },
    }));
    const problems = problemsOf(() => loadSite(dir, { sectionRegistry: structureOnly }));
    expect(problems).toContain('pages/about.json: nav: Unrecognized key: "fr"');
    const inProps = copyWithPage("about", (page) => {
      const puck = page["puck"] as { content: { props: Record<string, unknown> }[] };
      const [first, ...rest] = puck.content;
      return {
        ...page,
        puck: {
          ...puck,
          content: [
            { ...first, props: { ...first?.props, heading: { en: "Our story", href: "/x" } } },
            ...rest,
          ],
        },
      };
    });
    expect(problemsOf(() => loadSite(inProps, { sectionRegistry: structureOnly }))).toEqual([
      "pages/about.json.puck.content.0.props.heading: bilingual text has other keys (href)",
    ]);
  });

  it("refuses legacy zones until they can be migrated to slots", () => {
    const dir = copyWithPage("home", (page) => ({
      ...page,
      puck: { ...(page["puck"] as object), zones: { "x:col": [] } },
    }));
    expect(problemsOf(() => loadSite(dir, { sectionRegistry: structureOnly }))).toEqual([
      "pages/home.json: puck.zones: legacy zones are not supported; use slots",
    ]);
  });

  it("turns a broken section upgrade into a problem", () => {
    const missingStep = createSectionRegistry([{ type: "Hero", version: 2 }], {
      allowUnknown: true,
    });
    expect(
      problemsOf(() => loadSite(site("valid-site"), { sectionRegistry: missingStep })),
    ).toEqual(["pages/home.json: section home-hero: No upgrade for Hero from version 1"]);
    const wrongVersion = createSectionRegistry(
      [{ type: "Hero", version: 2, upgrades: { 1: (props) => props } }],
      { allowUnknown: true },
    );
    expect(
      problemsOf(() => loadSite(site("valid-site"), { sectionRegistry: wrongVersion })),
    ).toEqual(["pages/home.json: section home-hero: upgrade of Hero from 1 must set _v to 2"]);
  });

  it("refuses a schemaVersion newer than the engine", () => {
    const dir = join(mkdtempSync(join(tmpdir(), "engine-")), "valid-site");
    cpSync(site("valid-site"), dir, { recursive: true });
    const file = join(dir, "site.json");
    const json = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
    writeFileSync(file, JSON.stringify({ ...json, schemaVersion: 9 }));
    expect(problemsOf(() => loadSite(dir, { sectionRegistry: structureOnly }))).toEqual([
      "site.json: schemaVersion 9 is newer than this engine (1)",
    ]);
  });
});

describe("the load pipeline", () => {
  // Hero v1 → v2 renames `heading` to `title`. Columns has a slot holding more sections.
  const calls: string[] = [];
  const heroV2: SectionDefinition = {
    type: "Hero",
    version: 2,
    schema: z.looseObject({ id: z.string(), _v: z.literal(2), title: z.unknown() }),
    upgrades: {
      1: ({ heading, ...props }) => {
        calls.push(`section ${String(props["id"])}`);
        return { ...props, _v: 2, title: heading };
      },
    },
  };
  const columns: SectionDefinition = { type: "Columns", version: 1, slots: ["left"] };

  /** A fake 1 → 2 file-format upgrade that checks Puck's migrate() already ran. */
  const fileUpgrade: FileUpgrade = (design) => {
    const root = (design.pages[0]?.["puck"] as { root: Record<string, unknown> }).root;
    calls.push(`file (root migrated: ${String("props" in root)})`);
    return design;
  };

  it("runs migrate → file-format → section upgrades (slots too) → validation, in memory", () => {
    calls.length = 0;
    const dir = site("legacy-site");
    const before = snapshotFolder(dir);
    const log = vi.spyOn(console, "warn").mockImplementation(() => undefined); // Puck's notice

    const loaded = loadSite(dir, {
      sectionRegistry: createSectionRegistry([heroV2, columns]),
      fileUpgrades: new Map([[1, fileUpgrade]]),
      targetVersion: 2,
    });
    log.mockRestore();

    expect(calls).toEqual(["file (root migrated: true)", "section hero", "section nested-hero"]);
    expect(loaded.upgrades).toEqual([
      { step: "puck-migrate", file: "pages/home.json" },
      { step: "file-format", from: 1, to: 2 },
      { step: "section", file: "pages/home.json", sectionId: "hero", type: "Hero", from: 1, to: 2 },
      {
        step: "section",
        file: "pages/home.json",
        sectionId: "nested-hero",
        type: "Hero",
        from: 1,
        to: 2,
      },
    ]);
    const page = loaded.pages[0];
    expect(page?.puck.root).toEqual({ props: { title: "Legacy" } });
    expect(page?.puck.content[0]?.props).toEqual({
      id: "hero",
      _v: 2,
      title: { en: "Hello", ar: "مرحبا" },
    });
    const nested = page?.puck.content[1]?.props["left"] as { props: Record<string, unknown> }[];
    expect(nested[0]?.props).toMatchObject({ _v: 2, title: { en: "Inside", ar: "في الداخل" } });

    // The stored files are untouched: upgrades happen only in memory.
    expect(snapshotFolder(dir)).toEqual(before);
  });

  it("validates sections after upgrading them, with the section's own schema", () => {
    const tooStrict: SectionDefinition = {
      ...heroV2,
      schema: z.looseObject({ _v: z.literal(2), subtitle: z.string() }),
    };
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const problems = problemsOf(() =>
      loadSite(site("legacy-site"), {
        sectionRegistry: createSectionRegistry([tooStrict, columns]),
      }),
    );
    vi.restoreAllMocks();
    expect(problems).toContain(
      "pages/home.json: section hero (Hero): subtitle: Invalid input: expected string, received undefined",
    );
  });

  it("says when a file-format upgrade is missing", () => {
    expect(
      problemsOf(() =>
        loadSite(site("valid-site"), { sectionRegistry: structureOnly, targetVersion: 2 }),
      ),
    ).toEqual(["site.json: no file-format upgrade from schemaVersion 1"]);
  });
});

describe("loadTemplate", () => {
  it("loads a template with its catalog seed", () => {
    const loaded = loadTemplate(join(FIXTURES, "templates", "starter"), {
      sectionRegistry: structureOnly,
    });
    expect(loaded.template.template).toBe("starter");
    expect(loaded.catalogSeed?.services.map((service) => service.id)).toEqual(["classic-cut"]);
  });

  it("refuses a site folder as a template", () => {
    expect(
      problemsOf(() => loadTemplate(site("valid-site"), { sectionRegistry: structureOnly })),
    ).toEqual(expect.arrayContaining([expect.stringMatching(/^site\.json: template: /)]));
  });
});
