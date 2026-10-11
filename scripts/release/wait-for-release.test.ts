import { describe, expect, it } from "vitest";
import { observe, positive, waitForRelease } from "./wait-for-release.ts";

const page = (release: string, header = release, status = 200) =>
  new Response(`<html><head><meta name="release" content="${release}"/></head></html>`, {
    status,
    headers: { "X-Release": header },
  });

/** Serves `responses` in order (the last one repeats) and advances a fake clock per sleep. */
function scripted(responses: (() => Response)[]) {
  let index = 0;
  let clock = 1_000_000;
  return {
    fetch: async () =>
      (responses[Math.min(index++, responses.length - 1)] ?? (() => new Response("")))(),
    now: () => clock,
    sleep: async (ms: number) => {
      clock += ms;
    },
  };
}

describe("waitForRelease", () => {
  it("reports the seconds from the switch until the new release answers", async () => {
    const s = scripted([() => page("r1"), () => page("r1"), () => page("r2")]);
    const result = await waitForRelease({
      ...s,
      url: "https://a.test/en/",
      release: "r2",
      since: s.now() - 500,
      timeoutMs: 60_000,
      intervalMs: 1000,
    });
    expect(result).toEqual({ release: "r2", seconds: 2.5, attempts: 3, url: "https://a.test/en/" });
  });

  it("waits until the header and the page agree (pointer switched but old files cached)", async () => {
    const s = scripted([() => page("r1", "r2"), () => page("r2")]);
    const result = await waitForRelease({
      ...s,
      url: "u",
      release: "r2",
      timeoutMs: 60_000,
      intervalMs: 1000,
    });
    expect(result.attempts).toBe(2);
  });

  it("keeps polling through errors and non-200 answers", async () => {
    const s = scripted([
      () => {
        throw new Error("ECONNRESET");
      },
      () => page("r2", "r2", 503),
      () => page("r2"),
    ]);
    const lines: string[] = [];
    const result = await waitForRelease({
      ...s,
      url: "u",
      release: "r2",
      timeoutMs: 60_000,
      intervalMs: 1000,
      log: (l) => lines.push(l),
    });
    expect(result.attempts).toBe(3);
    expect(lines.join("\n")).toContain("ECONNRESET");
  });

  it("gives up after the timeout with the last thing it saw", async () => {
    const s = scripted([() => page("r1")]);
    await expect(
      waitForRelease({ ...s, url: "u", release: "r2", timeoutMs: 5000, intervalMs: 1000 }),
    ).rejects.toThrow(/not served after 5s \(HTTP 200, X-Release r1, meta r1\)/);
  });

  it("reads the release from the header and the meta tag", async () => {
    expect(await observe(async () => page("r9"), "u")).toEqual({
      status: 200,
      header: "r9",
      meta: "r9",
    });
    expect(await observe(async () => new Response("no meta"), "u")).toEqual({
      status: 200,
      header: null,
      meta: null,
    });
  });

  it.each(["abc", "0", "-5", "", undefined])("rejects %j as a timeout", (value) => {
    expect(() => positive("--timeout", value)).toThrow(/--timeout must be a positive number/);
  });
});

describe("password-protected demos (--header-only)", () => {
  const gate = (release: string) =>
    new Response("<form>password</form>", { status: 200, headers: { "X-Release": release } });

  it("accepts the router's X-Release on the password form", async () => {
    const s = scripted([() => gate("r1"), () => gate("r2")]);
    const result = await waitForRelease({
      ...s,
      url: "https://a.test/en/",
      release: "r2",
      timeoutMs: 60_000,
      intervalMs: 1000,
      headerOnly: true,
    });
    expect(result.attempts).toBe(2);
  });

  it("without it, a password form never counts as the release", async () => {
    const s = scripted([() => gate("r2")]);
    await expect(
      waitForRelease({
        ...s,
        url: "https://a.test/en/",
        release: "r2",
        timeoutMs: 3_000,
        intervalMs: 1000,
      }),
    ).rejects.toThrow("not served");
  });
});
