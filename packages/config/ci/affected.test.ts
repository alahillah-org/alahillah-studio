// The CI path gate (scripts/ci/affected.sh) on a checkout shaped like GitHub's for a pull request:
// a shallow clone (depth 2) of the merge commit of the pull request into main.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const SCRIPT = fileURLToPath(new URL("../../../scripts/ci/affected.sh", import.meta.url));
const DB = "^(supabase/|scripts/db/)";
const temp = mkdtempSync(join(tmpdir(), "affected-"));

afterAll(() => rmSync(temp, { recursive: true, force: true }));

function git(cwd: string, ...args: string[]): string {
  return execFileSync(
    "git",
    ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args],
    {
      cwd,
      encoding: "utf8",
    },
  ).trim();
}

type Change = {
  /** Files that already exist on main before the pull request. */
  base?: string[];
  /** Files the pull request adds. */
  add?: string[];
  /** A file the pull request moves: [from, to]. */
  move?: [string, string];
  /** Clone depth (actions/checkout with `fetch-depth: 2` by default). */
  depth?: number;
};

function write(directory: string, file: string): void {
  mkdirSync(dirname(join(directory, file)), { recursive: true });
  writeFileSync(join(directory, file), `${file}\n`);
}

/** A repository whose pull request makes `change`, cloned like actions/checkout does. */
function pullRequestCheckout(name: string, change: Change): string {
  const origin = join(temp, `${name}-origin`);
  mkdirSync(origin);
  git(origin, "init", "--quiet", "--initial-branch=main");
  for (const file of ["README.md", ...(change.base ?? [])]) write(origin, file);
  git(origin, "add", ".");
  git(origin, "commit", "--quiet", "-m", "base");
  git(origin, "checkout", "--quiet", "-b", "feature");
  for (const file of change.add ?? []) write(origin, file);
  if (change.move) {
    mkdirSync(dirname(join(origin, change.move[1])), { recursive: true });
    git(origin, "mv", ...change.move);
  }
  git(origin, "add", ".");
  git(origin, "commit", "--quiet", "-m", "feature");
  git(origin, "checkout", "--quiet", "main");
  write(origin, "OTHER.md");
  git(origin, "add", ".");
  git(origin, "commit", "--quiet", "-m", "main");
  git(origin, "merge", "--quiet", "--no-ff", "-m", "merge", "feature");
  const checkout = join(temp, `${name}-checkout`);
  git(temp, "clone", "--quiet", `--depth=${change.depth ?? 2}`, `file://${origin}`, checkout);
  return checkout;
}

function gate(cwd: string, event: string, pattern = DB): string {
  return execFileSync("bash", [SCRIPT, pattern], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, GITHUB_EVENT_NAME: event },
    stdio: "pipe", // keeps the script's stderr in the error instead of the test output
  }).trim();
}

describe("scripts/ci/affected.sh", () => {
  const database = pullRequestCheckout("db", { add: ["supabase/migrations/1_x.sql"] });
  const docs = pullRequestCheckout("docs", {
    add: ["docs/testing.md", "apps/studio/app/page.tsx"],
  });

  it("runs a pull request that changes a matching path", () => {
    expect(gate(database, "pull_request")).toBe("run=true");
  });

  it("skips a pull request that changes nothing matching", () => {
    expect(gate(docs, "pull_request")).toBe("run=false");
  });

  it("ignores what main changed since the branch point", () => {
    // OTHER.md exists only on main; the pull request's own diff decides.
    expect(gate(docs, "pull_request", "^OTHER\\.md$")).toBe("run=false");
  });

  it("runs when a pull request moves a file out of a matching folder", () => {
    // With rename detection git lists only the new path, docs/archive/2_rls.sql.
    const moved = pullRequestCheckout("move", {
      base: ["supabase/migrations/2_rls.sql"],
      move: ["supabase/migrations/2_rls.sql", "docs/archive/2_rls.sql"],
    });
    expect(gate(moved, "pull_request")).toBe("run=true");
  });

  it.each([
    ["Arabic characters", "supabase/seed/شعار.sql"],
    ["a double quote", 'supabase/tests/database/1_a"b.test.sql'],
    ["a backslash", "supabase/tests/database/1_a\\b.test.sql"],
    ["a tab", "supabase/tests/database/1_a\tb.test.sql"],
    ["a newline", "supabase/tests/database/1_a\nb.test.sql"],
  ])("matches file names with %s", (kind, file) => {
    // Without -z git quotes these names ("supabase/\\330…"), which never match ^supabase/.
    const checkout = pullRequestCheckout(`name-${kind.replaceAll(" ", "-")}`, { add: [file] });
    expect(gate(checkout, "pull_request")).toBe("run=true");
  });

  it("always runs on push and manual runs", () => {
    expect(gate(docs, "push")).toBe("run=true");
    expect(gate(docs, "workflow_dispatch")).toBe("run=true");
  });

  it("runs everything when the checkout is not a merge commit", () => {
    // e.g. a workflow that checks out the pull request's head commit: its diff would be only the
    // last commit. Depth 3 fetches that commit's parent, so the diff itself would work.
    const head = pullRequestCheckout("head", { add: ["docs/a.md"], depth: 3 });
    git(head, "checkout", "--quiet", "HEAD^2");
    expect(gate(head, "pull_request")).toBe("run=true");
  });

  it("fails open when git can't diff", () => {
    const empty = join(temp, "not-a-repo");
    mkdirSync(empty);
    expect(gate(empty, "pull_request")).toBe("run=true");
  });

  it("fails the job on an invalid pattern instead of skipping", () => {
    expect(() => gate(database, "pull_request", "^(supabase/")).toThrow(/invalid pattern/);
  });
});
