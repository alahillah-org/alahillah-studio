import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SECTION_DEFINITIONS } from "./definitions.ts";
import { SECTIONS } from "./registry.ts";

describe("section definitions (the registry without React)", () => {
  it("match the registered sections one for one: type, version, schema, upgrades, slots", () => {
    expect(SECTION_DEFINITIONS.map((definition) => definition.type)).toEqual(
      SECTIONS.map((section) => section.type),
    );
    for (const [index, section] of SECTIONS.entries()) {
      const definition = SECTION_DEFINITIONS[index];
      expect(definition?.version, section.type).toBe(section.version);
      expect(definition?.schema, section.type).toBe(section.schema);
      expect(definition?.upgrades, section.type).toBe(section.upgrades);
      expect(section.slots, section.type).toEqual([]);
    }
  });

  it("load in plain Node (no JSX), for the snapshot builder and the design validator", () => {
    const entry = fileURLToPath(new URL("./definitions.ts", import.meta.url));
    const output = execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `const m = await import(${JSON.stringify(entry)}); console.log(m.sectionRegistry.current("Hero"));`,
      ],
      { encoding: "utf8" },
    );
    expect(output.trim()).toBe("1");
  });
});
