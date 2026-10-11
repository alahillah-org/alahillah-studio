// Shared by the site renderer's browser tests: the sample snapshot the build used, and fakes for
// the two third parties a page talks to (no real network calls in tests, docs/testing.md).
import { readFileSync } from "node:fs";
import { parseSnapshot, type Snapshot } from "@alahillah/engine";
import type { Page, Route } from "@playwright/test";

export const snapshot: Snapshot = parseSnapshot(
  JSON.parse(readFileSync(new URL("../fixtures/sample-snapshot.json", import.meta.url), "utf8")),
);

/** The forms api address the sample build uses (package.json build:sample). */
export const API = "https://api.example.test";

/**
 * A stand-in for Cloudflare's api.js (research note P1-10 Turnstile/forms/JSON-LD, section A4):
 * render() hands out tokens token-1, token-2… through the callback (50 ms later), reset() hands
 * out the next one, and window.__turnstile lets a test make the widget fail. It records every
 * call and every token it issues.
 */
const FAKE_TURNSTILE = `
(() => {
  let next = 0;
  const widgets = new Map();
  const log = [];
  const issue = (id) =>
    setTimeout(() => {
      const widget = widgets.get(id);
      if (!widget) return;
      const token = "token-" + ++next;
      log.push({ call: "token", token });
      widget.callback(token);
    }, 50);
  window.__turnstile = {
    log,
    fail(code) { for (const w of widgets.values()) w["error-callback"](code); },
  };
  window.turnstile = {
    render(el, options) {
      const id = "w" + (widgets.size + 1);
      widgets.set(id, options);
      log.push({ call: "render", action: options.action, language: options.language, sitekey: options.sitekey, size: options.size, appearance: options.appearance });
      issue(id);
      return id;
    },
    reset(id) { log.push({ call: "reset" }); issue(id); },
    remove(id) { log.push({ call: "remove" }); widgets.delete(id); },
  };
})();`;

/** Serves the fake Turnstile and blocks everything else from Cloudflare's challenge host. */
export async function fakeTurnstile(page: Page): Promise<void> {
  await page.route("https://challenges.cloudflare.com/**", (route) =>
    route.request().url().includes("/turnstile/v0/api.js")
      ? route.fulfill({ contentType: "text/javascript", body: FAKE_TURNSTILE })
      : route.abort(),
  );
}

export type Posted = { path: string; body: Record<string, unknown>; origin: string | null };

/**
 * Answers form posts to the api with `answer` (called per request), and records what was sent.
 * Playwright's fulfil skips CORS, so the api's own tests cover that part.
 */
export async function mockApi(
  page: Page,
  answer: (posted: Posted, count: number) => { status: number; body?: unknown } | "abort",
): Promise<Posted[]> {
  const posted: Posted[] = [];
  await page.route(`${API}/**`, async (route: Route) => {
    const request = route.request();
    const entry: Posted = {
      path: new URL(request.url()).pathname,
      body: request.postDataJSON() as Record<string, unknown>,
      origin: await request.headerValue("origin"),
    };
    posted.push(entry);
    const reply = answer(entry, posted.length);
    if (reply === "abort") return route.abort("connectionfailed");
    return route.fulfill({
      status: reply.status,
      contentType: "application/json",
      body: JSON.stringify(reply.body ?? {}),
    });
  });
  return posted;
}
