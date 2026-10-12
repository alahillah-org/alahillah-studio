// Service worker registration and the "new version" prompt (docs/research/2026-10-12-P1-14-pwa.md
// section 4). The worker (public/sw.js, its file list added at build time by vite.config.ts) only
// caches the app shell. A new worker waits until the owner taps "Update now", so a page never
// changes under their fingers; then it takes over and the page reloads once.
import { useSyncExternalStore } from "react";

/** The shell cache's name prefix (public/sw.js); every other cache is runtime data. */
export const SHELL_CACHE_PREFIX = "portal-shell-";

let waiting: ServiceWorker | null = null;
const listeners = new Set<() => void>();
const notify = () => {
  for (const listener of listeners) listener();
};

function trackWaiting(registration: ServiceWorkerRegistration) {
  if (registration.waiting && navigator.serviceWorker.controller) {
    waiting = registration.waiting;
    notify();
  }
  registration.addEventListener("updatefound", () => {
    const installing = registration.installing;
    installing?.addEventListener("statechange", () => {
      // The first install has no controller yet: nothing to update, it just starts working.
      if (installing.state === "installed" && navigator.serviceWorker.controller) {
        waiting = installing;
        notify();
      }
    });
  });
}

export function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || !import.meta.env.PROD) return;
  let reloaded = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloaded || !waiting) return;
    reloaded = true;
    window.location.reload();
  });
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).then(
      (registration) => {
        trackWaiting(registration);
        // Look for a new version when the owner comes back to the app.
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") void registration.update();
        });
      },
      (error: unknown) => console.error("Service worker registration failed", error),
    );
  });
}

export function useUpdateReady(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => waiting !== null,
  );
}

export function applyUpdate() {
  waiting?.postMessage({ type: "SKIP_WAITING" });
}

/** Deletes every cache but the shell's: called at sign-out (the shell holds no personal data). */
export async function clearRuntimeCaches() {
  if (!("caches" in window)) return;
  try {
    const names = await caches.keys();
    await Promise.all(
      names
        .filter((name) => !name.startsWith(SHELL_CACHE_PREFIX))
        .map((name) => caches.delete(name)),
    );
  } catch (error) {
    // Cache Storage unavailable (some private modes): there is nothing to clear.
    console.warn("Could not clear runtime caches", error);
  }
}
