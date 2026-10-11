// Release ids (P0-03): `YYYYMMDDTHHMMSSZ-<sha7>-<run_id>-<attempt>[-<index>]`. Unique per workflow
// run and attempt, sortable by time, and they name the design commit (the router's X-Release
// header). A run that releases several sites (a demo matrix) adds each leg's index: the ids are
// one table's primary key (code review #1).
//
//   node scripts/release/release-id.ts <commit sha> [<matrix index>]   (reads GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT)
import { RELEASE } from "@alahillah/router/route";

export function releaseId(args: {
  now: Date;
  commit: string;
  runId: string;
  attempt: string;
  index?: string;
}): string {
  if (!/^[0-9a-f]{40}$/.test(args.commit)) throw new Error("invalid commit");
  if (!/^[1-9][0-9]{0,17}$/.test(args.runId)) throw new Error("invalid run id");
  if (!/^[1-9][0-9]{0,3}$/.test(args.attempt)) throw new Error("invalid run attempt");
  const stamp = args.now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
  if (args.index !== undefined && !/^(0|[1-9][0-9]{0,2})$/.test(args.index)) {
    throw new Error("invalid matrix index");
  }
  const suffix = args.index === undefined ? "" : `-${args.index}`;
  const id = `${stamp}-${args.commit.slice(0, 7)}-${args.runId}-${args.attempt}${suffix}`;
  if (!RELEASE.test(id)) throw new Error(`release id ${id} does not match the router's pattern`);
  return id;
}

if (import.meta.main) {
  try {
    console.log(
      releaseId({
        now: new Date(),
        commit: process.argv[2] ?? "",
        runId: process.env.GITHUB_RUN_ID ?? "",
        attempt: process.env.GITHUB_RUN_ATTEMPT ?? "",
        ...(process.argv[3] === undefined ? {} : { index: process.argv[3] }),
      }),
    );
  } catch (error: unknown) {
    console.error(`::error::${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
