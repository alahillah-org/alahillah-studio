// The release pipeline rehearsed end to end in dry-run mode (P1-11 "workflow dry-run mode tested
// in CI with mocks"): the same CLIs, in the same order as demo.yml and publish.yml, on the repo's
// test site, with no credential and no network. Every write is printed instead of sent.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const ROOT = join(HERE, "..", "..");
const SITE = "p0-05-test";
const SHA = "0123456789abcdef0123456789abcdef01234567";

/** Runs a release CLI with only PATH and the GitHub run variables: no secret can leak in. */
function cli(script: string, args: string[], env: Record<string, string> = {}) {
  const command = script.endsWith(".sh") ? "bash" : process.execPath;
  const result = spawnSync(command, [join(HERE, script), ...args], {
    encoding: "utf8",
    cwd: ROOT,
    env: {
      PATH: process.env.PATH ?? "",
      GITHUB_ACTOR: "alahillah",
      GITHUB_RUN_ID: "123456",
      GITHUB_RUN_ATTEMPT: "1",
      ...env,
    },
  });
  if (result.status !== 0) throw new Error(`${script} failed:\n${result.stderr}`);
  return result;
}

describe("dry run of a demo and a publish", () => {
  it("plans, reads, names, uploads, switches and records without sending anything", () => {
    const work = mkdtempSync(join(tmpdir(), "dry-run-"));
    const siteDir = join(ROOT, "sites", SITE);

    // prepare
    cli("plan.ts", [
      "--site-dir",
      siteDir,
      "--kind",
      "demo",
      "--target",
      "dev",
      "--out",
      join(work, "plan.json"),
    ]);
    const plan = JSON.parse(readFileSync(join(work, "plan.json"), "utf8"));
    expect(plan.pointers).toEqual([{ host: `${SITE}.a-hillah.com`, type: "site", mode: "demo" }]);

    const read = cli("supabase.ts", [
      "read",
      "--dry-run",
      "--site",
      SITE,
      "--out",
      join(work, "catalog.json"),
    ]);
    expect(read.stderr).toContain('"rpc":"release_read"');
    const photos = cli("photos.ts", [
      "--dry-run",
      "--site-dir",
      siteDir,
      "--catalog",
      join(work, "catalog.json"),
      "--out-dir",
      join(work, "photos"),
      "--hashes",
      join(work, "hashes.txt"),
    ]);
    expect(JSON.parse(photos.stdout)).toEqual({ dryRun: true, photos: [] });
    const release = cli("release-id.ts", [SHA]).stdout.trim();
    expect(release).toMatch(/^\d{8}T\d{6}Z-0123456-123456-1$/);

    // build (the renderer's own snapshot step; the full export is covered by its e2e tests)
    const snapshot = join(work, "snapshot.json");
    const built = spawnSync(
      process.execPath,
      [
        join(ROOT, "apps/site-renderer/scripts/build-snapshot.ts"),
        "--site-dir",
        siteDir,
        "--catalog",
        join(work, "catalog.json"),
        "--out",
        snapshot,
        "--engine-version",
        SHA.slice(0, 7),
      ],
      { encoding: "utf8", cwd: ROOT },
    );
    expect(built.status, built.stderr).toBe(0);
    const out = join(work, "out");
    mkdirSync(join(out, "en"), { recursive: true });
    mkdirSync(join(out, "ar"), { recursive: true });
    writeFileSync(join(out, "en", "index.html"), `<meta name="release" content="${release}">`);
    writeFileSync(join(out, "ar", "index.html"), `<meta name="release" content="${release}">`);

    // publish
    const upload = cli("upload-release.sh", [out, SITE, release, "dry run"], {
      DRY_RUN: "1",
      RELEASE_KIND: "demo",
      DEFAULT_LOCALE: plan.defaultLocale,
    });
    expect(upload.stdout).toContain(`would upload 2 files`);
    expect(upload.stdout).toContain(`sites/${SITE}/.releases/${release}.json`);

    const expiresAt = new Date(Date.now() + 14 * 86_400_000).toISOString();
    const pointer = cli("pointer.ts", [
      "set",
      "--dry-run",
      "--host",
      plan.checkHost,
      "--slug",
      SITE,
      "--release",
      release,
      "--mode",
      "demo",
      "--default-locale",
      plan.defaultLocale,
      "--expires-at",
      expiresAt,
      "--note=dry run",
    ]);
    const write = JSON.parse(pointer.stderr.trim().split("\n")[0] ?? "{}");
    expect(write).toMatchObject({
      dryRun: true,
      kv: "put",
      key: `host:${SITE}.a-hillah.com`,
      value: { slug: SITE, release, mode: "demo" },
    });
    expect(Number(write.expiration)).toBeGreaterThan(Date.parse(expiresAt) / 1000);

    const record = cli("supabase.ts", [
      "record",
      "--dry-run",
      "--site",
      SITE,
      "--release",
      release,
      "--kind",
      "demo",
      "--commit",
      SHA,
      "--run-id",
      "123456",
      "--catalog",
      join(work, "catalog.json"),
      "--snapshot",
      snapshot,
    ]);
    const recorded = JSON.parse(record.stderr.trim());
    expect(recorded).toMatchObject({
      dryRun: true,
      rpc: "record_release",
      args: { site: SITE, release, kind: "demo", actor: "alahillah", engineVersion: "0123456" },
    });
    expect(recorded.args.sections).toContain("ServicesGrid@1");
  });
});
