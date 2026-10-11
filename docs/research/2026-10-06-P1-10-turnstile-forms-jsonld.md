# Turnstile on static pages, accessible forms and LocalBusiness JSON-LD (P1-10)

Date: 2026-10-06 · Installed versions: `next` 16.3.7 (P0-06 asks for 16.3.8), `react` 19.3.0, `next-intl` 4.14.9, `zod` 4.6.5, `tailwindcss` 4.3.3, `@playwright/test` / `playwright-core` 1.63.0 (pinned image Chromium 153.0.8010.12), `axe-core` 4.13.0 (via `@axe-core/playwright` 4.13.0). Researched, not installed: `schema-dts` 2.1.0 (not needed, see Recommended approach item 5).

Prompt: [P1-10](../prompts/phase-1/P1-10-site-renderer.md), "Research first" items 3 and 4 (structured data; Turnstile and form accessibility). Contract it builds against: [workers.md section 7](../runbooks/workers.md). Earlier notes: [P1-05 api Worker](2026-10-05-P1-05-api-worker.md) section 3 (server side), [P1-06 section library](2026-10-05-P1-06-section-library.md) (follow-ups for forms), [P1-03 a11y testing](2026-10-04-P1-03-a11y-testing.md).

Evidence tags:

- **[CF]** Cloudflare Turnstile docs, fetched as raw markdown (`https://developers.cloudflare.com/turnstile/<page>/index.md`); "Last updated" dates are given in section Sources.
- **[LAB]** an experiment I ran on 2026-10-06 **outside the repo** (session scratchpad; no repo file changed). Chromium headless shell 153.0.8010.12 (the same Chromium version as the pinned image, but not the Docker image: the Docker daemon was off), Playwright 1.63.0, the **live** Turnstile widget with Cloudflare's **public dummy site keys**, the page served through `page.route` at `https://form.test/`. Dummy keys can behave differently from a real Managed widget (see Unverified).
- **[GOVUK]** GOV.UK Design System pages. **[WAI]** W3C WAI Forms tutorials. **[WCAG]** WCAG 2.2 Recommendation (12 December 2024) and its Understanding pages.
- **[GSC]** Google Search Central. **[SO]** schema.org (V30.1 shown on the pages, 2026-09-16). **[NPM]** npm registry. **[WEB]** community articles (weak evidence).

## Summary (what to do)

- **Turnstile: explicit render from a client component, script loaded lazily.** Inject `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` as a dynamic `<script>` when the form nears the viewport or gets its first focus, then call `turnstile.render(element, options)` in `script.onload`. Never call `turnstile.ready()` (it throws with an `async`/`defer` script) and never self-host the script. Options: `sitekey`, `action` = form type, `language` `"ar"`/`"en"` (not `"ar-ae"`, which is unsupported), `theme: "light"`, `appearance: "interaction-only"`, `response-field: false`, and **always** an `error-callback` (without one the widget throws an uncaught exception). Call `remove(widgetId)` on unmount and after success.
- **Widget size at 280 px.** `normal` is 300×65 and `flexible` has `min-width: 300px`, so both overflow a 280 px box; `compact` is 150×140 and fits. With `appearance: "interaction-only"` the widget takes no layout space and no tab stop until a challenge needs a click. Choose `compact` when the slot is under 300 px wide, `flexible` otherwise. RTL works: the widget text is Arabic with `language: "ar"` and the iframe sits at the inline start.
- **CSP and tests.** The page needs only `script-src` and `frame-src https://challenges.cloudflare.com` (verified with `style-src 'self'` and `connect-src 'none'`); the api address goes in `connect-src` for the form's own `fetch`. E2E replaces `api.js` with the short fake in section Recommended approach (tested), and aborts every other request to `challenges.cloudflare.com`. **Playwright's `route.fulfill` bypasses CORS**, so E2E cannot prove CORS; the api tests do.
- **Form accessibility.** `noValidate` on the form and our own bilingual validation (native bubbles use the browser's language, not the page's: proven below). On submit with errors: an error summary (heading one level under the section's `h2`, links to the fields) that **receives focus**, `aria-invalid` and `aria-describedby` on each field, a visually hidden "Error:" prefix, values kept. Busy submit: `aria-disabled="true"` plus a polite status (the real `disabled` attribute drops focus to `<body>` in Chromium). Success: replace the form with a panel and focus its heading (`tabindex="-1"`).
- **Honeypot.** Keep the contract's four attributes and add: hide it with a clip/size recipe (not `left:-9999px`, which makes a 10,000 px horizontal scroll area in RTL), keep `tabindex="-1"` (without it axe reports `aria-hidden-focus` and the field is the first Tab stop), use a DOM `name` other than `website` (the JSON key stays `website`), and add the vendor ignore attributes. Convert Arabic-Indic digits and **strip invisible and direction characters and parentheses** from the phone before posting (the server refuses `(04) 321 0987` and anything pasted from WhatsApp with U+202A).
- **Conflicts to decide before coding** (details in "Conflicts"): the P1-06 form shell posts `name`, `service` and a hidden `form` field that the strict API body rejects; the shell requires `phone` while the contract wants "phone or email"; `locale`, `consent_text_version` and `marketing_opt_in` are missing from the shell; the site profile has no business type for JSON-LD.
- **JSON-LD.** One `LocalBusiness` node per locale, on the home page (and a contact page if it shows the facts), with `name` and `address` (required by Google), `telephone` (`+971…`), `url`, `sameAs`, `image` and `openingHoursSpecification` (`HH:MM:00`, closed days omitted). Address: the localized free text in `streetAddress` plus `addressCountry: "AE"`; no `postalCode` (the UAE has none). Same `@id` in both languages, no `inLanguage` (not a LocalBusiness property). Validate in tests with a strict Zod schema (zod is installed; `schema-dts` adds nothing here). Embed with `JSON.stringify(x).replace(/</g, "\\u003c")`: tested in Chromium against `</script>` and `<!--<script>` breakouts.

## Verified facts

### A. Cloudflare Turnstile, client side

#### A1. Explicit rendering and options

- Fact: explicit rendering uses `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` with `defer`; the optional `onload=<globalFunctionName>` query parameter names a function called when the API is ready. `turnstile.render(container, options)` takes a CSS selector **or** an element and returns a widget id string; Cloudflare also documents `reset`, `remove` ("will not call any callback and will remove all related DOM elements"), `getResponse`, `isExpired`, `execute`, and `turnstile.ready(cb)`. Source: [CF] get-started/client-side-rendering. [LAB]: `render(HTMLElement, …)` returns e.g. `cf-chl-widget-aljjw`; a second `render` into the same container is rejected with a console warning and returns the same id; `getResponse`/`isExpired` on a removed or unknown id **throw** `TurnstileError: Could not find widget`; `getResponse` right after `reset` is `undefined` and a new token arrives later through `callback` (verified: two `callback` calls).
- Fact: `api.js` "must be fetched from the exact URL shown above. Proxying or caching this file will cause Turnstile to fail when future updates are released." [LAB]: `…/v0/api.js?render=explicit` answers with a redirect to a versioned file (`/turnstile/v0/b/<hash>/api.js`), 28 KB transferred; the iframe document adds about 99 KB (total about 127 KB with a dummy key). Source: [CF] get-started/client-side-rendering; [LAB].
- Fact: option table (JS name; allowed values; default). Source: [CF] widget-configurations (Last updated Jun 28, 2026):
  - `sitekey` (required). `action`: up to 32 characters of `A-Za-z0-9_-`. `cData`: up to 255 of the same set (not needed here).
  - `callback(token)`, `error-callback(code)`, `expired-callback()` ("invoked when the token expires and does not reset the widget"), `timeout-callback()` (interactive challenge not solved in time; "will reset the widget"), `before-interactive-callback()`, `after-interactive-callback()`, `unsupported-callback()`.
  - `theme`: `light`/`dark`/`auto` (default `auto`). `language`: `auto` (default) or an ISO 639-1 code or language-country code. `size`: `normal`/`flexible`/`compact` (default `normal`). `appearance`: `always` (default)/`execute`/`interaction-only`. `execution`: `render` (default)/`execute`.
  - `retry`: `auto` (default)/`never`; `retry-interval`: positive integer under 900000 ms, default 8000. `refresh-expired`: `auto` (default)/`manual`/`never`. `refresh-timeout`: same values, Managed mode only. `response-field`: boolean, default `true` (creates a hidden input `cf-turnstile-response`); `response-field-name`. `tabindex`: iframe tabindex, default 0. `feedback-enabled`: default `true`.
- Fact: dimensions "Normal 300 px × 65 px; Flexible 100% (min: 300px) × 65 px; Compact 150 px × 140 px"; size applies to Managed and Non-Interactive widgets only. Source: [CF] widget-configurations. [LAB] (iframe boxes at a 360 px viewport, 278 px slot): `normal` 300×65, `flexible` 300×65 (style `width:100%; max-width:100vw; min-width:300px`), `compact` 150×140. So **neither `normal` nor `flexible` fits 280 px**; they stick out of the slot by 22 px (still inside our 24 px card padding, so no page-level overflow at 360 px).
- Fact: token lifetime 300 s, single use ("Expired or used tokens must be replaced with fresh challenges"). Source: [CF] client-side-rendering ("Security requirements"). Server side: [P1-05 note](2026-10-05-P1-05-api-worker.md) section 3.
- Fact: `language`. Supported codes (Last updated May 5, 2026): the **only Arabic entry is "Arabic (Egypt)": `ar-eg`, short `ar`**. If a code is unsupported "Turnstile falls back to English" (docs). [LAB]: `language: "ar"` and `"ar-eg"` render Arabic (iframe `title` "عنصر واجهة المستخدم الذي يحتوي على تحدي أمان Cloudflare"; the success text reads "تم بنجاح!"); `"ar-ae"` logs `Language ar-ae is not supported, falling back to: ar-eg`; `"en"` gives the English title "Widget containing a Cloudflare security challenge". `auto` follows the browser language, so an Arabic page opened in an English browser would show an English widget unless `language` is set. Source: [CF] reference/supported-languages; [LAB].
- Fact: RTL. [LAB] (page `dir="rtl"`, 278 px slot): `compact` sits at the inline start (right edge of the slot), `normal`/`flexible` start at the right edge and overflow to the left; the widget's own content is right-to-left with `language: "ar"`; `scrollWidth` stayed 360. Screenshots viewed, not asserted.
- Fact: `appearance`/`execution`. [LAB] with the dummy key: `appearance: "interaction-only"` renders a **1×1 iframe with `tabindex="-1"` and `aria-hidden="true"`**, the slot has height 0, there is no Tab stop, and the token still arrives through `callback`. With `execution: "execute"` the callback fires only after `turnstile.execute(id)`. A visible `compact` widget added **three Tab stops** before the next button. Source: [CF] widget-configurations (descriptions); [LAB].
- Fact: errors. Without an `error-callback`, Turnstile "will throw a JavaScript exception upon error"; if the callback returns a truthy value Turnstile treats the error as handled, otherwise it logs a console warning. By default it retries automatically (`retry: auto`) and "the error callback can be invoked multiple times for the same underlying issue". Codes (Last updated Sep 25, 2026): `110100`/`110110`/`400020` invalid sitekey, `110200` domain not authorized, `110600` challenge timed out (visitor's clock or slow), `110620` interaction timed out, `200100` clock or cache problem, `200500` iframe load error ("check if `challenges.cloudflare.com` is blocked"), `300*`/`600*` generic failure, `400021` sitekey domain mismatch, `400070` sitekey disabled; a `401` in the console is expected and harmless. [LAB]: the always-fail key `2x00000000000000000000AB` calls `error-callback` with the code `600010` (a **string**: `typeof` was `"string"`; Cloudflare's own example does `Math.floor(errorCode / 1000)`, which coerces) and, with no callback, the page gets `Uncaught TurnstileError: [Cloudflare Turnstile] Error: 600010.` Source: [CF] troubleshooting/client-side-errors, …/error-codes; [LAB].

#### A2. Loading lazily, CSP and privacy

- Fact: Cloudflare says to "execute the Turnstile script as early upon the visitor's page entry as possible, so that the verification is complete and the interaction is available once the visitor attempts an action", and also lists deferral as supported ("Performance optimization: Defer verification to reduce initial page load time", explicit rendering for "conditional rendering based on visitor interactions"). So lazy loading is **supported but not the recommended default**. Source: [CF] client-side-rendering, widget-configurations ("Execution modes").
- Fact: [LAB] four lazy variants, script injected on the first `focus` of an input: (1) `async=true` + `&onload=cb` works; (2) `async=false` + `script.onload` + `turnstile.ready(cb)` works; (3) `async=true` + `script.onload` + `turnstile.render` **without** `ready()` works (`window.turnstile` is an object at `onload`); (4) `async=true` + `script.onload` + `turnstile.ready()` **fails**: `Uncaught TurnstileError: Remove async/defer from the Turnstile api.js script tag before using turnstile.ready()` (and a console warning that `ready()` "would break if called before the api.js script is loaded"). A static `<script async defer>` with `&onload=` also works. `window.turnstile` stayed `undefined` until the focus. `<link rel="preconnect" href="https://challenges.cloudflare.com">` is Cloudflare's optional hint (client-side-rendering).
- Fact: CSP. Cloudflare: "script-src: `https://challenges.cloudflare.com`; frame-src: `https://challenges.cloudflare.com`" (or a nonce, which Turnstile propagates; it works with `strict-dynamic`); `connect-src 'self'` is only for pre-clearance. [LAB]: under `default-src 'none'; script-src 'unsafe-inline' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; style-src 'self'; connect-src 'none'; img-src 'self' data:` the widget rendered and returned a token with **no CSP violation** logged, so no `style-src 'unsafe-inline'` and no `connect-src` entry is needed for Turnstile itself. The iframe carries `sandbox="allow-same-origin allow-scripts allow-popups"` and `allow="cross-origin-isolated; fullscreen; autoplay; keyboard-map; gamepad; xr-spatial-tracking"`. Source: [CF] reference/content-security-policy (Last updated May 5, 2026); [LAB].
- Fact: privacy. The Turnstile Privacy Addendum (Last updated June 18, 2025, more than 12 months old): Turnstile "processes a variety of client-side signals … such as client IP address, TLS Fingerprint, User-Agent Header and Sitekey and associated origin"; Cloudflare "does not have the ability to directly identify any individuals" from them; the signals are used to detect and block bots and to improve Turnstile; Cloudflare is **processor** for the first purpose (the website operator is the controller) and **controller** for improving Turnstile; no advertising use is stated; cookies: the signals are "strictly necessary" and the addendum points to the Cookie Policy and the developer docs. The developer docs mention a cookie only for pre-clearance (`cf_clearance`), which we do not use. "As a condition of enabling invisible mode, you must reference Cloudflare's Turnstile Privacy Addendum in your own privacy policy" (Invisible is a widget mode; ours is Managed, but see Pitfalls). [LAB]: with the dummy key **no cookies, no `localStorage`, no `sessionStorage`** were set and the page only contacted `challenges.cloudflare.com`. Source: https://www.cloudflare.com/turnstile-privacy-policy/; [CF] concepts/widget; [LAB].

#### A3. Accessibility of the widget

- Fact: "Turnstile is WCAG 2.2 AA compliant" (Cloudflare's own claim, overview page Last updated 2026-08-14). A search result claims a 2026 redesign and AAA conformance; I found no independent audit (unverified). Source: [CF] turnstile/index.md. WCAG's non-text content criterion has a CAPTCHA clause: text alternatives that "identify and describe the purpose" plus "alternative forms of CAPTCHA using output modes for different types of sensory perception". Source: [WCAG] 1.1.1.
- Fact: [LAB] the iframe has a `title` (localised by `language`), `tabindex="0"` (configurable with `tabindex`), and `interaction-only` marks it `aria-hidden` with `tabindex="-1"` (see A1). The widget is the only part Cloudflare controls: the page still owes the visitor a message when the widget fails to load, errors or expires (codes above), because `error-callback` is the only signal.

#### A4. Testing

- Fact: dummy keys (Last updated May 5, 2026). Site keys: `1x00000000000000000000AA` always passes (visible), `2x00000000000000000000AB` always fails (visible), `1x00000000000000000000BB` always passes (invisible), `2x00000000000000000000BB` always fails (invisible), `3x00000000000000000000FF` forces an interactive challenge (visible). Secret keys: `1x0000000000000000000000000000000AA` passes, `2x0000000000000000000000000000000AA` fails, `3x0000000000000000000000000000000AA` returns `timeout-or-duplicate`. They "work on any domain, including localhost". The dummy sitekeys produce the token `XXXX.DUMMY.TOKEN.XXXX` (21 characters; [LAB] confirmed). Docs: "Test secret keys: Only accept the dummy token, reject real tokens." **Conflict:** the P1-05 probe found the pass secret accepts any token (including `"abc"`) and answers `hostname: "example.com"` with `metadata.result_with_testing_key: true`, and the docs' example shows `hostname: "localhost"`; the api Worker already handles this (test mode only). Source: [CF] troubleshooting/testing; [P1-05 note](2026-10-05-P1-05-api-worker.md) section 3.
- Fact: the dummy widget shows a red caption "For testing only. If seen, report to site owner" in the iframe (screenshots viewed; it would appear in any screenshot that includes a real dummy widget). [LAB].
- Fact (why E2E mocks `api.js`): Cloudflare says automated suites "are detected as bots by Turnstile" and the dummy keys avoid that, but the repo rule is "No real calls to third parties" (docs/testing.md). So `page.route` serves a fake `api.js`; the real server-side secret is never involved because the api is mocked too. [LAB]: the fake below was run against a loader like the one recommended (render, solve, `reset` issues a second token, `fail`, `expire`; zero requests leaked to Cloudflare).
- Fact: **`route.fulfill` bypasses CORS.** [LAB] (Playwright 1.63.0, Chromium 153): a cross-origin `fetch` with `Content-Type: application/json` to a routed host succeeded with no `Access-Control-Allow-Origin` header, and the route handler never saw an `OPTIONS` preflight. E2E with a mocked api therefore proves nothing about CORS or the preflight; those stay covered by `apps/api` tests and `pnpm db:test:api`.

### B. Accessible errors for a static, client-validated form that posts JSON

- Fact: GOV.UK validation pattern: "Turn off HTML5 validation … add 'novalidate' to your form tags. Do not add 'required' to your input fields" (because the style, placement and content of native messages cannot be made consistent, and the Design System's error components are known to be accessible); "Do not validate when the user moves away from a field. Wait until they try to move to the next part"; show the page again "with the form fields as the user filled them in"; "add 'Error: ' to the beginning of the page `<title>`"; show an error summary "at the top of the page, and move keyboard focus to it"; show an error message next to each field; ignore unwanted characters ("spaces, invisible characters or punctuation") instead of failing on them; server-side validation is always needed. Source: [GOVUK] patterns/validation.
- Fact: GOV.UK error summary: always show it, "even if there's only one"; move focus to it; include the heading "There is a problem"; "link to each of the answers that have validation errors" (to the field itself for single-field answers); "make sure the error messages in the error summary are worded the same as those which appear next to the inputs". The markup is `<div class="govuk-error-summary" data-module="govuk-error-summary"><div role="alert"><h2 class="govuk-error-summary__title">…</h2><div class="govuk-error-summary__body"><ul class="govuk-list govuk-error-summary__list"><li><a href="#field-id">message</a></li>…`. Error message: placed "after the question text and hint text" with a red border on the field, a visually hidden "Error:" prefix (default "Error"), and the input has `aria-describedby="<id>-error"`. Optional fields: "add '(optional)' to the labels of optional fields. Never mark mandatory fields with asterisks." Source: [GOVUK] components/error-summary, components/error-message, patterns/question-pages.
- Fact: WAI notifications tutorial: list errors at the top, "a distinctive heading", each item referencing the label, describing the error, saying how to correct it and linking to the control; for dynamically inserted lists "the role attribute set to alert"; associate field messages with `aria-describedby`; "it is convenient to set the focus to the first input element that contains an error". WAI validation tutorial: the `required` attribute programmatically marks required controls, `aria-required="true"` informs assistive technologies redundantly; native dialogs "respect the settings and preferences of the user in the web browser (and operating system) such as … language"; "be forgiving of different input formats", e.g. telephone numbers with different separators. **Conflict between sources:** GOV.UK says focus the summary, WAI says focus the first invalid field (and `role="alert"` for the list); both are valid ways to meet 3.3.1, we follow GOV.UK because its summary links to every field. Source: [WAI] tutorials/forms/notifications, validation (older material, check against the WCAG text below).
- Fact: WCAG 2.2 text. 3.3.1 Error Identification (A): "If an input error is automatically detected, the item that is in error is identified and the error is described to the user in text." 3.3.3 Error Suggestion (AA): suggestions are provided when known. 4.1.3 Status Messages (AA): status messages "can be programmatically determined through role or properties such that they can be presented to the user by assistive technologies without receiving focus". Understanding 4.1.3: messages that take focus are a change of context and are out of scope; techniques ARIA22 (`role=status` for success or results) and ARIA19 (`role=alert` for errors, "only necessary where a change of context does not take place"); "5 errors on page" is a listed example. 3.3.7 Redundant Entry (A): information entered earlier in the same process must be auto-populated or selectable (so never clear the form on a failed send). 2.5.8 Target Size (Minimum) (AA): pointer targets at least 24×24 CSS px (our inputs and button use `min-h-11`, 44 px). 1.3.5 Identify Input Purpose (AA): use valid `autocomplete` tokens (`name`, `tel`, `email`). Source: [WCAG] https://www.w3.org/TR/WCAG22/, Understanding 4.1.3 and 3.3.1.
- Fact: native validation messages are not in the page language. MDN: they "depend on the browser locale, which means that you can have a page in one language but an error message displayed in another language". [LAB]: in Chromium with `<html lang="ar" dir="rtl">`, `input.validationMessage` is "Please fill out this field." (also with the browser locale `ar-AE`); the email and pattern messages are English too. An Arabic page on an English browser would show English bubbles, which the project rules forbid. Source: MDN Form validation; [LAB].
- Fact: `disabled` versus `aria-disabled`. [LAB] (Chromium): setting `disabled` on the **focused** submit button moves `document.activeElement` to `<body>` (focus lost); `aria-disabled="true"` keeps focus on the button but a click or Enter still fires `submit`, so the handler must ignore it while busy.
- Fact: success state (reasoned, not run with a screen reader). The submit button has focus when the visitor sends; replacing the form with a success panel removes it, and [LAB] showed that even disabling the focused button drops focus to `<body>`, so move focus on purpose: give the panel's heading `tabindex="-1"` and call `focus()`. Per Understanding 4.1.3 a message that takes focus is a change of context and needs no `role=status`; use `role=status` only for messages that must not move focus ("Sending…", "Waiting for the security check"). Using both on the same text risks double announcements. Source: [WCAG] Understanding 4.1.3; [WAI] notifications ("Using the main heading"); [LAB] for the focus loss.
- Fact: axe-core 4.13.0 over a prototype of the recommended markup (novalidate form, labels with `(required)` text, valid `autocomplete`, 44 px controls, honeypot, summary, busy button, success panel) in EN LTR and AR RTL at 360 px, four states each: **no violations** except `heading-order` when the error summary heading (an `h3`) came before the section's `h2`; put the summary after the section heading and one level below it. `autocomplete-valid`, `label`, `target-size` and `aria-hidden-focus` pass. [LAB].
- Fact: honeypot hiding. [LAB] (axe 4.13.0, Chromium, 360 px, LTR and RTL): `aria-hidden` wrapper **without** `tabindex="-1"` on the input → axe `aria-hidden-focus` violation and the honeypot is the **first Tab stop**; with `tabindex="-1"` → clean, and it is skipped by Tab. `inert` also passes. A wrapper hidden with `position:absolute; left:-9999px` gave `scrollWidth` 10359 in RTL (and `right:-9999px` does the same in LTR); a 1×1 clip box (`position:absolute; width:1px; height:1px; margin:-1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap`) is clean in both. `display:none` makes Playwright's `fill()` time out, so a browser-automation bot cannot trigger it either (weak honeypot); the clip box stayed fillable. Source: [LAB].
- Fact: password managers. 1Password's developer docs: "If you don't want 1Password to offer to save or fill on a field, you can use the `data-1p-ignore` or `data-op-ignore` attribute", and it detects fields by label `for`, `autocomplete` tokens and a unique `id`/`name`. MDN: "In most modern browsers, setting autocomplete to 'off' will not prevent a password manager from … automatically filling in those values" (for login fields). Community sources list `data-lpignore="true"` (LastPass), `data-bwignore` (Bitwarden, also described as "Web Developer Autofill Exclusion"), `data-form-type="other"` (Dashlane), `data-protonpass-ignore` (Proton Pass); an article dated 2025-12-30 reports password managers filling honeypots and overriding `autocomplete="off"`. Source: https://www.1password.dev/web/compatible-website-design/; MDN autocomplete; [WEB] stefanjudis.com, dev.to (secondary).
- Fact: digits. [LAB] (Node 24): `"٠٥٠".normalize("NFKC")` does **not** change Arabic-Indic or Extended Arabic-Indic digits (it does convert full-width `０５０`), so an explicit mapping is needed: U+0660–0669 and U+06F0–06F9 → `0`–`9` (offset from `0x0660` / `0x06F0`; full-width U+FF10–FF19 from `0xFF10` for free). `inputmode="tel"` only picks a keypad: Apple and Android user reports say Arabic keyboards offer Eastern Arabic numerals, controlled by the OS keyboard, not by the page. Source: [LAB]; MDN inputmode; [WEB] discussions.apple.com threads (community).
- Fact: what the server refuses (relevant to cleaning). `phone` must match `^\+?[0-9][0-9 ()-]{5,19}$` after trimming, so the first character must be `+` or a digit (`(04) 321 0987` fails) and dots, slashes and any direction mark fail; names and emails may not contain U+200B–U+200F, U+2060–U+2064, U+FEFF, U+061C, U+180E (format characters) or U+202A–U+202E, U+2066–U+2069 (bidi controls). [LAB]: a number copied from WhatsApp arrives wrapped in U+202A … U+202C (invisible) and fails the regex; the clean-up in section Recommended approach turns all nine sample numbers (WhatsApp copy, Arabic-Indic and Persian digits, dots, en dashes, NBSP and RLM, `(04) 321 0987`, `+971 (0) 4 …`) into strings the regex accepts. Source: `packages/data/src/schemas.ts` (`PHONE`, `visitorLine`), `packages/data/src/text.ts`; [LAB].

### C. Structured data: LocalBusiness

- Fact: Google's LocalBusiness page (Last updated 2026-09-08): **required** `address` (`PostalAddress`, "Include as many properties as possible") and `name`; **recommended** `geo` (latitude and longitude with at least 5 decimals), `openingHoursSpecification`, `telephone` ("include the country code and area code"), `url` ("fully-qualified URL of the specific business location. The URL must be a working link"), `priceRange` (shorter than 100 characters), `department`, `menu`, `servesCuisine`, and `review`/`aggregateRating` (only for sites that capture reviews about **other** businesses; do not use them for a business's own reviews). "Use the most specific LocalBusiness sub-type possible"; multiple types are an array and "`additionalType` isn't supported". "You can add LocalBusiness structured data to any page on your site, though it may make more sense to put it on a page that contains information about your business." LocalBusiness is an Organization subtype, so Organization's fields apply too. Source: [GSC] structured-data/local-business.
- Fact: `openingHoursSpecification`: `dayOfWeek` accepts `https://schema.org/Monday` … `https://schema.org/Sunday` "We also support the short names without the URL prefix (for example, Monday)"; `opens`/`closes` "in hh:mm:ss format" (Google's own example uses `"11:30"`: a small inconsistency); `validFrom`/`validThrough` (YYYY-MM-DD) mark a seasonal closure. schema.org: "The place is open if the opens property is specified, and closed otherwise" and "If the value for the closes property is less than the value for the opens property then the hour range is assumed to span over the next day"; `Time` is "hh:mm:ss[Z|(+|-)hh:mm]". So a closed day is simply left out; two shifts on one day are two specifications. Source: [GSC] local-business; [SO] OpeningHoursSpecification, Time.
- Fact: images. The LocalBusiness property table does not list `image`; only the Restaurant carousel does ("one or more images", crawlable and indexable, relevant to the page, "minimum of 50K pixels", ratios 16x9, 4x3, 1x1). General guidelines: image URLs "must be crawlable and indexable" and relevant to the page. Organization `logo`: at least 112×112 px, looks right on a white background. Source: [GSC] local-business, sd-policies, organization.
- Fact: address. Organization's `address` text: "Include all properties that apply to your country"; `addressCountry` is "the two-letter ISO 3166-1 alpha-2 country code" (`AE`); `addressLocality` is the city; `addressRegion` "if applicable. For example, a state" (for the UAE: the emirate); `streetAddress` "the full street address"; `postalCode` the postal code. The UAE has no postal-code system (mail goes to P.O. boxes), so omit `postalCode`. Source: [GSC] organization; Wikipedia "List of postal codes" (tertiary: "UAE does not use a postal code system"); [WEB] propertyfinder.ae. Whether a missing `addressLocality`/`streetAddress` triggers a Rich Results warning is unverified.
- Fact: subtypes (schema.org). Direct subtypes of `LocalBusiness` include `AutomotiveBusiness`, `ChildCare`, `Dentist`, `DryCleaningOrLaundry`, `EmergencyService`, `EmploymentAgency`, `EntertainmentBusiness`, `FinancialService`, `FoodEstablishment`, `GovernmentOffice`, `HealthAndBeautyBusiness`, `HomeAndConstructionBusiness`, `InternetCafe`, `LegalService`, `Library`, `LodgingBusiness`, `MedicalBusiness`, `ProfessionalService`, `RealEstateAgent`, `RecyclingCenter`, `SelfStorage`, `ShoppingCenter`, `SportsActivityLocation`, `Store`, `TouristInformationCenter`, `TravelAgency`, and others. Children: `HomeAndConstructionBusiness` → Electrician, GeneralContractor, HVACBusiness, HousePainter, Locksmith, MovingCompany, Plumber, RoofingContractor; `HealthAndBeautyBusiness` → BeautySalon, DaySpa, HairSalon, HealthClub, NailSalon, TattooParlor; `AutomotiveBusiness` → AutoBodyShop, AutoDealer, AutoPartsStore, AutoRental, AutoRepair, AutoWash, GasStation, MotorcycleDealer, MotorcycleRepair; `FoodEstablishment` → Bakery, BarOrPub, Brewery, CafeOrCoffeeShop, Distillery, FastFoodRestaurant, IceCreamShop, Restaurant, Winery; `LegalService` → Attorney, Notary; `FinancialService` → AccountingService, AutomatedTeller, BankOrCreditUnion, InsuranceAgency; `Store` has 30 children (Florist, GroceryStore, JewelryStore, …). `ProfessionalService`, `DryCleaningOrLaundry`, `RealEstateAgent` and `TravelAgency` have no children. **`EducationalOrganization` is not a `LocalBusiness` subtype** (it sits under `Organization` and `CivicStructure`); its children are CollegeOrUniversity, ElementarySchool, HighSchool, MiddleSchool, Preschool, School. Source: [SO] LocalBusiness and each type's page, read 2026-10-06.
- Fact: multilingual. Google's LocalBusiness, Organization, general structured-data guidelines and "localized versions" pages contain **no multilingual structured-data guidance**. What they do say: "Put the structured data on the page that it describes"; "Don't mark up content that is not visible to readers of the page"; "Your structured data must be a true representation of the page content"; for duplicate pages "place the same structured data on all page duplicates". So each language page carries markup in that page's language. schema.org: `inLanguage` is "used on" BroadcastService, CommunicateAction, CreativeWork, Event, LinkRole, PronounceableText, WriteAction (not Organization or LocalBusiness); `availableLanguage` is used on ContactPoint, Course, LodgingBusiness, ServiceChannel, TouristAttraction. Source: [GSC] sd-policies, localized-versions; [SO] inLanguage, availableLanguage. SEO blogs (linguise.com, multilipi.com; undated, weak evidence) recommend the same `@id` across languages with localized values; `@id` is not discussed by Google on these pages (unverified for Google).
- Fact: validators. `schema-dts` 2.1.0 (2026-10-02), Apache-2.0, `google/schema-dts` (README: "not an officially supported Google product"), types only, one dependency `schema-dts-lib`; v2.0.0 (2026-03-23) tracks Schema.org v30 with two breaking typing changes; earlier release 1.1.5 was 2025-03-01; open issues are mostly feature requests. It type-checks property names and value types but **all schema.org properties are optional there, so it cannot enforce Google's required `name` and `address`**. Other options found on npm: `structured-data-testing-tool` 4.5.0 (last release 2020-03-11, stale); `jsonld` 9.0.0 (a JSON-LD processor, does not know Google's rules). Google's Rich Results Test and validator.schema.org are online tools only (manual). Next.js's bundled guide shows `schema-dts` as optional typing. Source: [NPM] `npm view schema-dts`, `gh release view`, `gh issue list`; apps/studio `node_modules/next/dist/docs/01-app/02-guides/json-ld.md`.
- Fact: safe embedding. Next.js's bundled guide: `JSON.stringify` "does not sanitize malicious strings used in XSS injection"; replace `<` with its escape, the six characters `\u003c`. [LAB] (Chromium 153 parsing real HTML): owner text `Bob</script><img src=x onerror=alert(1)>` in an unescaped `<script type="application/ld+json">` made the parser close the script and create **two `<img>` elements** (one per field) and the JSON no longer parsed; `x<!--<script>y` (unclosed) **swallowed the rest of the page** (`#after` missing). With `.replace(/</g, "\\u003c")` alone every case produced one script, no injected element, valid JSON, and `JSON.parse(script.textContent).name` was identical to the original (including `</SCRIPT >`, `&amp;`, Arabic text, U+2028 and U+2029). Escaping `>`, `&`, U+2028 and U+2029 as well (Django `json_script` style) changed nothing in the parse; it is optional hygiene. Source: [LAB]; Next.js bundled docs.
- Fact: in the repo's snapshot, `profile` (strict) has `name` (localized), `phone` and `whatsapp` (`+` and digits with spaces, 7–20 characters), `email`, `hours` (`days` as `mon…sun`, `open`/`close` as `HH:MM`, default `[]`), `location.address` (**one localized free-text string**, optional) and `location.mapUrl`, and `social` (https URLs). There is **no business type, no coordinates, no logo/image and no price range**; a missing Arabic address is left out of the Arabic snapshot (`snapshot.ts` line 344). Source: `packages/engine/src/schemas.ts` lines 29–53, `packages/engine/src/snapshot.ts`.

## Conflicts and decisions for the user

1. **The P1-06 form shell versus the API contract (workers.md section 7).** The shell (`packages/sections/src/contact-form/component.tsx`) renders `name` (the contract says `customer_name`), a hidden `form` input, and, for quotes, a `service` select. The contract and `submitRequestBody` (a strict object) accept **no** `form` and **no** `service`, and the P1-06 security review said "the form type from the route, never a hidden field". The renderer must build the JSON by hand. **Decision needed for `service`:** (a) fold the chosen service's localized name into `message` (for example a first line "Service: …"), no contract change; or (b) extend the contract, `submit_request` and the database (P1-04/P1-05 follow-up) with an optional `service_id`. Option (a) is the only one that ships inside P1-10's scope; (b) is the better data model.
2. **Required fields.** The shell requires `phone` and `message` and marks `email` optional; the contract requires **one of** `phone`/`email` and `message` is optional. A visitor with only an email cannot submit through the shell. Recommend: no field-level `required` on phone and email, a "phone or email" rule in the client validation (summary link to the phone field, the same field the server reports: `fields: ["phone"]`), and a hint text; `message` required only on quotes if the product wants it (a product decision).
3. **Missing contract fields in the shell.** `locale` (from the page), `consent_text_version` (a constant bound to the notice text, see below) and `marketing_opt_in` (an unticked, separate checkbox) are required by the contract and absent from the shell. The prompt says "consent checkbox per plan §23", but plan §23 asks for a bilingual privacy notice on every form, the consent text version, and an **unticked, separate marketing opt-in**, not a required "I agree" box. Treat the checkbox as the marketing opt-in unless the user says otherwise; the PDPL specifics need a lawyer (plan §23 itself says so). Add Cloudflare to the sub-processors in the DPA text.
4. **Honeypot recipe.** The contract's four attributes are right and verified, but "hidden with CSS" must not mean off-screen with physical offsets (RTL scroll area, `checkPage()` in the shared Playwright fixture fails on it) and should not be `display:none` (weak). Also a gap rather than a conflict: a DOM field named `website` is a likely target for password managers and browser autofill (not tested), and the DOM `name` can differ while the JSON key stays `website`.
5. **Phone and name clean-up.** P1-05 left "visitors typing Arabic-Indic digits or pasting names with direction marks are refused" to the renderer. Cleaning must also drop `(`, `)`, `.`, `/` and the direction marks (the regex requires the first character to be `+` or a digit). A shared helper in `@alahillah/data` would keep the renderer in step with the server rules; until then, the renderer holds its own copy with a test.
6. **No idempotency key in the contract.** After a timeout or a network error the visitor cannot know whether the request arrived; a retry creates a second request (the fill-time check does not stop it). Not in P1-10's scope; record as a follow-up and word the network-error message so that it does not claim nothing was sent.
7. **`data-action` wording.** With explicit rendering the option is `action` (the `data-action` attribute is for implicit rendering); the value is still exactly `enquiry` or `quote`.
8. **Business type for JSON-LD.** `site.json` has no field for it. Options: a default `LocalBusiness` for every site (no engine change, weaker for Google), or an optional `profile.businessType` (an engine minor change per `.claude/rules/sections.md`, copied from templates, never rewriting delivered sites). Decision for the user.

## Recommended approach

### 1. Turnstile loader and widget (client component)

Own thin code, no new dependency (`@types/cloudflare-turnstile` 0.2.2 MIT and `@marsidev/react-turnstile` 1.6.1 MIT exist; neither is needed for about 40 lines).

```ts
// lib/turnstile.ts (sketch)
type Options = {
  sitekey: string;
  action: "enquiry" | "quote";
  language: "ar" | "en"; // never "ar-ae"
  theme: "light";
  size: "compact" | "flexible"; // compact when the slot is under 300 px
  appearance: "interaction-only";
  "response-field": false; // we post JSON; no hidden input
  callback: (token: string) => void;
  "error-callback": (code: string | number) => true; // truthy = handled
  "expired-callback": () => void;
  "timeout-callback": () => void;
  "unsupported-callback": () => void;
  "before-interactive-callback": () => void; // reveal + announce the check
};
export type TurnstileApi = {
  render(el: HTMLElement, o: Options): string;
  reset(id: string): void;
  remove(id: string): void;
  getResponse(id: string): string | undefined;
  isExpired(id: string): boolean;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let pending: Promise<TurnstileApi> | undefined;
export function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  pending ??= new Promise<TurnstileApi>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SRC;
    s.async = true; // so do NOT use turnstile.ready()
    s.onload = () =>
      window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile_missing"));
    s.onerror = () => {
      pending = undefined;
      reject(new Error("turnstile_blocked"));
    }; // ad blocker, offline
    document.head.append(s);
  });
  return pending;
}
```

Start it from an `IntersectionObserver` (`rootMargin` about `400px 0px`) or the form's first `focusin`, whichever comes first (Cloudflare prefers early execution; the token then usually exists by the time the form is filled, and the Worker's 3 s minimum fill time gives the challenge a head start). In the effect cleanup call `remove(widgetId)` (React Strict Mode double effects and a second `render` into the same element are rejected by the API). Keep the token in a ref set by `callback` and cleared by `expired-callback`, `reset` and errors. Place the slot after the notice and before the submit button. Use `before-interactive-callback` to scroll the slot into view and set a polite status ("Please complete the security check"). If the script fails to load, `error-callback` fires with a code, or `unsupported-callback` fires, show a bilingual status and let the visitor retry (reload hint for `200500`/blocked).

### 2. Submit flow, errors and the contract

1. `onSubmit`: `preventDefault`; ignore when busy; clean values (digits, invisible characters, parentheses); validate (name 1–120, phone or email, email shape, phone regex after cleaning, message at most 2000, consent version constant); on problems render the summary and focus it (CSS `scroll-margin` so a sticky header does not hide it: WCAG 2.4.11).
2. No token yet: do not call the api; status "Please wait for the security check to finish" (or send automatically when the token arrives).
3. Busy: `aria-disabled="true"`, label "Sending…", a `role="status"` region with the same text; guard the handler. `fetch(PUBLIC_FORMS_API_URL + "/v1/forms/" + type, { method: "POST", headers: { "Content-Type": "application/json" }, body, signal: AbortSignal.timeout(15000) })`; body = `locale, customer_name, phone, email, message, consent_text_version, marketing_opt_in, turnstile_token, website` (honeypot value) and `elapsed_ms: Math.round(performance.now() - shownAt)`.
4. Answers: `201` → remove the widget, replace the form with a panel whose heading gets `tabindex="-1"` and focus: `message[locale]`, the reference in `<bdi dir="ltr">`, the WhatsApp link. Errors: show `message[locale]` from the body, else the renderer's own text for `error.code` (all ten codes plus "network" and "unreadable answer" need EN and AR strings in `packages/i18n/messages/*/site.json`); `fields` → labels through a map (`customer_name` → the name label, `phone`, `email`, `message`; anything else → the form-level text); keep the values; token rules from the contract (keep after `invalid_request`/`rejected`, `reset` otherwise and wait for the new `callback`; a `verification_failed` on a kept token → reset and retry once).
5. A form-level failure still uses the summary (focus it, title "There is a problem", one non-link item).

Markup rules verified in the lab: `novalidate`; `aria-required`/`required` is harmless with `novalidate`; `aria-invalid="true"` and `aria-describedby` only on fields in error; the inline message `<p id="…-error"><span class="sr-only">Error:</span> …</p>` (translated: "خطأ:"); the summary heading one level below the section heading; logical classes only; `(optional)` rather than asterisks is GOV.UK's rule, the existing `*` plus visually hidden "(required)" also passes axe (do not change what P1-06 shipped without a reason).

### 3. Honeypot and clean-up

```tsx
<div aria-hidden="true" className="hp">
  {/* DOM name is not "website": posted as { website: value } */}
  <label htmlFor={`${id}-hp`}>Website</label>
  <input
    id={`${id}-hp`}
    type="text"
    name="hp_confirm"
    tabIndex={-1}
    autoComplete="off"
    data-1p-ignore
    data-lpignore="true"
    data-bwignore
    data-form-type="other"
  />
</div>
```

```css
.hp {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
```

```ts
const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\u061c\u180e\ufeff]/g;
const digits = (s: string) =>
  s.replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g, (c) => {
    const cp = c.codePointAt(0) ?? 0;
    return String(cp - (cp >= 0xff10 ? 0xff10 : cp >= 0x06f0 ? 0x06f0 : 0x0660));
  });
export const cleanPhone = (s: string) =>
  digits(s)
    .replace(INVISIBLE, "")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[()./]/g, "")
    .replace(/\s+/g, " ")
    .trim();
export const cleanLine = (s: string) => s.replace(INVISIBLE, "").replace(/\s+/g, " ").trim();
```

Tested in Node against the server regex: `"U+202A +971 50 123 4567 U+202C"`, `"+٩٧١ ٥٠ ١٢٣ ٤٥٦٧"`, `"050.123.4567"`, `"050–123–4567"` and an RLM-prefixed `٠٥٠ ١٢٣ ٤٥٦٧` all pass; the parentheses rule was added after `(04) 321 0987` failed (re-test it in the unit tests). The consent version: keep one constant with the notice texts (for example `privacy-2026-10`) and a unit test that hashes the EN and AR notice strings so changing the text without bumping the version fails (security review follow-up).

### 4. E2E fake for `window.turnstile` (tested in the lab)

Minimal surface: `render(el|selector, options)` → id, `reset`, `remove`, `getResponse`, `isExpired`, `execute`, plus test controls; **no `ready()`** on purpose (the real one throws with async scripts, so code that calls it fails the test). Serve it with `page.route("https://challenges.cloudflare.com/turnstile/v0/api.js**", (r) => r.fulfill({ contentType: "application/javascript", body: MOCK }))` and abort every other request to that host with `context.route("https://challenges.cloudflare.com/**", …)`. The site key in the fixture build can be a dummy key; add a build-output test that fails a production-mode build containing any of the five documented dummy site keys (the tokens would be rejected by the real secret).

```js
(() => {
  let counter = 0;
  const widgets = new Map();
  const mock = {
    autoSolve: true,
    renders: [],
    resets: 0,
    removes: 0,
    solve(id) {
      const w = widgets.get(id);
      if (!w) return;
      w.expired = false;
      w.token = `MOCK.TOKEN.${++counter}`;
      w.params.callback?.(w.token);
    },
    fail(id, code = 600010) {
      const w = widgets.get(id);
      if (w) {
        w.token = undefined;
        w.params["error-callback"]?.(String(code));
      }
    },
    expire(id) {
      const w = widgets.get(id);
      if (w) {
        w.token = undefined;
        w.expired = true;
        w.params["expired-callback"]?.();
      }
    },
  };
  window.__turnstileMock = mock;
  const find = (c) => (typeof c === "string" ? document.querySelector(c) : c);
  const need = (id) => {
    const w = widgets.get(id);
    if (!w) throw new Error("[Cloudflare Turnstile] Could not find widget " + id);
    return w;
  };
  window.turnstile = {
    render(container, params) {
      const el = find(container);
      if (!el)
        throw new Error("[Cloudflare Turnstile] Could not find widget for provided container.");
      for (const [id, w] of widgets) if (w.el === el) return id; // the real one warns, same id
      const id = `cf-chl-widget-mock${widgets.size + mock.removes + 1}`;
      widgets.set(id, { el, params: { ...params }, token: undefined, expired: false });
      mock.renders.push({ id, ...params });
      if (mock.autoSolve && params.execution !== "execute") setTimeout(() => mock.solve(id), 0);
      return id;
    },
    execute(id) {
      if (widgets.has(id)) setTimeout(() => mock.solve(id), 0);
    },
    reset(id) {
      const w = need(id);
      mock.resets++;
      w.token = undefined;
      w.expired = false;
      if (mock.autoSolve) setTimeout(() => mock.solve(id), 0);
    },
    remove(id) {
      const w = need(id);
      mock.removes++;
      w.el.replaceChildren();
      widgets.delete(id);
    },
    getResponse(id) {
      return need(id).token;
    }, // throws for an unknown id, like the real one
    isExpired(id) {
      return need(id).expired;
    },
  };
  const cb =
    document.currentScript && new URL(document.currentScript.src).searchParams.get("onload");
  if (cb && typeof window[cb] === "function") window[cb]();
})();
```

Use it to assert: sitekey and `action` (`enquiry`/`quote`), `language` per locale, `response-field: false`, a second token after a refused submit (`resets`), `remove` after success, and each failure path (`fail`, `expire`, script blocked by aborting the route). Mock the forms api with `page.route` too (remembering it ignores CORS).

### 5. JSON-LD builder, schema test and embedding

- Build one node per published locale, only when the locale has `name` and `address` (Google's required fields); otherwise emit nothing (or `Organization`: no required fields) rather than a node Google would flag. Put it on the home page, plus the page whose body shows the address and hours (Google: mark up only what is visible; the footer shows the address (P1-06), so check that the opening hours are visible on the page before marking them up; one page per locale is enough).
- Shape (values from the snapshot, locale-resolved with `pickLocalized`, absolute URLs on the **production host** from the snapshot, never a demo host):

```jsonc
{
  "@context": "https://schema.org",
  "@type": "LocalBusiness", // or a curated subtype / array of types
  "@id": "https://example.ae/#business", // same in en and ar
  "name": "<name for this locale>",
  "url": "https://example.ae/ar/", // this page's canonical URL
  "image": ["https://example.ae/og/ar.jpg"],
  "telephone": "+97143210987", // digits only after the +, from profile.phone
  "address": {
    "@type": "PostalAddress",
    "streetAddress": "<free text for this locale>",
    "addressCountry": "AE",
  },
  "openingHoursSpecification": [
    {
      "@type": "OpeningHoursSpecification",
      "dayOfWeek": ["https://schema.org/Monday", "https://schema.org/Tuesday"],
      "opens": "09:00:00",
      "closes": "18:00:00",
    },
  ],
  "sameAs": ["https://www.instagram.com/…"],
}
```

- Map `mon…sun` to the schema.org day URLs; `HH:MM` → `HH:MM:00`; leave closed days out; keep `close < open` (it means "next day" in schema.org; Google's handling is unverified); no `inLanguage`, no `availableLanguage`, no `review`/`aggregateRating`, no `geo`, no `priceRange` until the profile has data. Do not parse the free-text address into locality/region; if a structured emirate is wanted later, add optional profile fields.
- A curated subtype list for the studio (small UAE service businesses): `LocalBusiness` (default), `ProfessionalService`, `HomeAndConstructionBusiness` and its children, `HealthAndBeautyBusiness` and its children, `AutomotiveBusiness` and its children, `FoodEstablishment` (Bakery, CafeOrCoffeeShop, FastFoodRestaurant, IceCreamShop, Restaurant), `Store` and its children, `LegalService`, `FinancialService` (AccountingService, InsuranceAgency), `RealEstateAgent`, `TravelAgency`, `DryCleaningOrLaundry`, `MedicalBusiness`, `ChildCare`, `SportsActivityLocation`. For tutoring or training centres `EducationalOrganization` is outside `LocalBusiness`: test `["EducationalOrganization", "LocalBusiness"]` in the Rich Results Test before offering it (unverified).
- Test with a strict Zod schema in the renderer's unit tests (no new package): `@context` literal, `@type` in the curated list, `name` non-empty, `address.addressCountry === "AE"` and non-empty `streetAddress`, `telephone` `^\+[0-9]{8,15}$`, `url`/`image`/`sameAs` absolute https, day URLs from the seven schema.org values, `opens`/`closes` `^\d{2}:\d{2}:\d{2}$`, `strictObject` everywhere so an unknown or misspelt property fails, and EN and AR nodes share `@id` and differ only in localized values. Add a one-off manual checklist item: paste the built home page of the fixture into the Rich Results Test and validator.schema.org before launch (online only).
- If you still want compile-time property checking, `schema-dts` 2.1.0 (Apache-2.0, types only, `devDependency`) is acceptable, but with the strict Zod schema it adds little; CLAUDE.md rule 10 says prefer what is installed. Revisit when Phase 2 adds `Product`/`FAQPage`.
- Embedding: `<script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(node).replace(/</g, "\\u003c") }} />` (a plain `<script>` element, not `next/script`: the Next.js guide). Unit-test that the serialised string contains no `<` and that `JSON.parse` returns the original object for hostile text (`</script><img …>`, `<!--<script>`).

## Pitfalls / gotchas

- `turnstile.ready()` with an async or deferred script throws; dynamic scripts are async unless `async = false`. Use `script.onload` or the `onload` parameter instead.
- No `error-callback` means an uncaught exception on any widget error (verified); and the callback may fire repeatedly while it retries.
- `getResponse`, `isExpired`, `reset` and `remove` throw for an id that was removed: guard after success and in cleanup. React Strict Mode runs effects twice in development: remove in cleanup.
- After `reset()` the next token arrives asynchronously: the form must treat "no token" as a normal state and not post an empty `turnstile_token` (the Worker answers `verification_failed` and the visitor wastes a try).
- `language` must be set from the page locale (the default `auto` follows the browser); `ar-ae` is not supported and falls back to `ar-eg` with a console warning. The widget's own text is Cloudflare's, so Arabic wording there cannot be reviewed by us.
- The widget is not our component: its colours, caption, and the "Privacy • Help" links in the visible modes are fixed; `appearance: "interaction-only"` hides them for most visitors, so name Turnstile and link Cloudflare's addendum in the privacy notice (needed outright for Invisible mode, harmless for Managed). Draft English wording for the notice (the Arabic is written and reviewed by a person, ADR-0015): "This form is protected by Cloudflare Turnstile, which checks technical details of your connection and browser (such as your IP address, browser type and TLS fingerprint) to tell people from bots. See Cloudflare's Turnstile privacy addendum." Real-key cookie behaviour must be re-checked with the preview widget.
- Do not proxy, cache or self-host `api.js`, and do not add `<link rel="preload">` for it on pages without a form (Lighthouse "unused preconnect"/preload warnings, and 127 KB of transfer on first use).
- The visible widget adds three Tab stops; `interaction-only` adds none. A challenge that appears later shifts the layout: reserve nothing, announce it, and scroll it into view in `before-interactive-callback` (behaviour with a real Managed widget is unverified).
- E2E: the dummy widget draws a red "For testing only" caption inside its iframe; screenshots must not include a real dummy widget (the fake draws nothing). `route.fulfill` hides CORS bugs. Playwright's `fill()` cannot reach a `display:none` honeypot, so keep the clip recipe if a test fills it to prove the Worker's `rejected` path.
- axe `heading-order` fires when the error-summary heading skips a level or comes before the section heading; `aria-hidden-focus` fires for a honeypot without `tabindex="-1"`. In `ar-*` projects axe skips most Arabic colour contrast (docs/testing.md): check contrast in the `en-*` projects.
- Validation messages must be ours: with `novalidate`, never read `validationMessage`. Do not validate on blur (GOV.UK).
- Never put the Cloudflare secret or any real secret key in the build; the site key is public and the "no secrets in `out/`" scan must allow it (match by value from the build config, not a loose pattern). Reject the five dummy site keys in production builds.
- A Next.js static export emits inline scripts for hydration; the router's CSP (P1-12) needs hashes or `'unsafe-inline'` for them in addition to the Turnstile origin (not checked against a real export here: verify in P1-12). Do not send `Cross-Origin-Embedder-Policy: require-corp` on pages with a form (a cross-origin iframe would need cooperating headers; unverified for Turnstile) and keep the default `Referrer-Policy: strict-origin-when-cross-origin` (whether Turnstile needs the referrer is unverified).
- JSON-LD: do not mark up content that is not on the page; do not emit `review`/`aggregateRating` for the business's own reviews; Google's `opens`/`closes` text says `hh:mm:ss` while its example uses `hh:mm`: emit `HH:MM:00`. The JSON-LD `url` and `@id` use the production host; a demo build is `noindex`, so decide once whether demo pages carry the node (harmless either way).

## Unverified

- No screen reader (VoiceOver, NVDA, TalkBack) was run. Axe, focus checks and tab order were verified; announcement order for focus-to-summary with `role="alert"` inside it, and the success-panel focus, rest on GOV.UK and WAI guidance. Test with one real screen reader per platform before launch.
- Real (non-dummy) Turnstile behaviour: cookies or storage with a real site key, the Managed interactive challenge size and layout in the 280 px slot, `before-interactive-callback` timing, `refresh-expired: auto` after 300 s, extra requests, and whether `connect-src` or `style-src` entries are ever needed. Re-check once the preview widget exists (runbook workers.md 3.1; blocked by the security review M1 precondition).
- Whether `hostname` in the siteverify answer is `www.<host>` when the widget lists `<host>` (P1-05 open item).
- Cloudflare's WCAG 2.2 AA claim has no independent audit that I found; the AAA claim in one search snippet is unconfirmed.
- Password-manager attributes other than 1Password's: Bitwarden, LastPass, Dashlane and Proton Pass come from community sources; no password manager was run; Chrome's own address autofill against a field named `hp_confirm` was not tested.
- Arabic keyboards and `inputmode="tel"`: platform behaviour from user reports, not vendor docs.
- Google: how the Rich Results Test treats an address with only `streetAddress` and `addressCountry`, whether overnight `closes < opens` is read as next day, whether a same `@id` across language pages helps (Google has no statement), and whether `["EducationalOrganization", "LocalBusiness"]` is eligible.
- PDPL: whether a bare notice plus an unticked marketing opt-in satisfies Federal Decree-Law 45/2021 for contact forms (plan §23 says to confirm with a lawyer); whether Cloudflare must be listed as a sub-processor.
- The pinned Docker image was not run (daemon off); Chromium 153.0.8010.12 headless shell was used, and screenshots with the real widget were viewed but not committed.
- WAI tutorial pages are older material (pre-2023); the GOV.UK pages show no date in the fetched text.

## Sources

- Cloudflare Turnstile docs (raw markdown, fetched 2026-10-06; "Last updated"): get-started/client-side-rendering (Jun 17, 2026); get-started/client-side-rendering/widget-configurations (Jun 28, 2026); reference/supported-languages (May 5, 2026); reference/content-security-policy (May 5, 2026); troubleshooting/testing (May 5, 2026); troubleshooting/client-side-errors (May 5, 2026) and /error-codes (Sep 25, 2026); concepts/widget (Apr 16, 2026); tutorials/excluding-turnstile-from-e2e-tests (Apr 16, 2026); turnstile/index.md (dateModified 2026-08-14). Base URL `https://developers.cloudflare.com/turnstile/<page>/index.md`.
- Cloudflare Turnstile Privacy Addendum (Last updated June 18, 2025): https://www.cloudflare.com/turnstile-privacy-policy/
- GOV.UK Design System: https://design-system.service.gov.uk/patterns/validation/ , /components/error-summary/ , /components/error-message/ , /patterns/question-pages/ , /components/text-input/
- W3C WAI Forms tutorials: https://www.w3.org/WAI/tutorials/forms/notifications/ , /validation/ , /instructions/ , /labels/
- WCAG 2.2: https://www.w3.org/TR/WCAG22/ ; Understanding 4.1.3 https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html ; Understanding 3.3.1 https://www.w3.org/WAI/WCAG22/Understanding/error-identification.html
- MDN: https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Forms/Form_validation ; https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/autocomplete ; HTML Standard (form-control-infrastructure, `novalidate`): https://html.spec.whatwg.org/multipage/form-control-infrastructure.html
- 1Password developer docs: https://www.1password.dev/web/compatible-website-design/ . Community (weak): https://www.stefanjudis.com/snippets/turn-off-password-managers/ ; https://dev.to/alexisfranorge/why-your-honeypot-catches-humans-not-bots-3bcd (2025-12-30); Bitwarden community "Where is the developer information?" https://community.bitwarden.com/t/where-is-the-developer-information/31547 ; Apple Support threads on Arabic keyboard digits (discussions.apple.com/thread/7686820, /255769866).
- Google Search Central: https://developers.google.com/search/docs/appearance/structured-data/local-business (2026-09-08); /organization (2026-09-08); /sd-policies (2026-07-10); /generate-structured-data-with-javascript ; https://developers.google.com/search/docs/specialty/international/localized-versions
- schema.org (V30.1): https://schema.org/LocalBusiness , /OpeningHoursSpecification , /Time , /PostalAddress , /inLanguage , /availableLanguage , /EducationalOrganization and the subtype pages read for HomeAndConstructionBusiness, ProfessionalService, HealthAndBeautyBusiness, AutomotiveBusiness, FoodEstablishment, Store, LegalService, FinancialService, DryCleaningOrLaundry, RealEstateAgent, TravelAgency.
- npm: `schema-dts` 2.1.0, `schema-dts-lib` 1.1.0, `@types/cloudflare-turnstile` 0.2.2, `@marsidev/react-turnstile` 1.6.1 (`npm view`); GitHub google/schema-dts releases v2.0.0 and v2.1.0, issue #218. Wikipedia "List of postal codes" (UAE row); https://www.propertyfinder.ae/blog/abu-dhabi-postal-code/ (community).
- Repository: `docs/runbooks/workers.md` sections 3.1 and 7; `apps/api/src/forms.ts`, `turnstile.ts`, `http.ts`; `packages/data/src/schemas.ts`, `text.ts`; `packages/engine/src/schemas.ts`, `snapshot.ts`; `packages/sections/src/contact-form/component.tsx`; `packages/i18n/messages/*/site.json`; `docs/testing.md`; plan §20.1, §22, §23, §24; `apps/studio/node_modules/next/dist/docs/01-app/02-guides/json-ld.md`; notes [P1-05](2026-10-05-P1-05-api-worker.md), [P1-06](2026-10-05-P1-06-section-library.md), [P1-03 a11y](2026-10-04-P1-03-a11y-testing.md).
- Lab scripts (not committed): scratchpad `exp1.mjs` to `exp14.mjs` (widget sizes, RTL, CSP, lazy loading, failing key, execute mode, languages, validation message language, axe on the prototype form, honeypot variants, CORS with `route.fulfill`, `disabled` focus, JSON-LD escaping, the fake `api.js`).
