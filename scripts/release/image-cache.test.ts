// Runs image-cache.sh against a stub `aws` first on PATH (as upload-release.test.ts does): pull
// copies only the requested folders; push never overwrites and writes meta.json last.
import { spawnSync } from "node:child_process";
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

const SCRIPT = fileURLToPath(new URL("./image-cache.sh", import.meta.url));
const SHA1 = "1".repeat(64);
const SHA2 = "2".repeat(64);

// A tiny R2: objects are files under $STUB_R2. Logs every call to $AWS_LOG.
const STUB_AWS = `#!/usr/bin/env bash
echo "$*" >> "$AWS_LOG"
args=("$@")
get() { local i; for ((i=0; i<\${#args[@]}; i++)); do [[ \${args[i]} == "$1" ]] && echo "\${args[i+1]}"; done; }
case "$1 $2" in
  "s3api list-objects-v2")
    found=$(cd "$STUB_R2" 2>/dev/null && ls -d image-cache/*/ 2>/dev/null | tr '\\n' '\\t')
    echo "\${found:-None}"; exit 0 ;;
  "s3 cp")
    src=$3; dst=$4
    if [[ $src == s3://* ]]; then
      key=\${src#s3://bucket/}
      [[ -d $STUB_R2/$key ]] && mkdir -p "$dst" && cp -R "$STUB_R2/$key." "$dst"
    else
      key=\${dst#s3://bucket/}; mkdir -p "$STUB_R2/$key"
      (cd "$src" && find . -type f ! -name meta.json ! -path './og/*' | while read -r f; do mkdir -p "$STUB_R2/$key/$(dirname "$f")"; cp "$f" "$STUB_R2/$key/$f"; done)
    fi
    exit 0 ;;
  "s3api head-object")
    [[ -f $STUB_R2/$(get --key) ]] && exit 0 || exit 254 ;;
  "s3api put-object")
    key=$(get --key)
    if [[ -f $STUB_R2/$key ]]; then echo "An error occurred (PreconditionFailed) when calling the PutObject operation" >&2; exit 254; fi
    mkdir -p "$(dirname "$STUB_R2/$key")"; cp "$(get --body)" "$STUB_R2/$key"; exit 0 ;;
esac
echo "unexpected aws call: $*" >&2
exit 99
`;

let root: string;
const r2 = (key: string) => join(root, "r2", key);

function put(path: string, content: string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function run(...args: string[]) {
  const result = spawnSync("bash", [SCRIPT, ...args], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${join(root, "bin")}:${process.env.PATH ?? ""}`,
      R2_ACCOUNT_ID: "acc",
      R2_BUCKET: "bucket",
      AWS_ACCESS_KEY_ID: "test",
      AWS_SECRET_ACCESS_KEY: "test",
      AWS_LOG: join(root, "aws.log"),
      STUB_R2: join(root, "r2"),
    },
  });
  const log = existsSync(join(root, "aws.log")) ? readFileSync(join(root, "aws.log"), "utf8") : "";
  return { ...result, log };
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "image-cache-"));
  mkdirSync(join(root, "bin"));
  mkdirSync(join(root, "r2"));
  writeFileSync(join(root, "bin", "aws"), STUB_AWS);
  chmodSync(join(root, "bin", "aws"), 0o755);
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("image-cache.sh pull", () => {
  it("copies only the folders of the listed originals", () => {
    put(r2(`image-cache/v1/${SHA1}/meta.json`), "{}");
    put(r2(`image-cache/v1/${SHA1}/640.avif`), "a");
    put(r2(`image-cache/v1/${SHA2}/meta.json`), "{}");
    put(join(root, "hashes.txt"), `${SHA1}\n`);
    const result = run("pull", join(root, "cache"), join(root, "hashes.txt"));
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Pulled 1 cached photo folders.");
    expect(readFileSync(join(root, "cache", "v1", SHA1, "640.avif"), "utf8")).toBe("a");
    expect(existsSync(join(root, "cache", "v1", SHA2))).toBe(false);
  });

  it("refuses a hashes file with anything but SHA-256 values", () => {
    put(join(root, "hashes.txt"), "../../etc\n");
    const result = run("pull", join(root, "cache"), join(root, "hashes.txt"));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("invalid hash");
  });
});

describe("image-cache.sh push", () => {
  it("uploads a new folder's files first and its meta.json last", () => {
    put(join(root, "cache", "v1", SHA1, "640.avif"), "a");
    put(join(root, "cache", "v1", SHA1, "og", "500-500.jpg"), "og");
    put(join(root, "cache", "v1", SHA1, "meta.json"), "{}");
    const result = run("push", join(root, "cache"));
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Pushed 1 new photo folders.");
    expect(readFileSync(r2(`image-cache/v1/${SHA1}/640.avif`), "utf8")).toBe("a");
    expect(readFileSync(r2(`image-cache/v1/${SHA1}/og/500-500.jpg`), "utf8")).toBe("og");
    const lines = result.log.trim().split("\n");
    expect(lines.at(-1)).toMatch(/put-object .*meta\.json.*--if-none-match \*/);
  });

  it("never overwrites a cached folder but adds a new preview to it", () => {
    put(r2(`image-cache/v1/${SHA1}/meta.json`), "remote");
    put(r2(`image-cache/v1/${SHA1}/640.avif`), "remote");
    put(join(root, "cache", "v1", SHA1, "640.avif"), "local");
    put(join(root, "cache", "v1", SHA1, "og", "250-750.jpg"), "new preview");
    put(join(root, "cache", "v1", SHA1, "meta.json"), "local");
    const result = run("push", join(root, "cache"));
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Pushed 0 new photo folders.");
    expect(readFileSync(r2(`image-cache/v1/${SHA1}/640.avif`), "utf8")).toBe("remote");
    expect(readFileSync(r2(`image-cache/v1/${SHA1}/meta.json`), "utf8")).toBe("remote");
    expect(readFileSync(r2(`image-cache/v1/${SHA1}/og/250-750.jpg`), "utf8")).toBe("new preview");
  });

  it("skips half-built folders and refuses symbolic links", () => {
    put(join(root, "cache", "v1", `.tmp-${SHA1}-123`, "640.avif"), "partial");
    put(join(root, "cache", "v1", SHA2, "640.avif"), "no meta yet");
    expect(run("push", join(root, "cache")).stdout).toContain("Pushed 0 new photo folders.");
    symlinkSync("/etc/hosts", join(root, "cache", "v1", SHA2, "leak.jpg"));
    const result = run("push", join(root, "cache"));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("symbolic links");
  });
});
