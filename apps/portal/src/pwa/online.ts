// Online or offline, for the banner: TanStack Query's onlineManager, which follows the browser's
// `online`/`offline` events and also pauses queries and saves while offline. navigator.onLine is
// reliable when false; when true it only means a network is up, so failed loads still show their
// own error with a retry (docs/research/2026-10-12-P1-14-pwa.md section 5).
import { onlineManager } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

// The manager starts out "online" and only learns from events; an app opened while already
// offline (the shell from the service worker) must start from what the browser knows.
if (typeof navigator !== "undefined") onlineManager.setOnline(navigator.onLine);

export function useOnline(): boolean {
  return useSyncExternalStore(
    (listener) => onlineManager.subscribe(listener),
    () => onlineManager.isOnline(),
  );
}
