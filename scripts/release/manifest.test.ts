import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildManifest } from "./manifest.ts";

const sha = (text: string) => createHash("sha256").update(text).digest("hex");

describe("buildManifest", () => {
  it("lists every file with size and SHA-256, sorted by path with / separators", () => {
    const dir = mkdtempSync(join(tmpdir(), "manifest-"));
    mkdirSync(join(dir, "ar", "about"), { recursive: true });
    writeFileSync(join(dir, "robots.txt"), "User-agent: *");
    writeFileSync(join(dir, "ar", "about", "index.html"), "<html dir=rtl>");
    expect(buildManifest(dir)).toEqual([
      { path: "ar/about/index.html", size: 14, sha256: sha("<html dir=rtl>") },
      { path: "robots.txt", size: 13, sha256: sha("User-agent: *") },
    ]);
  });

  it("refuses a symbolic link", () => {
    const dir = mkdtempSync(join(tmpdir(), "manifest-"));
    symlinkSync("/etc/hosts", join(dir, "leak.txt"));
    expect(() => buildManifest(dir)).toThrow("is a symbolic link");
  });
});
