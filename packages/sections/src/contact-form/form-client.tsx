"use client";

// The interactive part of ContactForm and QuoteForm (P1-10). It posts JSON to the api Worker
// (docs/runbooks/workers.md section 7) with a Turnstile token, and explains every outcome in the
// page's language. Accessibility follows the GOV.UK pattern (research note
// 2026-10-06-P1-10-turnstile-forms-jsonld.md section B): our own validation (`noValidate`: the
// browser's bubbles speak the browser's language, not the page's), an error summary that takes
// focus and links to the fields, inline messages tied to the fields, a busy button that keeps
// focus, and a success panel whose heading takes focus.
import type { Locale } from "@alahillah/i18n";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Text } from "../core/bidi.tsx";
import type { FormsConfig } from "../core/context.ts";
import { whatsappHref } from "../core/phone.ts";
import { cx } from "../core/ui.tsx";
import { CONSENT_TEXT_VERSION } from "./consent.ts";
import type { FormLabels } from "./labels.ts";
import {
  ERROR_LABEL,
  FORM_TYPE,
  isolateReference,
  LIMITS,
  networkFailure,
  readAnswer,
  requestBody,
  toWesternDigits,
  validate,
  type Answer,
  type CleanValues,
  type FieldErrors,
  type FieldName,
  type RequestKind,
} from "./request.ts";
import { loadTurnstile, type TurnstileApi } from "./turnstile.ts";

/** The api Worker refuses forms sent faster than this (MIN_FILL_MS in apps/api/src/forms.ts). */
const MIN_FILL_MS = 3_000;
/** Kept above the minimum, so rounding and clock steps never make a person look too fast. */
const FILL_MARGIN_MS = 100;
/** How long to wait for a Turnstile token or an answer before giving up. */
const TOKEN_TIMEOUT_MS = 30_000;
const REQUEST_TIMEOUT_MS = 20_000;

const INPUT =
  "mt-1 block min-h-11 w-full rounded-(--radius) border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus-visible:border-(--color-primary) focus-visible:outline-2 focus-visible:outline-(--color-primary) disabled:bg-slate-100 aria-[invalid=true]:border-red-700";

const FIELD_ORDER: readonly FieldName[] = ["name", "phone", "email", "service", "message"];

const noSubscription = () => () => {};

/** False in the server's HTML, true once React runs in the browser. */
function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}

type Status = { kind: "idle" } | { kind: "sending" } | { kind: "sent"; reference: string };

type Token = { value: string; sentBefore: boolean };

export type RequestFormClientProps = {
  /** The section id: field ids are built from it. */
  id: string;
  kind: RequestKind;
  locale: Locale;
  /** The section heading's id (the form's accessible name). */
  labelledBy: string;
  labels: FormLabels;
  /** Quote form: the services to choose from, in the page's language. */
  services: { id: string; name: string }[];
  forms: FormsConfig | undefined;
  /** The company's WhatsApp number, for the follow-up link after sending. */
  whatsapp: string | undefined;
  editing: boolean;
};

function Field({
  id,
  label,
  required,
  requiredLabel,
  hint,
  error,
  errorPrefix,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  requiredLabel: string;
  hint?: ReactNode;
  error?: string | undefined;
  errorPrefix: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="font-medium">
        {label}
        {required ? (
          <>
            <span aria-hidden className="text-(--color-primary)">
              {" "}
              *
            </span>
            <span className="sr-only"> ({requiredLabel})</span>
          </>
        ) : null}
      </label>
      {hint ? (
        <p id={`${id}-hint`} className="mt-1 text-sm text-slate-600">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-sm font-semibold text-red-700">
          <span className="sr-only">{errorPrefix} </span>
          <Text value={error} />
        </p>
      ) : null}
      {children}
    </div>
  );
}

/** `aria-describedby` for a field: its hint (or another field's), then its error. */
function describedBy(
  id: string,
  hasHint: boolean,
  hasError: boolean,
  sharedHint?: string,
): string | undefined {
  const ids = [
    hasHint ? `${id}-hint` : (sharedHint ?? null),
    hasError ? `${id}-error` : null,
  ].filter(Boolean);
  return ids.length > 0 ? ids.join(" ") : undefined;
}

export function RequestFormClient({
  id,
  kind,
  locale,
  labelledBy,
  labels,
  services,
  forms,
  whatsapp,
  editing,
}: RequestFormClientProps) {
  const enabled = forms !== undefined && !editing;
  const hydrated = useHydrated();
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [focusTarget, setFocusTarget] = useState<{ to: "summary" | "success"; n: number } | null>(
    null,
  );

  const form = useRef<HTMLFormElement>(null);
  const summary = useRef<HTMLDivElement>(null);
  const success = useRef<HTMLHeadingElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const widget = useRef<{ api: TurnstileApi; id: string } | null>(null);
  const starting = useRef(false);
  const token = useRef<Token | null>(null);
  /** The widget reported an error and has given no token since (it retries by itself). */
  const failed = useRef(false);
  const waiters = useRef<((value: string | null) => void)[]>([]);
  const shownAt = useRef(0);

  const field = (name: string) => `${id}-${name}`;

  // The form counts as shown once the page is interactive: elapsed_ms runs from here.
  useEffect(() => {
    shownAt.current = performance.now();
  }, []);

  useEffect(() => {
    if (!focusTarget) return;
    (focusTarget.to === "summary" ? summary.current : success.current)?.focus();
  }, [focusTarget]);

  const settleWaiters = useCallback((value: string | null) => {
    for (const resolve of waiters.current.splice(0)) resolve(value);
  }, []);

  /** Loads and renders Turnstile once; later calls do nothing. */
  const startTurnstile = useCallback(() => {
    if (!enabled || !forms || starting.current) return;
    starting.current = true;
    loadTurnstile()
      .then((api) => {
        const container = slot.current;
        if (!container) return;
        const widgetId = api.render(container, {
          sitekey: forms.turnstileSiteKey,
          action: FORM_TYPE[kind],
          language: locale,
          theme: "light",
          appearance: "interaction-only",
          // `flexible` and `normal` are 300 px wide: too wide for a 360 px phone's form card.
          size: container.clientWidth < 300 ? "compact" : "flexible",
          "response-field": false,
          callback: (value) => {
            failed.current = false;
            token.current = { value, sentBefore: false };
            settleWaiters(value);
          },
          "error-callback": () => {
            failed.current = true;
            token.current = null;
            settleWaiters(null);
            return true; // handled: the visitor sees our message when they send
          },
          "expired-callback": () => {
            token.current = null; // Turnstile fetches a new one by itself (refresh-expired: auto)
          },
          "timeout-callback": () => {
            token.current = null;
          },
        });
        if (widgetId) widget.current = { api, id: widgetId };
      })
      .catch(() => {
        // Blocked or offline: let a later focus try again, and tell anyone waiting.
        starting.current = false;
        settleWaiters(null);
      });
  }, [enabled, forms, kind, locale, settleWaiters]);

  // Start Turnstile when the form comes near the screen, so a token is ready when they send.
  useEffect(() => {
    const element = form.current;
    if (!enabled || !element) return;
    if (typeof IntersectionObserver === "undefined") {
      startTurnstile();
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          startTurnstile();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [enabled, startTurnstile]);

  // Remove the widget with the form (another page, or the success panel).
  useEffect(
    () => () => {
      if (widget.current) widget.current.api.remove(widget.current.id);
    },
    [],
  );

  function resetToken() {
    token.current = null;
    if (widget.current) widget.current.api.reset(widget.current.id);
  }

  function waitForToken(): Promise<string | null> {
    if (token.current) return Promise.resolve(token.current.value);
    // Don't keep the visitor waiting on a widget that just failed: say so now.
    if (failed.current) return Promise.resolve(null);
    startTurnstile();
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        waiters.current = waiters.current.filter((waiter) => waiter !== done);
        resolve(null);
      }, TOKEN_TIMEOUT_MS);
      const done = (value: string | null) => {
        clearTimeout(timer);
        resolve(value);
      };
      waiters.current.push(done);
    });
  }

  async function post(body: Record<string, unknown>): Promise<Answer> {
    if (!forms) return networkFailure();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(`${forms.apiUrl}/v1/forms/${FORM_TYPE[kind]}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        credentials: "omit",
        signal: controller.signal,
      });
      // A body that isn't JSON (a proxy's error page) counts as no body.
      const json: unknown = await response.json().catch(() => null);
      return readAnswer(response.status, json, locale);
    } catch {
      // Offline, timed out, or refused by CORS: the request may or may not have arrived.
      return networkFailure();
    } finally {
      clearTimeout(timer);
    }
  }

  function showProblems(fields: FieldErrors, message: string | null) {
    setErrors(fields);
    setNotice(message);
    setStatus({ kind: "idle" });
    setFocusTarget((previous) => ({ to: "summary", n: (previous?.n ?? 0) + 1 }));
  }

  async function send(values: CleanValues, marketing: boolean, honeypot: string, retried: boolean) {
    const value = await waitForToken();
    if (value === null) {
      showProblems({}, labels.formErrorVerification);
      return;
    }
    const keptToken = token.current?.sentBefore ?? false;
    token.current = { value, sentBefore: true };
    // A person rarely sends within 3 s; the server refuses faster forms, so wait out the rest.
    // Timers can fire a little early: check the clock again rather than trusting the delay.
    while (performance.now() - shownAt.current < MIN_FILL_MS + FILL_MARGIN_MS) {
      const left = MIN_FILL_MS + FILL_MARGIN_MS - (performance.now() - shownAt.current);
      await new Promise((resolve) => setTimeout(resolve, left));
    }
    const answer = await post(
      requestBody({
        values,
        locale,
        consentTextVersion: CONSENT_TEXT_VERSION,
        marketing,
        honeypot,
        token: value,
        elapsedMs: performance.now() - shownAt.current,
      }),
    );
    if (answer.kind === "success") {
      token.current = null;
      if (widget.current) widget.current.api.remove(widget.current.id);
      widget.current = null;
      setStatus({ kind: "sent", reference: answer.reference });
      setFocusTarget((previous) => ({ to: "success", n: (previous?.n ?? 0) + 1 }));
      return;
    }
    if (answer.token === "reset") resetToken();
    // A kept token can expire, or (rarely) was spent by a database refusal: one fresh try.
    if (answer.code === "verification_failed" && keptToken && !retried) {
      await send(values, marketing, honeypot, true);
      return;
    }
    showProblems(answer.fields, answer.message ?? labels[ERROR_LABEL[answer.code]]);
  }

  async function onSubmit(event: { preventDefault(): void }) {
    event.preventDefault();
    if (!enabled || !form.current || status.kind === "sending") return;
    const data = new FormData(form.current);
    const text = (name: string) => {
      const value = data.get(name);
      return typeof value === "string" ? value : "";
    };
    const checked = validate(
      {
        name: text("customer_name"),
        phone: text("phone"),
        email: text("email"),
        message: text("message"),
        service: text("service_id"),
        marketing: data.get("marketing_opt_in") !== null,
        honeypot: text("company_website"),
      },
      kind,
    );
    if (Object.keys(checked.errors).length > 0) {
      showProblems(checked.errors, null);
      return;
    }
    setErrors({});
    setNotice(null);
    setStatus({ kind: "sending" });
    try {
      await send(
        checked.values,
        data.get("marketing_opt_in") !== null,
        text("company_website"),
        false,
      );
    } catch {
      // Anything unexpected: never leave the form stuck on "Sending…".
      showProblems({}, labels.formErrorServer);
    }
  }

  if (status.kind === "sent") {
    const followUp = whatsapp
      ? whatsappHref(
          whatsapp,
          labels.formWhatsAppMessage.replace("{reference}", isolateReference(status.reference)),
        )
      : null;
    return (
      <div
        data-form-state="sent"
        className="mt-8 rounded-(--radius) border border-slate-200 bg-white p-6 text-start shadow-[var(--card-shadow,0_1px_3px_0_rgb(0_0_0/0.1),0_1px_2px_-1px_rgb(0_0_0/0.1))]"
      >
        <h3
          ref={success}
          tabIndex={-1}
          className="font-heading text-2xl font-bold focus:outline-none"
        >
          {labels.formSuccessTitle}
        </h3>
        {/* The page's own words: the api's thank-you repeats the heading and the reference. */}
        <p className="mt-3 text-lg text-slate-700">{labels.formSuccess}</p>
        <p className="mt-4 text-lg">
          {labels.formReference}:{" "}
          <bdi dir="ltr" className="font-semibold" data-reference>
            {status.reference}
          </bdi>
        </p>
        {followUp ? (
          <a
            href={followUp}
            rel="noopener"
            className="mt-6 inline-flex min-h-11 items-center justify-center rounded-[var(--btn-radius,var(--radius))] bg-(--color-primary) px-6 font-semibold text-(--color-on-primary) hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-primary)"
          >
            {labels.formWhatsAppFollowUp}
          </a>
        ) : null}
      </div>
    );
  }

  const sending = status.kind === "sending";
  const listed = FIELD_ORDER.filter((name) => errors[name] !== undefined);
  const hasProblems = listed.length > 0 || notice !== null;
  const error = (name: FieldName) => {
    const key = errors[name];
    return key === undefined ? undefined : labels[key];
  };
  const privacyId = field("privacy");

  return (
    <form
      ref={form}
      noValidate
      onSubmit={(event) => void onSubmit(event)}
      aria-labelledby={labelledBy}
      aria-describedby={privacyId}
      data-form-state={sending ? "sending" : "idle"}
      className="mt-8 rounded-(--radius) border border-slate-200 bg-white p-6 text-start shadow-[var(--card-shadow,0_1px_3px_0_rgb(0_0_0/0.1),0_1px_2px_-1px_rgb(0_0_0/0.1))]"
    >
      {hasProblems ? (
        <div
          ref={summary}
          tabIndex={-1}
          data-error-summary
          className="mb-6 rounded-(--radius) border-2 border-red-700 p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
        >
          {/* GOV.UK error summary: the box takes focus, the alert inside is read out. */}
          <div role="alert">
            <h3 className="text-lg font-bold text-red-800">{labels.formErrorSummary}</h3>
            {notice ? (
              <p className="mt-2 text-slate-800">
                <Text value={notice} />
              </p>
            ) : null}
            {listed.length > 0 ? (
              <ul className="mt-2 list-disc space-y-1 ps-5">
                {listed.map((name) => (
                  <li key={name}>
                    <a
                      href={`#${field(name)}`}
                      onClick={(event) => {
                        event.preventDefault();
                        const target = document.getElementById(field(name));
                        target?.focus();
                        target?.scrollIntoView({ block: "center" });
                      }}
                      className="font-semibold text-red-800 underline"
                    >
                      <Text value={error(name) ?? ""} />
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
      ) : null}
      <fieldset disabled={!enabled} className="space-y-5">
        <Field
          id={field("name")}
          label={labels.formName}
          required
          requiredLabel={labels.requiredField}
          error={error("name")}
          errorPrefix={labels.formErrorPrefix}
        >
          <input
            id={field("name")}
            name="customer_name"
            dir="auto"
            autoComplete="name"
            maxLength={LIMITS.name}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={describedBy(field("name"), false, Boolean(errors.name))}
            className={INPUT}
          />
        </Field>
        <Field
          id={field("phone")}
          label={labels.formPhone}
          requiredLabel={labels.requiredField}
          hint={labels.formContactHint}
          error={error("phone")}
          errorPrefix={labels.formErrorPrefix}
        >
          <input
            id={field("phone")}
            name="phone"
            onInput={(event) => {
              // Arabic keyboards type ٠–٩: show 0–9 at once (an LTR box reorders the others).
              const input = event.currentTarget;
              const western = toWesternDigits(input.value);
              if (western === input.value) return;
              const caret = input.selectionStart;
              input.value = western;
              if (caret !== null) input.setSelectionRange(caret, caret);
            }}
            type="tel"
            dir="ltr"
            inputMode="tel"
            autoComplete="tel"
            maxLength={32}
            aria-invalid={errors.phone ? true : undefined}
            aria-describedby={describedBy(field("phone"), true, Boolean(errors.phone))}
            className={`${INPUT} text-start`}
          />
        </Field>
        <Field
          id={field("email")}
          label={labels.formEmail}
          requiredLabel={labels.requiredField}
          error={error("email")}
          errorPrefix={labels.formErrorPrefix}
        >
          <input
            id={field("email")}
            name="email"
            type="email"
            dir="ltr"
            autoComplete="email"
            maxLength={LIMITS.email}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={describedBy(
              field("email"),
              false,
              Boolean(errors.email),
              `${field("phone")}-hint`,
            )}
            className={`${INPUT} text-start`}
          />
        </Field>
        {kind === "quote" && services.length > 0 ? (
          <Field
            id={field("service")}
            label={labels.formService}
            requiredLabel={labels.requiredField}
            error={error("service")}
            errorPrefix={labels.formErrorPrefix}
          >
            <select
              id={field("service")}
              name="service_id"
              defaultValue=""
              aria-invalid={errors.service ? true : undefined}
              aria-describedby={describedBy(field("service"), false, Boolean(errors.service))}
              className={INPUT}
            >
              <option value="">{labels.formServiceOther}</option>
              {services.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.name}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        <Field
          id={field("message")}
          label={labels.formMessage}
          requiredLabel={labels.requiredField}
          error={error("message")}
          errorPrefix={labels.formErrorPrefix}
        >
          <textarea
            id={field("message")}
            name="message"
            dir="auto"
            rows={4}
            maxLength={LIMITS.message}
            aria-invalid={errors.message ? true : undefined}
            aria-describedby={describedBy(field("message"), false, Boolean(errors.message))}
            className={INPUT}
          />
        </Field>
        <div className="flex items-start gap-3">
          <input
            id={field("marketing")}
            name="marketing_opt_in"
            type="checkbox"
            className="mt-1 size-5 shrink-0 accent-(--color-primary)"
          />
          <label htmlFor={field("marketing")}>{labels.formMarketing}</label>
        </div>
        {/* The honeypot: hidden from people (clipped, not moved off-screen, which would widen an
            RTL page), from screen readers and from the Tab order; bots fill it in. Its DOM name is
            not "website", which autofill and password managers like to fill. */}
        <div aria-hidden="true" className="sr-only">
          <label htmlFor={field("honeypot")}>{labels.formHoneypot}</label>
          <input
            id={field("honeypot")}
            name="company_website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            data-1p-ignore=""
            data-lpignore="true"
            data-bwignore=""
            data-form-type="other"
          />
        </div>
        <p id={privacyId} className="text-sm text-slate-600">
          {labels.formPrivacy}
        </p>
        {/* Turnstile's iframe: no space unless a visitor has to click a challenge. */}
        <div ref={slot} data-turnstile />
        <button
          type="submit"
          // Until the page is interactive a press would submit the plain form: wait for it.
          disabled={!hydrated}
          aria-disabled={sending ? true : undefined}
          className={cx(
            "inline-flex min-h-11 items-center justify-center rounded-[var(--btn-radius,var(--radius))] bg-(--color-primary) px-6 font-semibold text-(--color-on-primary) hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-primary) disabled:opacity-60",
            sending && "cursor-progress opacity-80",
          )}
        >
          {sending ? labels.formSending : labels.formSubmit}
        </button>
        <p role="status" className="sr-only">
          {sending ? labels.formSending : ""}
        </p>
      </fieldset>
      {enabled ? (
        <noscript>
          <p className="mt-4 text-sm text-slate-600">{labels.formNoScript}</p>
        </noscript>
      ) : (
        <p role="note" className="mt-4 text-sm text-slate-600">
          {labels.formUnavailable}
        </p>
      )}
    </form>
  );
}
