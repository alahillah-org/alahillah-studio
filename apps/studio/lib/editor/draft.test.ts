import type { PageFile, SiteFile } from "@alahillah/engine";
import { describe, expect, it } from "vitest";
import {
  clearDraft,
  draftKey,
  readDraft,
  writeDraft,
  type Draft,
  type DraftStorage,
} from "./draft";

function memory(): DraftStorage & { items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

const draft: Draft = {
  v: 1,
  savedAt: "2026-10-09T10:00:00.000Z",
  baseHash: "a".repeat(64),
  site: { slug: "bright-clean" } as SiteFile,
  pages: [{ id: "home" } as PageFile],
};

describe("editor drafts (crash recovery)", () => {
  it("stores, reads back and clears a draft per site", () => {
    const storage = memory();
    expect(writeDraft(storage, "bright-clean", draft)).toBe(true);
    expect(readDraft(storage, "bright-clean")).toEqual(draft);
    expect(readDraft(storage, "other-site")).toBeNull();
    clearDraft(storage, "bright-clean");
    expect(storage.items.size).toBe(0);
  });

  it("ignores unreadable or foreign values instead of failing", () => {
    const storage = memory();
    storage.items.set(draftKey("s"), "{not json");
    expect(readDraft(storage, "s")).toBeNull();
    storage.items.set(draftKey("s"), JSON.stringify({ v: 2 }));
    expect(readDraft(storage, "s")).toBeNull();
  });

  it("reports a full or blocked storage instead of throwing", () => {
    const full: DraftStorage = {
      ...memory(),
      setItem: () => {
        throw new DOMException("full", "QuotaExceededError");
      },
    };
    expect(writeDraft(full, "s", draft)).toBe(false);
  });
});
