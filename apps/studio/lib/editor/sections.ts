// The sections the editor works with: the section library, plus the test-only fixture pair when the
// studio is built for its browser tests (test/fixtures/sections.tsx). The engine registry built
// from the same list validates what the editor loads and saves.
import { createSectionRegistry, type SectionRegistry } from "@alahillah/engine";
import { getSection, SECTIONS, sectionRegistry, type SectionModule } from "@alahillah/sections";
import { FIXTURE_SECTIONS } from "../../test/fixtures/sections";

const withFixtures = process.env["NEXT_PUBLIC_STUDIO_E2E_FIXTURES"] === "1";

export const EDITOR_SECTIONS: readonly SectionModule[] = withFixtures
  ? [...SECTIONS, ...FIXTURE_SECTIONS]
  : SECTIONS;

export const editorRegistry: SectionRegistry = withFixtures
  ? createSectionRegistry(
      EDITOR_SECTIONS.map((section) => ({
        type: section.type,
        version: section.version,
        schema: section.schema,
        upgrades: section.upgrades,
        slots: section.slots,
        optionalText: section.optionalText,
      })),
    )
  : sectionRegistry;

export function editorSection(type: string): SectionModule | undefined {
  return withFixtures ? EDITOR_SECTIONS.find((section) => section.type === type) : getSection(type);
}

/** Section types pinned to the top and bottom of every page (P1-09: locked + checked). */
export const PINNED = { first: "Header", last: "Footer" } as const;
