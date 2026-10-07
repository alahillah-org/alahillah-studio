// Where the studio may write (P1-07 "Must not": never outside sites/ and templates/, never another
// site's folder). Every name from a form or URL goes through designDir() before it becomes a path.
import { SLUG } from "@alahillah/engine";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
} from "node:fs";
import path from "node:path";

export type DesignKind = "sites" | "templates";

/** Slugs are also R2 prefixes and hostnames' labels: keep them short (DNS label limit). */
export const MAX_NAME_LENGTH = 63;

/**
 * Next runs the studio from apps/studio; the designs live at the repository root. Tests point
 * STUDIO_REPO_ROOT at a scratch copy (fixture templates), so they never write into the repository.
 */
export function repoRoot(): string {
  const override = process.env["STUDIO_REPO_ROOT"];
  return override ? path.resolve(override) : path.resolve(process.cwd(), "..", "..");
}

export class UnsafePathError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafePathError";
  }
}

/** A site slug or template name: lower-case words joined by single hyphens, at most 63 characters. */
export function isDesignName(name: unknown): name is string {
  return typeof name === "string" && name.length <= MAX_NAME_LENGTH && SLUG.test(name);
}

/**
 * The folder of one design, checked: the name is a slug, the path stays inside `<root>/<kind>`, and
 * neither the kind folder nor an existing design folder is a symlink (it could point anywhere).
 */
export function designDir(root: string, kind: DesignKind, name: unknown): string {
  if (!isDesignName(name)) {
    throw new UnsafePathError(
      `"${String(name)}" is not a valid name (lower-case letters, digits, hyphens)`,
    );
  }
  const base = path.resolve(root, kind);
  const dir = path.resolve(base, name);
  const relative = path.relative(base, dir);
  if (
    relative === "" ||
    relative.startsWith("..") ||
    path.isAbsolute(relative) ||
    relative.includes(path.sep)
  ) {
    throw new UnsafePathError(`"${name}" is outside ${kind}/`);
  }
  if (existsSync(base) && realpathSync(base) !== base && lstatSync(base).isSymbolicLink()) {
    throw new UnsafePathError(`${kind}/ is a symlink`);
  }
  if (existsSync(dir) && lstatSync(dir).isSymbolicLink()) {
    throw new UnsafePathError(`${kind}/${name} is a symlink`);
  }
  return dir;
}

/**
 * Creates `<root>/<kind>/<name>` all at once: `fill` writes into a temporary folder of the same
 * name inside `<kind>/.tmp-*` (the engine checks the folder name), which is then renamed into place.
 * Refuses an existing folder; on any failure nothing is left behind.
 */
export async function createDesignFolder(
  root: string,
  kind: DesignKind,
  name: string,
  fill: (tempDir: string) => Promise<void>,
): Promise<string> {
  const target = designDir(root, kind, name);
  if (existsSync(target)) throw new UnsafePathError(`${kind}/${name} already exists`);
  const base = path.dirname(target);
  mkdirSync(base, { recursive: true });
  const parent = mkdtempSync(path.join(base, ".tmp-"));
  try {
    const temp = path.join(parent, name);
    mkdirSync(temp);
    await fill(temp);
    if (existsSync(target)) throw new UnsafePathError(`${kind}/${name} already exists`);
    renameSync(temp, target);
    return target;
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
}

/**
 * Refuses a design folder containing symlinks (site.json, pages/ or a page could point outside
 * sites/ and templates/, and the writer follows them) (security review P1-07 L6).
 */
export function assertNoSymlinks(dir: string): void {
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (entry.isSymbolicLink()) {
      throw new UnsafePathError(`${path.join(entry.parentPath, entry.name)} is a symlink`);
    }
  }
}

/** Removes a design folder this studio just created (compensation). Checked like designDir. */
export function removeDesignFolder(root: string, kind: DesignKind, name: string): void {
  rmSync(designDir(root, kind, name), { recursive: true, force: true });
}
