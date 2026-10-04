// The only file in the engine that imports Puck (prompt P1-02 "Must not"). `migrate()` turns older
// Puck data (legacy zones, root shapes) into the current format. The RSC entry has no editor code
// and runs in plain Node (docs/research/2026-10-04-P1-02-engine.md).
import { migrate } from "@puckeditor/core/rsc";

type PuckData = Parameters<typeof migrate>[0];

/** Puck's own data migration, on a copy. Validation happens after the whole pipeline. */
export function puckMigrate(data: Record<string, unknown>): Record<string, unknown> {
  const copy = structuredClone(data) as unknown as PuckData;
  return migrate(copy) as unknown as Record<string, unknown>;
}
