// The editor's bilingual schema (ADR-0010 condition 2): derived from each section's Puck fields,
// so the projection can't drift from the config. Root has no translated fields yet.
import { bilingualSpec, type SectionModule } from "@alahillah/sections";
import type { BilingualSchema, ComponentData, PageData } from "../bilingual";
import type { PageFile } from "@alahillah/engine";

export function editorSchema(sections: readonly SectionModule[]): BilingualSchema {
  return {
    components: Object.fromEntries(
      sections.map((section) => [section.type, bilingualSpec(section.fields)]),
    ),
  };
}

/** A stored page's Puck tree as the projection's document. */
export function pageData(page: PageFile): PageData {
  const root = page.puck.root as { props?: Record<string, unknown> };
  return {
    root: root.props ? { props: { ...root.props } } : {},
    content: page.puck.content as ComponentData[],
  };
}

/** The page with its Puck tree replaced by an edited document. */
export function withPageData(page: PageFile, data: PageData): PageFile {
  return {
    ...page,
    puck: {
      ...page.puck,
      root: data.root.props ? { props: data.root.props } : {},
      content: data.content as PageFile["puck"]["content"],
    },
  };
}
