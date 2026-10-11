// Cloudflare Turnstile, loaded only when a form is about to be used (research note
// 2026-10-06-P1-10-turnstile-forms-jsonld.md section A). The script must come from Cloudflare's
// exact URL (never proxied or self-hosted) and is rendered explicitly. `turnstile.ready()` is never
// called: it throws when the script is async.

export const TURNSTILE_SCRIPT =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

export type TurnstileOptions = {
  sitekey: string;
  /** The form type (enquiry, quote): the api Worker checks it. */
  action: string;
  /** The page's language, never "auto" (an Arabic page in an English browser stays Arabic). */
  language: string;
  theme: "light";
  /** No space and no Tab stop unless a visitor must click a challenge. */
  appearance: "interaction-only";
  size: "flexible" | "compact";
  "response-field": false;
  callback: (token: string) => void;
  /** Without it the widget throws; returning true marks the error as handled. */
  "error-callback": (code: string) => boolean;
  "expired-callback": () => void;
  "timeout-callback": () => void;
};

export type TurnstileApi = {
  render: (container: HTMLElement, options: TurnstileOptions) => string | undefined;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi> | null = null;

/** Adds the script once; later calls share the same promise. A failed load can be retried. */
export function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = TURNSTILE_SCRIPT;
    script.async = true;
    script.onload = () => {
      if (window.turnstile) resolve(window.turnstile);
      else {
        // Loaded but didn't start (blocked or broken): let a later try load it again.
        script.remove();
        loading = null;
        reject(new Error("Turnstile did not start"));
      }
    };
    script.onerror = () => {
      script.remove();
      loading = null;
      reject(new Error("Turnstile could not be loaded"));
    };
    document.head.append(script);
  });
  return loading;
}
