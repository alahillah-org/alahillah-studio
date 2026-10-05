// Runs every e2e suite against the browser in the pinned Docker image (docs/testing.md):
//   pnpm e2e [turbo options] [-- playwright options]
//   pnpm e2e:update [...]   same, and rewrites screenshot baselines whose bytes changed
//
// The image runs only `playwright run-server`. The tests and the web servers (next build,
// next start, the static export) run on this machine with its node_modules, which hold native
// packages for this OS. The browser reaches them on 127.0.0.1 through `exposeNetwork`. CI runs
// the same command, so laptops and CI render with the same Chromium.
import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { DOCKER_PLATFORM, PLAYWRIGHT_IMAGE, PLAYWRIGHT_VERSION } from "./image.ts";

export type RunOptions = {
  /** The run writes screenshot baselines (`--update`, or Playwright's own -u passed after `--`). */
  update: boolean;
  turboArgs: string[];
  playwrightArgs: string[];
};

const PLAYWRIGHT_UPDATE = /^(?:-u|--update-snapshots(?:=.*)?)$/;

/** `--update` is ours; the rest go to turbo, and everything after `--` to Playwright. */
export function parseArgs(argv: readonly string[]): RunOptions {
  const split = argv.indexOf("--");
  const own = split === -1 ? [...argv] : argv.slice(0, split);
  const playwrightArgs = split === -1 ? [] : argv.slice(split + 1);
  const ours = own.includes("--update");
  // `all` rewrites a baseline only when its bytes differ, so `git status` shows any drift.
  if (ours) playwrightArgs.push("--update-snapshots=all");
  const update = ours || playwrightArgs.some((arg) => PLAYWRIGHT_UPDATE.test(arg));
  return { update, turboArgs: own.filter((arg) => arg !== "--update"), playwrightArgs };
}

export type ServerOptions = {
  name: string;
  port: number;
  token: string;
  coreDir: string;
  image: string;
  platform: string;
};

/** Label on every browser server container; its name ends with the runner's process id. */
const LABEL = "alahillah.e2e";
const NAME_PREFIX = "alahillah-e2e-";

/**
 * `docker run` arguments for the browser server. Published on the loopback interface only. No
 * `--ipc=host`: Playwright starts Chromium with --disable-dev-shm-usage, so the container doesn't
 * need the host's IPC namespace.
 */
export function dockerRunArgs(options: ServerOptions): string[] {
  return [
    "run",
    // No --rm: if the server dies on start, `docker logs` still shows why. stop() removes it.
    "--detach",
    "--init",
    `--label=${LABEL}`,
    `--platform=${options.platform}`,
    `--name=${options.name}`,
    "--user=pwuser",
    `--publish=127.0.0.1:${options.port}:3000`,
    // The exact playwright-core from the lockfile. It has no dependencies, so nothing is
    // downloaded in the container and the server always matches the test runner.
    `--volume=${options.coreDir}:/opt/playwright-core:ro`,
    options.image,
    ...["node", "/opt/playwright-core/cli.js", "run-server", "--port=3000", "--host=0.0.0.0"],
    `--path=/${options.token}`,
  ];
}

/**
 * Browser servers left behind by a runner that was killed (SIGKILL, a crash): their name holds a
 * process id that no longer runs. Servers of runs still going (another worktree) are kept.
 */
export function staleServers(names: readonly string[], isRunning: (pid: number) => boolean) {
  return names.filter((name) => {
    const pid = Number(name.slice(NAME_PREFIX.length));
    return name.startsWith(NAME_PREFIX) && Number.isInteger(pid) && pid > 0 && !isRunning(pid);
  });
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: the process exists but belongs to another user.
    return error instanceof Error && "code" in error && error.code === "EPERM";
  }
}

/**
 * `pnpm exec turbo …` arguments.
 * - `--continue`: one app's failure doesn't cancel the others, so a run reports every app's results.
 * - `--concurrency=1`: apps run one after another. Each app's Playwright already uses every worker,
 *   and in parallel one app's `next build` starved another's tests until a test timed out (P1-03).
 */
export function turboCommand(options: RunOptions): string[] {
  const args = [
    "exec",
    "turbo",
    "run",
    "e2e",
    "--continue",
    "--concurrency=1",
    ...options.turboArgs,
  ];
  if (options.playwrightArgs.length > 0) args.push("--", ...options.playwrightArgs);
  return args;
}

/** The playwright-core package that @playwright/test loads. */
export function playwrightCoreDir(): string {
  const test = createRequire(import.meta.url).resolve("@playwright/test/package.json");
  const playwright = createRequire(test).resolve("playwright/package.json");
  return realpathSync(dirname(createRequire(playwright).resolve("playwright-core/package.json")));
}

function docker(args: string[], inherit = false) {
  return spawnSync("docker", args, { encoding: "utf8", stdio: inherit ? "inherit" : "pipe" });
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer().listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() =>
        typeof address === "object" && address
          ? resolve(address.port)
          : reject(new Error("no port")),
      );
    });
  });
}

/** Any HTTP answer means run-server listens (Docker's port proxy accepts connections earlier). */
async function waitForServer(url: string, name: string): Promise<void> {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    try {
      // An accepted connection that never answers must not outlive the deadline.
      await fetch(url, { signal: AbortSignal.timeout(2_000) });
      return;
    } catch {
      // not listening yet
    }
    if (docker(["inspect", "--format={{.State.Running}}", name]).stdout.trim() !== "true") break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  const logs = docker(["logs", name]);
  throw new Error(`The browser server did not start.\n${logs.stdout}${logs.stderr}`);
}

function fail(message: string): never {
  console.error(`e2e: ${message}`);
  process.exit(1);
}

async function main(): Promise<number> {
  const options = parseArgs(process.argv.slice(2));
  if (docker(["info", "--format={{.ServerVersion}}"]).status !== 0) {
    fail("Docker is not running. Start Docker Desktop (it is also needed for Supabase).");
  }
  const coreDir = playwrightCoreDir();
  const coreVersion = JSON.parse(readFileSync(join(coreDir, "package.json"), "utf8")).version;
  if (coreVersion !== PLAYWRIGHT_VERSION) {
    fail(
      `playwright-core ${coreVersion} is installed, the image is ${PLAYWRIGHT_VERSION} (image.ts).`,
    );
  }
  const platform = process.env["E2E_DOCKER_PLATFORM"] || DOCKER_PLATFORM;
  if (options.update && platform !== DOCKER_PLATFORM) {
    fail(
      `baselines are only written on ${DOCKER_PLATFORM}, the CI platform (E2E_DOCKER_PLATFORM=${platform}).`,
    );
  }
  if (docker(["image", "inspect", PLAYWRIGHT_IMAGE]).status !== 0) {
    console.log(`e2e: pulling ${PLAYWRIGHT_IMAGE} (about 1 GB, once)`);
    if (docker(["pull", `--platform=${platform}`, PLAYWRIGHT_IMAGE], true).status !== 0) {
      fail("could not pull the Playwright image.");
    }
  }

  const leftovers = docker(["ps", "--all", `--filter=label=${LABEL}`, "--format={{.Names}}"]);
  for (const name of staleServers(leftovers.stdout.split("\n").filter(Boolean), isRunning)) {
    docker(["rm", "--force", name]);
  }

  const server: ServerOptions = {
    name: `${NAME_PREFIX}${process.pid}`,
    port: await freePort(),
    token: randomUUID(),
    coreDir,
    image: PLAYWRIGHT_IMAGE,
    platform,
  };
  const started = docker(dockerRunArgs(server));
  if (started.status !== 0) fail(`could not start the browser server:\n${started.stderr}`);
  const stop = () => docker(["rm", "--force", server.name]);
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
      stop();
      process.exit(130);
    });
  }

  try {
    await waitForServer(`http://127.0.0.1:${server.port}/${server.token}`, server.name);
    console.log(`e2e: browser ${PLAYWRIGHT_IMAGE.split("@")[0]} (${platform})`);
    const child = spawn("pnpm", turboCommand(options), {
      stdio: "inherit",
      env: {
        ...process.env,
        PW_TEST_CONNECT_WS_ENDPOINT: `ws://127.0.0.1:${server.port}/${server.token}`,
        PW_TEST_CONNECT_EXPOSE_NETWORK: "<loopback>",
        E2E_PINNED_BROWSER: PLAYWRIGHT_IMAGE,
      },
    });
    return await new Promise<number>((resolve) => {
      child.on("exit", (code, signal) => resolve(code ?? (signal ? 1 : 0)));
    });
  } finally {
    stop();
  }
}

if (import.meta.main) {
  main().then(
    (code) => process.exit(code),
    (error: unknown) => fail(error instanceof Error ? error.message : String(error)),
  );
}
