// Tests for the small release helpers: target settings, release ids and changed sites.
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { changedSites } from "./changed-sites.ts";
import { releaseId } from "./release-id.ts";
import { envLines, target, TARGETS } from "./targets.ts";

const SHA = "0123456789abcdef0123456789abcdef01234567";

describe("targets", () => {
  it("loads the dev target into the environment", () => {
    expect(envLines(TARGETS.dev)).toContain("KV_NAMESPACE_ID=832e277a21044de3a70099e150268a5a");
    expect(envLines(TARGETS.dev)).toContain("R2_BUCKET=alahillah-sites-dev");
  });

  it("fails closed for production until the launch gate", () => {
    expect(() => envLines(TARGETS.production)).toThrow("launch gate");
  });

  it("refuses an unknown target", () => {
    expect(() => target("staging")).toThrow("dev or production");
  });
});

describe("releaseId", () => {
  it("is time, short commit, run id and attempt", () => {
    expect(
      releaseId({
        now: new Date("2026-10-11T08:09:10.123Z"),
        commit: SHA,
        runId: "123456",
        attempt: "2",
      }),
    ).toBe("20261011T080910Z-0123456-123456-2");
  });

  it("adds the matrix index, so two sites of one run never share an id", () => {
    const at = {
      now: new Date("2026-10-11T08:09:10Z"),
      commit: SHA,
      runId: "123456",
      attempt: "1",
    };
    expect(releaseId({ ...at, index: "0" })).toBe("20261011T080910Z-0123456-123456-1-0");
    expect(releaseId({ ...at, index: "1" })).not.toBe(releaseId({ ...at, index: "0" }));
    expect(() => releaseId({ ...at, index: "-1" })).toThrow("invalid matrix index");
  });

  it.each([
    [{ commit: "main" }, "invalid commit"],
    [{ runId: "0" }, "invalid run id"],
    [{ runId: "" }, "invalid run id"],
    [{ attempt: "x" }, "invalid run attempt"],
  ])("refuses %j", (change, message) => {
    expect(() =>
      releaseId({ now: new Date(), commit: SHA, runId: "1", attempt: "1", ...change }),
    ).toThrow(message);
  });
});

describe("changedSites", () => {
  function repo(...slugs: string[]) {
    const root = mkdtempSync(join(tmpdir(), "changed-"));
    for (const slug of slugs) {
      mkdirSync(join(root, "sites", slug), { recursive: true });
      writeFileSync(join(root, "sites", slug, "site.json"), "{}");
    }
    return root;
  }

  it("lists each changed site once, sorted, skipping sites that were deleted", () => {
    const root = repo("palm", "bright-clean");
    const paths = [
      "sites/palm/pages/home.json",
      "sites/palm/site.json",
      "sites/bright-clean/site.json",
      "sites/gone/site.json",
      "sites/README.md",
      "docs/x.md",
    ];
    expect(changedSites(paths.join("\0"), root)).toEqual(["bright-clean", "palm"]);
  });

  it("refuses a folder name that is not a slug (it comes from an untrusted branch)", () => {
    expect(() => changedSites("sites/$(id)/site.json", repo())).toThrow("invalid site folder");
    expect(() => changedSites("sites/Palm/site.json", repo())).toThrow("invalid site folder");
  });

  it("refuses slugs that would collide with dev live hosts", () => {
    expect(() => changedSites("sites/live-palm/site.json", repo("live-palm"))).toThrow("reserved");
  });

  it("refuses our own host names on the preview domain", () => {
    expect(() => changedSites("sites/www/site.json", repo("www"))).toThrow('"www" is reserved');
    expect(() => changedSites("sites/api/pages/home.json", repo("api"))).toThrow("reserved");
  });

  it("refuses an unreasonable number of sites in one push", () => {
    const slugs = Array.from({ length: 21 }, (_, i) => `site-${i}`);
    expect(() =>
      changedSites(slugs.map((s) => `sites/${s}/site.json`).join("\0"), repo(...slugs)),
    ).toThrow("at most 20");
  });
});
