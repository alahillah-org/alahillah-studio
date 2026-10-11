// What the renderer refuses to build, beyond the snapshot schema: sections this renderer can't
// render (unknown type or another version) and routes it won't publish. Shared by
// scripts/prepare.ts (before Next starts) and lib/snapshot.ts (inside the build). Node-safe: the
// section definitions carry no React.
import type { Snapshot } from "@alahillah/engine";
import { sectionRegistry } from "@alahillah/sections/definitions";
import { routeProblems } from "./routes.ts";

export function rendererProblems(snapshot: Snapshot): string[] {
  const problems = routeProblems(snapshot);
  for (const entry of snapshot.sections) {
    const [type = "", version] = entry.split("@");
    const current = sectionRegistry.current(type);
    if (current === undefined) problems.push(`section ${type} is not in this renderer's registry`);
    else if (Number(version) !== current) {
      problems.push(`section ${entry}: this renderer renders ${type}@${current}`);
    }
  }
  return problems;
}
