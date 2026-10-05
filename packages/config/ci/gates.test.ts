// The path gates in the e2e and db-tests workflows (scripts/ci/affected.sh) are allow-lists: a path
// they miss turns a required check green without running it. These tests fail when the gates stop
// covering what the jobs test, e.g. a workspace gains an `e2e` script.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const root = new URL("../../../", import.meta.url);

/** The regex a workflow passes to affected.sh. */
function gate(workflow: string): RegExp {
  const text = readFileSync(new URL(`.github/workflows/${workflow}`, root), "utf8");
  const pattern = /scripts\/ci\/affected\.sh '([^']+)'/.exec(text)?.[1];
  if (!pattern) throw new Error(`${workflow} has no affected.sh gate`);
  return new RegExp(pattern);
}

/** Workspace folders (apps/*, packages/*) whose package.json has `script`. */
function workspacesWith(script: string): string[] {
  return ["apps", "packages"].flatMap((group) =>
    readdirSync(new URL(`${group}/`, root))
      .map((name) => `${group}/${name}`)
      .filter((folder) => existsSync(new URL(`${folder}/package.json`, root)))
      .filter((folder) => {
        const manifest = JSON.parse(readFileSync(new URL(`${folder}/package.json`, root), "utf8"));
        return script in (manifest.scripts ?? {});
      }),
  );
}

// Files that change how every job installs and runs.
const TOOLCHAIN = ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", ".nvmrc", ".npmrc"];

describe("e2e path gate", () => {
  const e2e = gate("e2e.yml");

  it.each(workspacesWith("e2e"))("covers %s, which has e2e tests", (folder) => {
    expect(`${folder}/package.json`).toMatch(e2e);
    expect(`${folder}/e2e/home.spec.ts`).toMatch(e2e);
  });

  it.each([
    ...TOOLCHAIN,
    "turbo.json",
    "tsconfig.base.json",
    "packages/i18n/src/index.ts",
    "scripts/ci/affected.sh",
    ".github/workflows/e2e.yml",
  ])("covers %s", (file) => {
    expect(file).toMatch(e2e);
  });

  it("skips documentation-only changes", () => {
    expect("docs/testing.md").not.toMatch(e2e);
  });
});

describe("db-tests path gate", () => {
  const db = gate("db-tests.yml");

  it.each(workspacesWith("test:db"))("covers %s, which has database tests", (folder) => {
    expect(`${folder}/package.json`).toMatch(db);
    expect(`${folder}/src/index.ts`).toMatch(db);
  });

  it.each([
    ...TOOLCHAIN,
    "supabase/migrations/20261004000000_x.sql",
    "supabase/tests/database/01-x.test.sql",
    "supabase/tests/e2e/x.test.mjs",
    "supabase/config.toml",
    "scripts/db/submit-request-concurrency.mjs",
    // The registry's request transitions are checked against the database (packages/data test:db).
    "packages/modules/src/index.ts",
    "scripts/ci/affected.sh",
    ".github/workflows/db-tests.yml",
  ])("covers %s", (file) => {
    expect(file).toMatch(db);
  });

  it("skips documentation-only changes", () => {
    expect("docs/testing.md").not.toMatch(db);
  });
});
