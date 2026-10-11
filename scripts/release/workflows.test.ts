// The release workflows' safety rules, checked on the YAML text (code review #13): one shared
// concurrency group per site, no default permissions, actions pinned by commit SHA, no expression
// inside a shell script, and no secret that falls back from one target to another.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { envLines, TARGETS } from "./targets.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const RELEASE_WORKFLOWS = ["demo.yml", "publish.yml", "rollback.yml", "catalog-update.yml"];
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

/** The shell script of every step: a `run: |` (or `>`) block, or a one-line `run:`. */
function runScripts(text: string): string[] {
  const scripts: string[] = [];
  let current: string[] | null = null;
  let runIndent = 0;
  for (const line of text.split("\n")) {
    const indent = line.length - line.trimStart().length;
    if (current && line.trim() !== "" && indent <= runIndent) {
      scripts.push(current.join("\n"));
      current = null;
    }
    if (current) current.push(line);
    const run = /^(\s*)(- )?run: ?(.*)$/.exec(line);
    if (!run) continue;
    if (/^[|>][-+0-9]*$/.test(run[3] ?? "")) {
      current = [];
      runIndent = (run[1] ?? "").length + (run[2] ? 2 : 0);
    } else scripts.push(run[3] ?? "");
  }
  if (current) scripts.push(current.join("\n"));
  return scripts;
}
const files = [
  ...RELEASE_WORKFLOWS.map((name) => `.github/workflows/${name}`),
  ".github/actions/build-site/action.yml",
];

describe.each(RELEASE_WORKFLOWS)("%s", (name) => {
  const text = read(`.github/workflows/${name}`);

  it("starts with no permissions and queues on the site's concurrency group", () => {
    expect(text).toMatch(/^permissions: \{\}$/m);
    expect(text).toMatch(
      /group: site-\$\{\{ (inputs\.site|matrix\.site) \}\}\n\s+cancel-in-progress: false\n\s+queue: max/,
    );
  });

  it("never lets a secret fall back from one target to the other", () => {
    expect(text).not.toMatch(/secrets\.\w+ \|\| secrets\./);
  });

  // $GITHUB_ENV only reaches the next step: a step that loads the target and then reads one of its
  // variables reads an empty string (the demo's "unexpected demo host" failure).
  it("reads the target's variables only in a step after the one that loads them", () => {
    const keys = envLines(TARGETS.dev).map((line) => line.split("=")[0] ?? "");
    for (const script of runScripts(text)) {
      const load = script.search(/targets\.ts\b[^\n]*>>\s*"?\$\{?GITHUB_ENV\b/);
      if (load === -1) continue;
      const after = script.slice(load);
      for (const key of keys) expect(after, key).not.toMatch(new RegExp(`\\$\\{?${key}\\b`));
    }
  });
});

describe.each(files)("%s", (path) => {
  const text = read(path);

  it("pins every action to a full commit SHA (or uses a local action)", () => {
    for (const [, ref] of text.matchAll(/uses: (\S+)/g)) {
      expect(ref, ref).toMatch(/^(\.\/\S+|[\w.-]+\/[\w.-]+@[0-9a-f]{40})$/);
    }
  });

  it("puts expressions only in keys (env, with, if), never inside a shell script", () => {
    const lines = text.split("\n");
    let inRun = false;
    let runIndent = 0;
    for (const line of lines) {
      const indent = line.length - line.trimStart().length;
      if (inRun && line.trim() !== "" && indent <= runIndent) inRun = false;
      if (inRun) expect(line, line).not.toContain("${{");
      const run = /^(\s*)(- )?run: \|/.exec(line);
      if (run) {
        inRun = true;
        runIndent = (run[1] ?? "").length + (run[2] ? 2 : 0);
      }
    }
  });
});

describe("all workflows", () => {
  it("never use pull_request_target", () => {
    for (const name of readdirSync(join(ROOT, ".github/workflows")).filter((n) =>
      n.endsWith(".yml"),
    )) {
      expect(read(`.github/workflows/${name}`), name).not.toContain("pull_request_target");
    }
  });
});
