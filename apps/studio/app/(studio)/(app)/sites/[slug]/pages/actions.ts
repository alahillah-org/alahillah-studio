"use server";

// The visual editor's server actions (P1-09). Like every studio action, each checks the caller's
// token first (aal2 staff) and takes paths only from designDir(). Design files are written only by
// saveDesignAction, when the developer presses Save.
import "server-only";
import { requireStaff } from "../../../../../../lib/server/auth";
import {
  loadDesign,
  saveDesign,
  type EditorDesign,
  type SaveDesignInput,
} from "../../../../../../lib/server/editor";
import {
  assertNoSymlinks,
  designDir,
  isDesignName,
  repoRoot,
  UnsafePathError,
} from "../../../../../../lib/server/paths";
import { attempt, type Result } from "../../../../../../lib/server/result";
import { editorRegistry } from "../../../../../../lib/editor/sections";

function siteDir(slug: string): string {
  if (!isDesignName(slug)) throw new UnsafePathError("Not a valid site.");
  const dir = designDir(repoRoot(), "sites", slug);
  assertNoSymlinks(dir);
  return dir;
}

export async function loadDesignAction(token: string, slug: string): Promise<Result<EditorDesign>> {
  return attempt(async () => {
    await requireStaff(token);
    return loadDesign(siteDir(slug), editorRegistry);
  });
}

export async function saveDesignAction(
  token: string,
  slug: string,
  input: SaveDesignInput,
): Promise<Result<{ written: string[]; baseHash: string }>> {
  return attempt(async () => {
    await requireStaff(token);
    return saveDesign(siteDir(slug), input, editorRegistry);
  });
}
