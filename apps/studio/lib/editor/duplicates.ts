// Which new components are copies of existing ones (Puck's Duplicate gives the copy and its slot
// children new ids). A copy mirrors its source, so it takes the other language's text from that
// source rather than from the section's default text.
import type { ComponentData } from "../bilingual";

type Slots = (type: string) => readonly string[];

function children(component: ComponentData, slots: Slots): ComponentData[] {
  return slots(component.type).flatMap((slot) => {
    const value = component.props[slot];
    return Array.isArray(value) ? (value as ComponentData[]) : [];
  });
}

function all(content: readonly ComponentData[], slots: Slots): ComponentData[] {
  return content.flatMap((component) => [component, ...all(children(component, slots), slots)]);
}

/** The component with every id (its own, slot children's) removed, for comparing copies. */
function shape(component: ComponentData, slots: Slots): string {
  const props: Record<string, unknown> = { ...component.props, id: undefined };
  for (const slot of slots(component.type)) {
    const value = component.props[slot];
    if (Array.isArray(value)) {
      props[slot] = (value as ComponentData[]).map((child) => shape(child, slots));
    }
  }
  return JSON.stringify({ type: component.type, props });
}

/** The components of a Puck zone: "root:default-zone", or "<parent id>:<slot>" for a slot. */
function zoneItems(
  content: readonly ComponentData[],
  zone: string,
  slots: Slots,
): readonly ComponentData[] | null {
  if (zone.startsWith("root:")) return content;
  const at = zone.lastIndexOf(":");
  const parentId = zone.slice(0, at);
  const slot = zone.slice(at + 1);
  const parent = all(content, slots).find((component) => component.props.id === parentId);
  const value = parent?.props[slot];
  return Array.isArray(value) ? (value as ComponentData[]) : null;
}

/**
 * New component id → the id of the component it was copied from, slot children included (paired
 * by position). `before` and `after` are the editor's data around one Duplicate action.
 */
export function duplicateSources(
  before: readonly ComponentData[],
  after: readonly ComponentData[],
  slots: Slots,
  /** Puck's duplicate action: the source's zone and index (the copy lands right after it). */
  action?: { sourceZone: string; sourceIndex: number },
): Map<string, string> {
  const known = new Set(all(before, slots).map((component) => component.props.id));
  const sources = new Map<string, string>();
  const pair = (copy: ComponentData, source: ComponentData) => {
    sources.set(copy.props.id, source.props.id);
    const mine = children(copy, slots);
    const theirs = children(source, slots);
    mine.forEach((child, index) => {
      const match = theirs[index];
      if (match) pair(child, match);
    });
  };
  if (action) {
    const source = zoneItems(before, action.sourceZone, slots)?.[action.sourceIndex];
    const copy = zoneItems(after, action.sourceZone, slots)?.[action.sourceIndex + 1];
    if (source && copy && !known.has(copy.props.id)) {
      pair(copy, source);
      return sources;
    }
  }
  // Fallback: a copy has its source's shape (ids aside). Two equal-looking sections are ambiguous,
  // so this is only used when Puck's action doesn't say.
  const candidates = all(before, slots);
  for (const component of all(after, slots)) {
    if (known.has(component.props.id) || sources.has(component.props.id)) continue;
    const source = candidates.find(
      (candidate) => shape(candidate, slots) === shape(component, slots),
    );
    if (source) pair(component, source);
  }
  return sources;
}
