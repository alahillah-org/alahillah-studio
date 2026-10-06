// "Changed since the last commit" hints for the library (P1-07). Read-only: one `git status` for
// sites/ and templates/, no shell. Without git (or outside a repository) there are no hints.
import { execFile } from "node:child_process";

export type ChangeHints = Map<string, "changed" | "new">;

/** Parses `git status --porcelain=v1 -z` into "sites/<slug>" / "templates/<name>" → change. */
export function parseStatus(output: string): ChangeHints {
  const hints: ChangeHints = new Map();
  const records = output.split("\0");
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index] ?? "";
    if (record.length < 4) continue;
    const status = record.slice(0, 2);
    const file = record.slice(3);
    // Renames and copies carry the original path as the next record.
    if (status.includes("R") || status.includes("C")) index += 1;
    const match = /^(sites|templates)\/([^/]+)\//.exec(file);
    if (!match) continue;
    const key = `${match[1]}/${match[2]}`;
    if (status === "??" && hints.get(key) !== "changed") hints.set(key, "new");
    else hints.set(key, "changed");
  }
  return hints;
}

export function changeHints(root: string): Promise<ChangeHints> {
  return new Promise((resolve) => {
    execFile(
      "git",
      ["status", "--porcelain=v1", "-z", "--untracked-files=all", "--", "sites", "templates"],
      { cwd: root, timeout: 5000, maxBuffer: 4 * 1024 * 1024 },
      (error, stdout) => {
        // No git or not a repository: show no hints rather than fail the library.
        resolve(error ? new Map() : parseStatus(stdout));
      },
    );
  });
}
