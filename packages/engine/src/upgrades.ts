// Upgrade pipeline pieces (ADR-0009, plan §13.3): file-format upgrades keyed by schemaVersion,
// and the SectionRegistry interface that @alahillah/sections implements in P1-06. Upgrades are
// pure functions on data in memory; stored files are never rewritten automatically.
import type { z } from "zod";

/** What the loader did to a design in memory, in the order it happened. */
export type UpgradeStep =
  | { step: "puck-migrate"; file: string }
  | { step: "file-format"; from: number; to: number }
  | { step: "section"; file: string; sectionId: string; type: string; from: number; to: number };

/** A design as read from disk, before validation. */
export type RawDesign = { site: Record<string, unknown>; pages: Record<string, unknown>[] };

/** Upgrades a whole design from schemaVersion N to N+1. Must not mutate its input. */
export type FileUpgrade = (design: RawDesign) => RawDesign;

/** File-format upgrades by the version they upgrade from. Schema v1 is the first: none yet. */
export const FILE_UPGRADES: ReadonlyMap<number, FileUpgrade> = new Map();

export type Props = Record<string, unknown>;

/** One section type: its current version, how to reach it, its props schema and slot props. */
export type SectionDefinition = {
  type: string;
  version: number;
  /** Validates props (including `id` and `_v`) at the current version. */
  schema?: z.ZodType;
  /** upgrades[N] turns version N props into version N+1 props. */
  upgrades?: Readonly<Record<number, (props: Props) => Props>>;
  /** Props that hold nested sections (Puck slots). */
  slots?: readonly string[];
  /**
   * Optional props (text, an image, a button…). When their text is missing in a locale only that
   * element is hidden; required text missing in a locale hides the whole section (ADR-0007).
   */
  optionalText?: readonly string[];
};

export interface SectionRegistry {
  /** Current version, or undefined for an unknown type. */
  current(type: string): number | undefined;
  /** One step: version `from` props → version `from + 1` props. */
  upgrade(type: string, from: number, props: Props): Props;
  /** Problems with props at the current version; empty when valid. */
  validate(type: string, props: Props): string[];
  /** Slot prop names of a type. */
  slots(type: string): readonly string[];
  /** Optional props: their text missing in a locale hides only that element. */
  optionalText(type: string): readonly string[];
  /** When true, unknown section types pass (structure-only validation until P1-06). */
  readonly allowUnknown: boolean;
}

export function createSectionRegistry(
  definitions: readonly SectionDefinition[],
  options: { allowUnknown?: boolean } = {},
): SectionRegistry {
  const byType = new Map(definitions.map((definition) => [definition.type, definition]));
  if (byType.size !== definitions.length) throw new Error("Duplicate section type in the registry");
  return {
    allowUnknown: options.allowUnknown ?? false,
    current: (type) => byType.get(type)?.version,
    upgrade(type, from, props) {
      const step = byType.get(type)?.upgrades?.[from];
      if (!step) throw new Error(`No upgrade for ${type} from version ${from}`);
      return step(props);
    },
    validate(type, props) {
      const schema = byType.get(type)?.schema;
      if (!schema) return [];
      const result = schema.safeParse(props);
      return result.success
        ? []
        : result.error.issues.map(
            (issue) => `${[...issue.path].join(".") || "(props)"}: ${issue.message}`,
          );
    },
    slots: (type) => byType.get(type)?.slots ?? [],
    optionalText: (type) => byType.get(type)?.optionalText ?? [],
  };
}
