// Runs upload-release.sh against a stub `aws` placed first on PATH, so the never-overwrite rules
// are tested without touching R2: refuse a used prefix, refuse a mismatched upload, write the
// completion marker only with If-None-Match: *, and refuse symbolic links.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = fileURLToPath(new URL("./upload-release.sh", import.meta.url));

// Answers the calls upload-release.sh makes, from the export folder ($STUB_OUT) and the
// STUB_* switches, and logs every call to $AWS_LOG.
const STUB_AWS = `#!/usr/bin/env bash
echo "$*" >> "$AWS_LOG"
case "$1 $2" in
  "configure set" | "s3 cp") exit 0 ;;
  "s3api list-objects-v2")
    prefix=""; query=""
    while [[ $# -gt 0 ]]; do
      case $1 in --prefix) prefix=$2; shift ;; --query) query=$2; shift ;; esac
      shift
    done
    if [[ $query == 'Contents[0].Key' ]]; then echo "\${STUB_FIRST_KEY:-None}"; exit 0; fi
    (cd "$STUB_OUT" && find . -type f | sed 's#^\\./##' | while IFS= read -r f; do
      printf '%s%s\\t%s\\n' "$prefix" "$f" "$(wc -c <"$f" | tr -d ' ')"
    done)
    if [[ -n \${STUB_EXTRA_REMOTE:-} ]]; then printf '%s%s\\t1\\n' "$prefix" "$STUB_EXTRA_REMOTE"; fi
    exit 0 ;;
  "s3api put-object")
    while [[ $# -gt 0 ]]; do
      if [[ $1 == --body ]]; then cp "$2" "$MARKER_COPY"; fi
      shift
    done
    exit "\${STUB_PUT_EXIT:-0}" ;;
esac
echo "unexpected aws call: $*" >&2
exit 99
`;

let root: string;

function write(file: string, content: string) {
  const full = join(root, "out", file);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

function upload(env: Record<string, string> = {}) {
  const result = spawnSync("bash", [SCRIPT, join(root, "out"), "sample", "r1", "first release"], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${join(root, "bin")}:${process.env.PATH ?? ""}`,
      R2_ACCOUNT_ID: "acc",
      R2_BUCKET: "bucket",
      AWS_ACCESS_KEY_ID: "test",
      AWS_SECRET_ACCESS_KEY: "test",
      AWS_LOG: join(root, "aws.log"),
      MARKER_COPY: join(root, "marker.json"),
      STUB_OUT: join(root, "out"),
      GITHUB_OUTPUT: "",
      RELEASE_KIND: "demo",
      ...env,
    },
  });
  const log = existsSync(join(root, "aws.log")) ? readFileSync(join(root, "aws.log"), "utf8") : "";
  return { status: result.status, stdout: result.stdout, stderr: result.stderr, log };
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "upload-release-"));
  mkdirSync(join(root, "bin"));
  writeFileSync(join(root, "bin", "aws"), STUB_AWS);
  chmodSync(join(root, "bin", "aws"), 0o755);
  write("en/index.html", "<html>en</html>");
  write("_next/static/chunks/__next.$d$locale.txt", "1:payload");
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("upload-release.sh", () => {
  it("uploads to a new prefix, then writes the marker only if it does not exist", () => {
    const { status, log } = upload({ DEFAULT_LOCALE: "ar" });
    expect(status).toBe(0);
    expect(log).toContain("s3 cp");
    expect(log).toMatch(
      /s3 cp \S+ s3:\/\/bucket\/sites\/sample\/r1\/ --recursive .*--no-follow-symlinks/,
    );
    expect(log).toMatch(
      /put-object --bucket bucket --key sites\/sample\/\.releases\/r1\.json .*--if-none-match \*/,
    );
    expect(log.indexOf("s3 cp")).toBeLessThan(log.indexOf("put-object"));
    const marker = JSON.parse(readFileSync(join(root, "marker.json"), "utf8"));
    expect(marker).toMatchObject({
      slug: "sample",
      release: "r1",
      defaultLocale: "ar",
      note: "first release",
      kind: "demo",
      files: 2,
    });
    expect(marker.manifest).toEqual([
      {
        path: "_next/static/chunks/__next.$d$locale.txt",
        size: 9,
        sha256: createHash("sha256").update("1:payload").digest("hex"),
      },
      {
        path: "en/index.html",
        size: 15,
        sha256: createHash("sha256").update("<html>en</html>").digest("hex"),
      },
    ]);
  });

  it("prints the marker in a dry run without any aws call or credential", () => {
    const { status, stdout, log } = upload({
      DRY_RUN: "1",
      AWS_ACCESS_KEY_ID: "",
      AWS_SECRET_ACCESS_KEY: "",
      RELEASE_KIND: "production",
    });
    expect(status).toBe(0);
    expect(log).toBe("");
    expect(stdout).toContain("Dry run: would upload 2 files");
    expect(stdout).toContain('"kind": "production"');
  });

  it("refuses a release prefix that already has objects, before uploading anything", () => {
    const { status, stderr, log } = upload({ STUB_FIRST_KEY: "sites/sample/r1/en/index.html" });
    expect(status).toBe(1);
    expect(stderr).toContain("refusing to overwrite a release");
    expect(log).not.toContain("s3 cp");
    expect(log).not.toContain("put-object");
  });

  it("writes no marker when the uploaded objects differ from the export", () => {
    const { status, stderr, log } = upload({ STUB_EXTRA_REMOTE: "stray.txt" });
    expect(status).toBe(1);
    expect(stderr).toContain("differ from the export");
    expect(log).not.toContain("put-object");
  });

  it("fails when the marker already exists (If-None-Match refused)", () => {
    const { status, stderr } = upload({ STUB_PUT_EXIT: "254" });
    expect(status).toBe(1);
    expect(stderr).toContain("could not write sites/sample/.releases/r1.json");
  });

  it("refuses an export that contains a symbolic link, before any aws call", () => {
    symlinkSync("/etc/hosts", join(root, "out", "en", "leak.txt"));
    const { status, stderr, log } = upload();
    expect(status).toBe(1);
    expect(stderr).toContain("contains symbolic links");
    expect(log).toBe("");
  });

  it.each([
    ["an unknown default locale", { DEFAULT_LOCALE: "fr" }, "invalid default locale"],
    ["an unknown release kind", { RELEASE_KIND: "live" }, "invalid release kind"],
  ])("refuses %s", (_label, env, message) => {
    const { status, stderr, log } = upload(env);
    expect(status).toBe(1);
    expect(stderr).toContain(message);
    expect(log).toBe("");
  });
});
