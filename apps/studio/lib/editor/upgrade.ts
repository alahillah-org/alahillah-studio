// "Upgrade section" (plan §13.3 major visual): one instance of a superseded section becomes its
// replacement, in the stored (bilingual) document. Every other section, the same type included,
// stays as it is. Pure.
import type { SectionModule } from "@alahillah/sections";
import type { ComponentData, PageData } from "../bilingual";

/** The instance with this id, anywhere in the tree (slots included). */
export function findComponent(
  content: readonly ComponentData[],
  id: string,
  slots: (type: string) => readonly string[],
): ComponentData | null {
  for (const component of content) {
    if (component.props.id === id) return component;
    for (const slot of slots(component.type)) {
      const children = component.props[slot];
      if (Array.isArray(children)) {
        const found = findComponent(children as ComponentData[], id, slots);
        if (found) return found;
      }
    }
  }
  return null;
}

/** The upgraded instance (same id), or null when the section has no replacement. */
export function upgradedComponent(
  component: ComponentData,
  section: SectionModule | undefined,
  replacement: SectionModule | undefined,
): ComponentData | null {
  if (!section?.supersededBy || !replacement) return null;
  if (replacement.type !== section.supersededBy.type) return null;
  const props = section.supersededBy.convert(structuredClone(component.props));
  return {
    type: replacement.type,
    props: { ...props, id: component.props.id, _v: replacement.version },
  };
}

/** The document with only the instance `id` replaced. */
export function replaceComponent(
  doc: PageData,
  id: string,
  next: ComponentData,
  slots: (type: string) => readonly string[],
): PageData {
  const visit = (list: readonly ComponentData[]): ComponentData[] =>
    list.map((component) => {
      if (component.props.id === id) return next;
      let props = component.props;
      for (const slot of slots(component.type)) {
        const children = props[slot];
        if (Array.isArray(children)) {
          props = { ...props, [slot]: visit(children as ComponentData[]) };
        }
      }
      return props === component.props ? component : { ...component, props };
    });
  return { ...doc, content: visit(doc.content) };
}
