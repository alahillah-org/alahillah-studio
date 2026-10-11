// Regression test for test caching (P1-01): internal packages are consumed as TypeScript source,
// so a package's `test` hash must include its internal dependencies' sources. Before the fix a
// change in packages/i18n left @alahillah/site-renderer#test cached.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const root = new URL("../../../", import.meta.url);

function dryRun() {
  const out = execFileSync("pnpm", ["exec", "turbo", "run", "test", "--dry=json"], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  return JSON.parse(out).tasks;
}

function internalDependencies(directory) {
  const manifest = JSON.parse(readFileSync(new URL(`${directory}/package.json`, root), "utf8"));
  const all = { ...manifest.dependencies, ...manifest.devDependencies };
  return Object.keys(all).filter((name) => String(all[name]).startsWith("workspace:"));
}

describe("turbo test task graph", () => {
  const tasks = dryRun();
  const byId = new Map(tasks.map((task) => [task.taskId, task]));
  const tests = tasks.filter((task) => task.task === "test");

  it("finds the workspace test tasks", () => {
    expect(tests.map((task) => task.package)).toContain("@alahillah/site-renderer");
  });

  it.each(tests.map((task) => [task.package, task]))(
    "%s#test depends on its internal dependencies through transit",
    (name, task) => {
      expect(task.dependencies).toContain(`${name}#transit`);
      const transit = byId.get(`${name}#transit`);
      const expected = internalDependencies(task.directory).map((dep) => `${dep}#transit`);
      expect([...(transit?.dependencies ?? [])].sort()).toEqual(expected.sort());
    },
  );

  it("hashes the sites/ folder and the package's own files into the site-renderer tests", () => {
    const files = Object.keys(byId.get("@alahillah/site-renderer#test")?.inputs ?? {});
    expect(files.some((file) => file.startsWith("../../sites/"))).toBe(true);
    // lib/routes.ts replaced the P0-03 lib/site.ts in P1-10.
    expect(files).toContain("lib/routes.ts");
  });
});
