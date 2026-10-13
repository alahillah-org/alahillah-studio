// The committed demo sites pass the Checks panel with nothing blocking (code review P1-19): they
// are what prospects see, and placeholder photos or sample reviews only warn on a demo.
import { checkDesign } from "@alahillah/engine";
import { loadSite } from "@alahillah/engine/node";
import { enabledModules, getSection, sectionRegistry } from "@alahillah/sections";
import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PINNED } from "./sections";

const ROOT = path.resolve(import.meta.dirname, "../../../..");
const demos = readdirSync(path.join(ROOT, "sites")).filter((name) => name.startsWith("demo-"));

describe("demo sites", () => {
  it.each(demos)("%s has no blocking checks", (name) => {
    const { site, pages } = loadSite(path.join(ROOT, "sites", name), { sectionRegistry });
    const blocking = checkDesign({
      site,
      pages,
      registry: sectionRegistry,
      requiresModules: (type) => getSection(type)?.requiresModules ?? [],
      enabledModules: enabledModules(site.modules),
      pinned: PINNED,
    }).filter((check) => check.level === "blocking");
    expect(blocking).toEqual([]);
  });
});
