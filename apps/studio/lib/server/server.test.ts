import { mkdirSync, mkdtempSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseStatus } from "./git.ts";
import { createDesignFolder, designDir, removeDesignFolder, UnsafePathError } from "./paths.ts";
import { runSteps, StepError } from "./steps.ts";

const scratchRoot = () => mkdtempSync(path.join(tmpdir(), "studio-paths-"));

describe("designDir (acceptance criterion 5)", () => {
  it("accepts slugs and resolves inside sites/ or templates/", () => {
    const root = scratchRoot();
    expect(designDir(root, "sites", "bright-clean")).toBe(path.join(root, "sites", "bright-clean"));
    expect(designDir(root, "templates", "cleaning-2")).toBe(
      path.join(root, "templates", "cleaning-2"),
    );
  });

  it.each([
    "../etc",
    "..",
    ".",
    "sites/../../x",
    "a/b",
    "a\\b",
    "/etc/passwd",
    "Bright",
    "bright_clean",
    "-bright",
    "a--b",
    "",
    " bright",
    "bright%2F..",
    "x".repeat(64),
    "برايت",
  ])("refuses %j", (name) => {
    expect(() => designDir(scratchRoot(), "sites", name)).toThrow(UnsafePathError);
  });

  it("refuses non-strings and symlinked design folders", () => {
    const root = scratchRoot();
    expect(() => designDir(root, "sites", 42)).toThrow(UnsafePathError);
    mkdirSync(path.join(root, "sites"));
    symlinkSync(tmpdir(), path.join(root, "sites", "linked"));
    expect(() => designDir(root, "sites", "linked")).toThrow(/symlink/);
  });
});

describe("createDesignFolder", () => {
  it("builds in a temporary folder and moves it into place", async () => {
    const root = scratchRoot();
    const dir = await createDesignFolder(root, "sites", "new-site", async (temp) => {
      expect(path.basename(temp)).toBe("new-site");
      writeFileSync(path.join(temp, "site.json"), "{}");
    });
    expect(readdirSync(dir)).toEqual(["site.json"]);
    expect(readdirSync(path.join(root, "sites"))).toEqual(["new-site"]);
  });

  it("leaves nothing behind when filling fails, and never overwrites", async () => {
    const root = scratchRoot();
    await expect(
      createDesignFolder(root, "sites", "broken", async () => {
        throw new Error("disk full");
      }),
    ).rejects.toThrow("disk full");
    expect(readdirSync(path.join(root, "sites"))).toEqual([]);
    await createDesignFolder(root, "sites", "taken", async () => undefined);
    await expect(createDesignFolder(root, "sites", "taken", async () => undefined)).rejects.toThrow(
      /already exists/,
    );
    removeDesignFolder(root, "sites", "taken");
    expect(readdirSync(path.join(root, "sites"))).toEqual([]);
  });
});

describe("runSteps (compensation)", () => {
  const recorder = () => {
    const log: string[] = [];
    const step = (name: string, fail = false) => ({
      name,
      run: async () => {
        if (fail) throw new Error(`${name} broke`);
        log.push(`run ${name}`);
      },
      undo: async () => {
        log.push(`undo ${name}`);
      },
    });
    return { log, step };
  };

  it("runs every step in order", async () => {
    const { log, step } = recorder();
    await runSteps([step("company"), step("site"), step("files")]);
    expect(log).toEqual(["run company", "run site", "run files"]);
  });

  it.each([0, 1, 2, 3])(
    "undoes what was done, newest first, when step %i fails",
    async (failAt) => {
      const { log, step } = recorder();
      const names = ["company", "site", "files", "catalog"];
      const steps = names.map((name, index) => step(name, index === failAt));
      const error = await runSteps(steps).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(StepError);
      expect((error as StepError).step).toBe(names[failAt]);
      const done = names.slice(0, failAt);
      expect(log).toEqual([
        ...done.map((n) => `run ${n}`),
        ...done.reverse().map((n) => `undo ${n}`),
      ]);
    },
  );

  it("also undoes a step that failed part-way, when it says so", async () => {
    const log: string[] = [];
    await runSteps([
      {
        name: "company",
        run: async () => undefined,
        undo: async () => void log.push("undo company"),
      },
      {
        name: "catalog",
        undoIfFailed: true,
        run: async () => {
          log.push("wrote categories");
          throw new Error("services refused");
        },
        undo: async () => void log.push("undo catalog"),
      },
    ]).catch(() => undefined);
    expect(log).toEqual(["wrote categories", "undo catalog", "undo company"]);
  });

  it("reports an undo that fails too, and still runs the others", async () => {
    const log: string[] = [];
    const error = await runSteps([
      {
        name: "company",
        run: async () => undefined,
        undo: async () => void log.push("undo company"),
      },
      {
        name: "site",
        run: async () => undefined,
        undo: async () => {
          throw new Error("network down");
        },
      },
      {
        name: "files",
        run: async () => {
          throw new Error("disk full");
        },
      },
    ]).catch((caught: unknown) => caught);
    expect((error as StepError).message).toBe(
      "files failed: disk full. Cleaning up also failed: site: network down",
    );
    expect(log).toEqual(["undo company"]);
  });
});

describe("parseStatus", () => {
  it("groups changes by design folder, marking untracked ones as new", () => {
    const output = [
      " M sites/p0-05-test/site.json",
      "?? sites/bright-clean/site.json",
      "?? sites/bright-clean/pages/home.json",
      "R  templates/cleaning/pages/b.json",
      "templates/cleaning/pages/a.json",
      " M sites/README.md",
      "",
    ].join("\0");
    expect(Object.fromEntries(parseStatus(output))).toEqual({
      "sites/p0-05-test": "changed",
      "sites/bright-clean": "new",
      "templates/cleaning": "changed",
    });
  });
});
