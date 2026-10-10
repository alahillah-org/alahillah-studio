"use client";

// Warns before leaving the editor with unsaved changes (P1-09). Next.js has no router events, so:
// `beforeunload` covers reload and closing the tab; links inside the studio go through
// `confirmLeave` (Link's onNavigate); back and forward are caught with a history sentinel.
import { useEffect, useRef } from "react";

export function useLeaveGuard(dirty: boolean, message: string): () => boolean {
  const state = useRef({ dirty, message });
  state.current = { dirty, message };

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!state.current.dirty) return;
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  useEffect(() => {
    if (!dirty) return;
    // A sentinel entry: Back first returns to this same page, where we can ask. One is enough:
    // don't stack another each time the page becomes dirty again.
    const entry: unknown = window.history.state;
    const guarded = typeof entry === "object" && entry !== null && "editorGuard" in entry;
    if (!guarded) window.history.pushState({ editorGuard: true }, "", window.location.href);
    const onPopState = () => {
      if (!state.current.dirty || window.confirm(state.current.message)) {
        window.removeEventListener("popstate", onPopState);
        window.history.back();
      } else {
        window.history.pushState({ editorGuard: true }, "", window.location.href);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [dirty]);

  return () => !state.current.dirty || window.confirm(state.current.message);
}
