// Crash recovery for the editor (P1-09): unsaved work is copied to localStorage while it is dirty,
// and offered back when the editor opens again. Only a convenience: the design files on disk are
// the truth, and nothing is written there except on Save.
import type { PageFile, SiteFile } from "@alahillah/engine";

export type Draft = {
  v: 1;
  savedAt: string;
  /** The files' hash when the editing started: a different one means the files changed since. */
  baseHash: string;
  site: SiteFile;
  pages: PageFile[];
};

/** The slice of the Storage API used here (window.localStorage in the browser). */
export type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const draftKey = (slug: string) => `studio:draft:v1:${slug}`;

export function readDraft(storage: DraftStorage, slug: string): Draft | null {
  let raw: string | null;
  try {
    raw = storage.getItem(draftKey(slug));
  } catch (error) {
    console.warn("editor draft: storage unavailable", error);
    return null;
  }
  if (!raw) return null;
  try {
    const draft = JSON.parse(raw) as Partial<Draft>;
    return draft.v === 1 && draft.site && Array.isArray(draft.pages) && draft.baseHash
      ? (draft as Draft)
      : null;
  } catch (error) {
    console.warn("editor draft: unreadable, ignored", error);
    return null;
  }
}

/** False when the browser refused (full or blocked storage): the caller tells the user. */
export function writeDraft(storage: DraftStorage, slug: string, draft: Draft): boolean {
  try {
    storage.setItem(draftKey(slug), JSON.stringify(draft));
    return true;
  } catch (error) {
    console.warn("editor draft: not stored", error);
    return false;
  }
}

export function clearDraft(storage: DraftStorage, slug: string): void {
  try {
    storage.removeItem(draftKey(slug));
  } catch (error) {
    console.warn("editor draft: not cleared", error);
  }
}
