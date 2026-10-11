// Build-time settings of one site release, from the environment the release workflow (P1-11) sets.
// Nothing here is secret: every value ends up in public files. Pure, so it is unit-tested; the
// app and the scripts read process.env through it, never directly.
import { resolve } from "node:path";
import type { FormsConfig } from "@alahillah/sections";

export type BuildConfig = {
  /** The frozen snapshot (engine format) to build. */
  snapshotPath: string;
  /** Photo originals, one file per photo: `<photo id>.<jpg|jpeg|png|webp|avif>`. */
  photosDir: string | null;
  /** Image variants cached by content hash (P1-11 syncs it with R2). */
  imageCacheDir: string;
  /** Where forms post; undefined builds the forms disabled. */
  forms: FormsConfig | undefined;
  /** Stamped into every page as <meta name="release">; absent in local builds. */
  releaseId: string | null;
  /** The footer's year: from SOURCE_DATE_EPOCH (reproducible builds) or the build day in Dubai. */
  year: number;
};

/** Same pattern as the router's release check (apps/router/src/route.ts). */
const RELEASE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
/**
 * A Turnstile site key: 24 characters, Cloudflare's (0x…) or a documented test key (1x…, 2x…,
 * 3x…). Secret keys are longer (35), so one pasted here by mistake is refused, not published.
 */
const TURNSTILE_SITE_KEY = /^[0-3]x[A-Za-z0-9_-]{22}$/;

export class BuildConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BuildConfigError";
  }
}

type Env = Readonly<Record<string, string | undefined>>;

function value(env: Env, name: string): string | null {
  const raw = env[name];
  return raw === undefined || raw.trim() === "" ? null : raw.trim();
}

/**
 * The api Worker's origin. Only https and nothing but the origin: the form appends the path, and
 * a page must never post visitors' details anywhere else (P1-06 security review).
 */
export function parseApiUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new BuildConfigError(`PUBLIC_FORMS_API_URL is not a URL: ${raw}`);
  }
  if (
    url.protocol !== "https:" ||
    url.username !== "" ||
    url.password !== "" ||
    url.port !== "" ||
    (url.pathname !== "/" && url.pathname !== "") ||
    url.search !== "" ||
    url.hash !== ""
  ) {
    throw new BuildConfigError(
      `PUBLIC_FORMS_API_URL must be an https origin with no path, port or query: ${raw}`,
    );
  }
  return url.origin;
}

function year(env: Env, now: Date): number {
  const epoch = value(env, "SOURCE_DATE_EPOCH");
  if (epoch !== null) {
    if (!/^[0-9]{1,12}$/.test(epoch)) {
      throw new BuildConfigError(`SOURCE_DATE_EPOCH must be whole seconds: ${epoch}`);
    }
    now = new Date(Number(epoch) * 1000);
  }
  return Number(
    new Intl.DateTimeFormat("en-u-nu-latn", { year: "numeric", timeZone: "Asia/Dubai" }).format(
      now,
    ),
  );
}

/** Reads and checks the build settings. `cwd` is the app folder (relative paths start there). */
export function readBuildConfig(env: Env, cwd: string, now = new Date()): BuildConfig {
  const snapshot = value(env, "SITE_SNAPSHOT_PATH");
  if (snapshot === null) {
    throw new BuildConfigError(
      "SITE_SNAPSHOT_PATH is not set. Point it at a site snapshot JSON file, " +
        "for example `pnpm --filter @alahillah/site-renderer build:sample`.",
    );
  }
  const apiUrl = value(env, "PUBLIC_FORMS_API_URL");
  const siteKey = value(env, "PUBLIC_TURNSTILE_SITE_KEY");
  if ((apiUrl === null) !== (siteKey === null)) {
    throw new BuildConfigError(
      "Set both PUBLIC_FORMS_API_URL and PUBLIC_TURNSTILE_SITE_KEY, or neither (forms off).",
    );
  }
  if (siteKey !== null && !TURNSTILE_SITE_KEY.test(siteKey)) {
    // Never print the value: a secret pasted by mistake would end up in the CI log.
    throw new BuildConfigError(
      `PUBLIC_TURNSTILE_SITE_KEY is not a Turnstile site key (${siteKey.length} characters, expected 24)`,
    );
  }
  const release = value(env, "SITE_RELEASE_ID");
  if (release !== null && !RELEASE_ID.test(release)) {
    throw new BuildConfigError(`SITE_RELEASE_ID is not a valid release id: ${release}`);
  }
  const photos = value(env, "SITE_PHOTOS_DIR");
  return {
    snapshotPath: resolve(cwd, snapshot),
    photosDir: photos === null ? null : resolve(cwd, photos),
    imageCacheDir: resolve(cwd, value(env, "SITE_IMAGE_CACHE_DIR") ?? ".cache/images"),
    forms:
      apiUrl !== null && siteKey !== null
        ? { apiUrl: parseApiUrl(apiUrl), turnstileSiteKey: siteKey }
        : undefined,
    releaseId: release,
    year: year(env, now),
  };
}
