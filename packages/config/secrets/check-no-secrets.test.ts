// scripts/check-no-secrets.mjs end to end, in throwaway git repositories. The fake key is assembled
// at run time, so this file never contains one.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const SCRIPT = fileURLToPath(new URL("../../../scripts/check-no-secrets.mjs", import.meta.url));
const KEY = ["sb_", "secret_", "x".repeat(32)].join("");
const temp = mkdtempSync(join(tmpdir(), "check-no-secrets-"));
let repos = 0;

afterAll(() => rmSync(temp, { recursive: true, force: true }));

function git(cwd: string, ...args: string[]): void {
  execFileSync(
    "git",
    ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args],
    { cwd },
  );
}

/** A repository with `files` written to disk (nothing staged). */
function repo(files: Record<string, string>): string {
  const cwd = join(temp, `repo-${(repos += 1)}`);
  mkdirSync(cwd);
  git(cwd, "init", "--quiet");
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(cwd, name)), { recursive: true });
    writeFileSync(join(cwd, name), content);
  }
  return cwd;
}

function scan(cwd: string, ...args: string[]) {
  const result = spawnSync("node", [SCRIPT, ...args], { cwd, encoding: "utf8" });
  return { status: result.status, stderr: result.stderr };
}

describe("check-no-secrets --all", () => {
  it("scans files with Arabic names", () => {
    // git quotes non-ASCII names unless -z is used; the quoted name was silently skipped.
    const cwd = repo({ "ملف.txt": KEY, "plain.txt": "clean" });
    const { status, stderr } = scan(cwd, "--all");
    expect(status).toBe(1);
    expect(stderr).toContain("ملف.txt: looks like a Supabase secret key");
  });

  it("blocks a force-added .env in a folder with an Arabic name", () => {
    const cwd = repo({ "مجلد/.env": "A=1" });
    git(cwd, "add", "--force", "مجلد/.env");
    expect(scan(cwd, "--all").stderr).toContain("مجلد/.env: secret file must never be committed");
  });

  it("blocks a tracked symlink named .env", () => {
    const cwd = repo({ "config/values.txt": "A=1" });
    symlinkSync("config/values.txt", join(cwd, ".env"));
    git(cwd, "add", "--force", ".env");
    expect(scan(cwd, "--all").stderr).toContain(".env: secret file must never be committed");
  });

  it("passes when a tracked file was deleted from the working tree", () => {
    const cwd = repo({ "a.txt": "clean", "b.txt": "clean" });
    git(cwd, "add", ".");
    unlinkSync(join(cwd, "b.txt"));
    expect(scan(cwd, "--all")).toEqual({ status: 0, stderr: "" });
  });
});

describe("check-no-secrets --staged", () => {
  it("scans what the commit will contain, not the working tree", () => {
    const cwd = repo({ "a.txt": KEY });
    git(cwd, "add", "a.txt");
    writeFileSync(join(cwd, "a.txt"), "cleaned up on disk only");
    expect(scan(cwd, "--staged").status).toBe(1);

    const clean = repo({ "a.txt": "clean" });
    git(clean, "add", "a.txt");
    writeFileSync(join(clean, "a.txt"), KEY); // not staged, so not committed
    expect(scan(clean, "--staged").status).toBe(0);
  });

  it.each(["--dash.txt", "0:x", "ملف.txt", "with space.txt"])("scans a file named %s", (name) => {
    // "--dash.txt" was dropped as an option and "0:x" read as git's stage syntax.
    const cwd = repo({ [name]: KEY });
    git(cwd, "add", "--", name);
    const { status, stderr } = scan(cwd, "--staged");
    expect(status).toBe(1);
    expect(stderr).toContain(`${name}: looks like a Supabase secret key`);
  });

  it("scans a moved file under its new name", () => {
    const cwd = repo({ "a.txt": KEY });
    git(cwd, "add", "a.txt");
    git(cwd, "commit", "--quiet", "-m", "base");
    git(cwd, "mv", "a.txt", "b.txt");
    expect(scan(cwd, "--staged").stderr).toContain("b.txt: looks like");
  });

  it("passes a commit that only deletes files", () => {
    const cwd = repo({ "a.txt": "clean" });
    git(cwd, "add", "a.txt");
    git(cwd, "commit", "--quiet", "-m", "base");
    git(cwd, "rm", "--quiet", "a.txt");
    expect(scan(cwd, "--staged").status).toBe(0);
  });
});

describe("check-no-secrets <paths>", () => {
  it("scans every file under a directory", () => {
    const cwd = repo({ "dist/assets/index.js": `const k = "${KEY}";`, "dist/index.html": "ok" });
    expect(scan(cwd, "--", "dist").stderr).toContain(
      `${join("dist", "assets", "index.js")}: looks like`,
    );
  });

  it("fails when a path is missing or there is nothing to scan", () => {
    // A missing build folder used to pass with nothing scanned.
    const cwd = repo({});
    expect(scan(cwd, "--", "dist").stderr).toContain("dist: listed but not found");
    mkdirSync(join(cwd, "empty"));
    expect(scan(cwd, "--", "empty").stderr).toContain("no files to scan");
  });

  it("rejects unknown options and an empty argument list", () => {
    const cwd = repo({});
    expect(scan(cwd, "--staged-only").status).toBe(2);
    expect(scan(cwd).status).toBe(2);
  });
});
