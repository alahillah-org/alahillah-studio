#!/usr/bin/env node
// `pnpm designs:validate [path...]`: loads every site in sites/ and template in templates/ through
// the full pipeline (migrate → upgrades → validation) and reports every problem. It never writes.
// With paths (as the PostToolUse hook passes them), only the designs containing them are checked.
// Until @alahillah/sections exists (P1-06), section props are checked for structure only.
import { existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { createSectionRegistry, DesignError, loadSite, loadTemplate } from "../src/node.ts";

function findRoot(start: string): string {
  let dir = start;
  while (!existsSync(join(dir, "pnpm-workspace.yaml"))) {
    const parent = dirname(dir);
    if (parent === dir) throw new Error("Run inside the repository (no pnpm-workspace.yaml found)");
    dir = parent;
  }
  return dir;
}

const root = findRoot(process.cwd());
const KINDS = ["sites", "templates"] as const;
type Design = { kind: (typeof KINDS)[number]; dir: string };

function allDesigns(): Design[] {
  return KINDS.flatMap((kind) => {
    const base = join(root, kind);
    if (!existsSync(base)) return [];
    return readdirSync(base)
      .filter((name) => statSync(join(base, name)).isDirectory())
      .sort()
      .map((name) => ({ kind, dir: join(base, name) }));
  });
}

/** The design folder (sites/<slug> or templates/<name>) that contains a path, if any. */
function designOf(path: string): Design | null {
  const parts = relative(root, resolve(path)).split(sep);
  const [kind, name] = parts;
  if (kind !== "sites" && kind !== "templates") return null;
  if (name === undefined || parts.length < 2) return null;
  const dir = join(root, kind, name);
  return existsSync(dir) && statSync(dir).isDirectory() ? { kind, dir } : null;
}

const args = process.argv.slice(2);
const outside = args.filter((arg) => designOf(arg) === null);
if (outside.length > 0) console.log(`Not inside a site or template folder: ${outside.join(", ")}`);
const designs = args.length === 0 ? allDesigns() : args.map(designOf).filter((d) => d !== null);
const unique = [...new Map(designs.map((design) => [design.dir, design])).values()];

const sectionRegistry = createSectionRegistry([], { allowUnknown: true });
let failed = 0;
for (const { kind, dir } of unique) {
  const label = relative(root, dir);
  try {
    const { upgrades } =
      kind === "sites"
        ? loadSite(dir, { sectionRegistry })
        : loadTemplate(dir, { sectionRegistry });
    const note = upgrades.length > 0 ? ` (${upgrades.length} upgrade(s) in memory)` : "";
    console.log(`ok   ${label}${note}`);
  } catch (error) {
    // A bug or an unexpected shape fails this design, and the others are still checked.
    const problems =
      error instanceof DesignError
        ? error.problems
        : [`unexpected error: ${error instanceof Error ? error.message : String(error)}`];
    failed += 1;
    console.error(`FAIL ${label}`);
    for (const problem of problems) console.error(`     ${problem}`);
  }
}

if (unique.length === 0) console.log("No designs to validate.");
if (failed > 0) {
  console.error(`\n${failed} of ${unique.length} design(s) invalid.`);
  process.exit(1);
}
