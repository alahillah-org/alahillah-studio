import { describe, expect, it } from "vitest";
import { dockerRunArgs, parseArgs, staleServers, turboCommand } from "./run.ts";

describe("parseArgs", () => {
  it("passes options to turbo and everything after -- to Playwright", () => {
    expect(parseArgs(["--filter=@alahillah/studio", "--", "--grep", "home"])).toEqual({
      update: false,
      turboArgs: ["--filter=@alahillah/studio"],
      playwrightArgs: ["--grep", "home"],
    });
  });

  it("turns --update into a byte-exact baseline rewrite", () => {
    expect(parseArgs(["--update"])).toEqual({
      update: true,
      turboArgs: [],
      playwrightArgs: ["--update-snapshots=all"],
    });
  });

  it.each([["-u"], ["--update-snapshots"], ["--update-snapshots=changed"], ["-u", "all"]])(
    "counts Playwright's own %s as writing baselines",
    (...flags) => {
      expect(parseArgs(["--", ...flags]).update).toBe(true);
    },
  );
});

describe("turboCommand", () => {
  it("runs apps one at a time, keeps going when one fails, and passes Playwright options last", () => {
    expect(turboCommand(parseArgs(["--filter=@alahillah/studio", "--", "--grep", "home"]))).toEqual(
      [
        "exec",
        "turbo",
        "run",
        "e2e",
        "--continue",
        "--concurrency=1",
        "--filter=@alahillah/studio",
        "--",
        "--grep",
        "home",
      ],
    );
  });
});

describe("dockerRunArgs", () => {
  const args = dockerRunArgs({
    name: "alahillah-e2e-1",
    port: 41234,
    token: "abc",
    coreDir: "/repo/node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core",
    image: "mcr.microsoft.com/playwright:v1.63.0-noble@sha256:0",
    platform: "linux/amd64",
  });

  it("labels the container and keeps it out of the host's IPC namespace", () => {
    expect(args).toContain("--label=alahillah.e2e");
    expect(args).not.toContain("--ipc=host");
  });

  it("publishes the server on the loopback interface only", () => {
    expect(args).toContain("--publish=127.0.0.1:41234:3000");
    expect(args.some((arg) => arg.startsWith("--publish=0.0.0.0") || arg === "-p")).toBe(false);
  });

  it("mounts playwright-core read-only and runs it as pwuser on the pinned platform", () => {
    expect(args).toContain(
      "--volume=/repo/node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core:/opt/playwright-core:ro",
    );
    expect(args).toContain("--user=pwuser");
    expect(args).toContain("--platform=linux/amd64");
    expect(args.slice(-6)).toEqual([
      "node",
      "/opt/playwright-core/cli.js",
      "run-server",
      "--port=3000",
      "--host=0.0.0.0",
      "--path=/abc",
    ]);
  });
});

describe("staleServers", () => {
  it("picks the servers whose runner process is gone and keeps running ones", () => {
    const running = new Set([200]);
    const names = ["alahillah-e2e-100", "alahillah-e2e-200", "alahillah-e2e-x", "other-300"];
    expect(staleServers(names, (pid) => running.has(pid))).toEqual(["alahillah-e2e-100"]);
  });
});
