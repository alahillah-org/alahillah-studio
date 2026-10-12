# P1-14: portal routing, data fetching, privacy and time formatting

Date: 2026-10-12 · Prompt: [P1-14](../prompts/phase-1/P1-14-owner-portal.md) · Scope: the "client routing" and "data fetching/caching" research items only. Sign-in, PWA and hosting are separate notes.

Installed versions (from `pnpm-workspace.yaml`; this worktree has no `node_modules`, so nothing could be read from `pnpm why`): react 19.3.0, react-dom 19.3.0, vite 8.3.2, use-intl 4.14.9, @supabase/supabase-js 2.117.2, zod 4.6.5, vitest 5.0.3. **Not installed:** any router, TanStack Query.

Evidence labels: **[V]** verified from a fetched source, a package file or a command run on 2026-10-12; **[I]** inference; **[U]** unverified.

## Summary (what to do)

- **Routing: hand-roll a small History API router (about 80 lines, zero dependencies)** and validate the URL with the installed Zod. Fallback if the team prefers a library: `react-router@8.4.0` in declarative mode (`BrowserRouter`). Do not use TanStack Router (largest, fastest release cadence) or wouter (Unlicense, outside rule 10's license list).
- **Data: add `@tanstack/react-query@5.104.2` (MIT, one dependency, about +11 KB gzip)** for requests, request events and the site status. Leave the catalog editors on their own `useCatalog` hook; do not rewrite them.
- **Website status: poll the `sites` row** (members may `select` it; `site_releases` is private and not readable) every 5 s only while the status is queued/building/pending and the tab is visible. **No Supabase Realtime in P1-14**; it needs a publication migration and RLS tests, and polling one row is cheap. Park Realtime as a follow-up.
- **Privacy:** key every query by `[userId, companyId, ...]`, never persist the cache (no persister plugin), and call `queryClient.clear()` on sign-out, on a different user id and on company switch. Mount the workspace with `key={companyId}` so component state resets too. Details in section 3.
- **Time:** `useFormatter().relativeTime` in use-intl 4.14.9 covers relative time. Always pass `now`, because a missing `now` calls `onError`, which the portal throws in development. Absolute time: `format.dateTime(date, { dateStyle: "medium", timeStyle: "short" })`; the provider already sets `timeZone="Asia/Dubai"`. For unit tests, put a pure `formatWhen(date, now, locale)` in `@alahillah/i18n` or the portal model.

## 1. Client routing

### Verified facts

| Option                     | Version (npm 2026-10-12) | License                       | Last publish | gzip delta over a React 19.3 + react-dom baseline | Dependencies                                               |
| -------------------------- | ------------------------ | ----------------------------- | ------------ | ------------------------------------------------- | ---------------------------------------------------------- |
| react-router (declarative) | 8.4.0                    | MIT                           | 2026-09-15   | **+14.4 KB**                                      | `cookie-es`, `@remix-run/route-pattern`                    |
| react-router (data router) | 8.4.0                    | MIT                           | 2026-09-15   | +32.3 KB                                          | same                                                       |
| @tanstack/react-router     | 1.170.42                 | MIT                           | 2026-10-10   | +28.4 KB                                          | `isbot`, `@tanstack/history`, `react-store`, `router-core` |
| wouter                     | 3.13.0                   | **Unlicense** (public domain) | 2026-09-30   | +2.1 KB                                           | `regexparam`, `use-sync-external-store`                    |
| hand-rolled (History API)  | n/a                      | n/a                           | n/a          | about +1 KB [I]                                   | none                                                       |

- Fact: the sizes come from esbuild 0.2x production bundles (minified, `NODE_ENV=production`, tree-shaken ESM) of a minimal app per library, gzip -9; baseline (react-dom render only) 69,067 B gzip. Absolute numbers: RR declarative 83,446; RR data 101,325; TanStack Router 97,472; wouter 71,160. Source: own measurement in the scratch directory, 2026-10-12. Real apps pull more of each library; treat as lower bounds.
- Fact: react-router 8.4.0 peer deps `react` and `react-dom` `>=19.2.7`; `engines.node >=22.22.0`; `type: module`; `sideEffects: false`. Our React 19.3.0 and Node 24 satisfy it. Source: `npm view react-router@8.4.0 peerDependencies`; its package.json.
- Fact: v8 breaking changes that touch library use: `react-router-dom` is removed, imports come from `react-router`, and DOM-specific APIs such as `RouterProvider` come from `react-router/dom`. The page lists no declarative-mode-specific flags. Source: https://unpkg.com/react-router@8.4.0/docs/upgrading/v7.md.
- Fact: react-router 8 is only 4 weeks old, and 7.18.4 was still released the same day (2026-09-15). Both lines are maintained. Source: `npm view react-router time`.
- Fact: React Router search params are **untyped** (`URLSearchParams`); we would still parse with Zod. TanStack Router has built-in typed search params with a validator (`validateSearch`), which is its real advantage. Source: [I] from the APIs; TanStack docs not re-fetched.
- Fact: TanStack Router publishes very frequently (1.170.41 on 2026-09-30, 1.170.42 on 2026-10-10, and its dependency `router-core` is at 1.171.35, ahead of the router), which means constant Dependabot churn with an exact pin. Source: `npm view @tanstack/react-router time`.
- Fact: wouter's license is `Unlicense`, which is not in rule 10's "MIT/Apache/BSD" list; adopting it needs an explicit exception. Source: `npm view wouter license`.
- Fact: all four packages report `found 0 vulnerabilities` in `npm audit` for the scratch install (react-router 8.4.0, TanStack Router 1.170.42, Query 5.104.2, wouter 3.13.0). Source: `npm audit` run 2026-10-12. This is a point-in-time check, not a guarantee.

### What the portal needs

About six routes: sign-in, requests list (`?status=new|in_progress|done`), request detail, services, categories, onboarding. A company id in the path (`/c/<companyId>/requests`). No nested data loading, no code splitting required, no SSR. The URL state has three parts: path, one enum search param, and one UUID path param. The catalog editors keep their own state and are mounted per tab.

### Recommendation (marked): hand-rolled router, Zod-validated

Reasons:

- Our needs are one `switch` over a parsed path. The supply-chain surface of a router (a library that sees every URL, plus cookie and route-pattern parsers that a client-only SPA never uses) buys little.
- Zod 4.6.5 is already installed and gives the typed, validated search params that justify TanStack Router.
- The Cloudflare SPA fallback (`not_found_handling: "single-page-application"`) is needed for path URLs either way. If hosting turns out awkward, hash routing is a one-line change in the router file.
- Fallback choice, if the team would rather not own it: **react-router 8.4.0 declarative mode**, MIT, +14 KB gzip, mature. Prefer it to TanStack Router, which costs twice the size and ships almost daily.

Minimal sketch (to be written by the implementer, with unit tests for parse/format):

```ts
// apps/portal/src/router.ts
import { useSyncExternalStore } from "react";
import { z } from "zod";

const status = z.enum(["new", "in_progress", "done"]).catch("new"); // unknown value: default, never an error page
export type Route =
  | { name: "signIn" }
  | { name: "requests"; companyId: string; status: z.infer<typeof status> }
  | { name: "request"; companyId: string; id: string }
  | { name: "services" | "categories" | "onboarding"; companyId: string }
  | { name: "notFound" };

export function parseRoute(url: URL): Route {
  /* split url.pathname; z.uuid() on ids; status.parse(url.searchParams.get("status")) */
}
export function hrefOf(route: Route): string {
  /* inverse; one place builds URLs */
}

function subscribe(cb: () => void) {
  window.addEventListener("popstate", cb);
  window.addEventListener("portal:navigate", cb);
  return () => {
    window.removeEventListener("popstate", cb);
    window.removeEventListener("portal:navigate", cb);
  };
}
export const navigate = (to: string, replace = false) => {
  history[replace ? "replaceState" : "pushState"](null, "", to);
  window.dispatchEvent(new Event("portal:navigate"));
};
// useRoute(): useSyncExternalStore(subscribe, () => location.pathname + location.search) then parseRoute (memoise on the string).
```

### Pitfalls

- `<Link>` must ignore modified clicks (`ctrlKey`, `metaKey`, `shiftKey`, `button !== 0`, `target`, `download`) and use a real `href` so "open in new tab" and long-press work on a phone.
- After navigation, move focus to the page heading (`h1`, `tabIndex={-1}`) and update `document.title`: a SPA gets neither for free (also true of React Router's declarative mode). Scroll to top on forward navigation.
- Route guard is a UX nicety only. RLS is the security boundary (`.claude/rules/portal.md`); a user who types company B's id sees an empty or refused list, which the E2E "crafted request" test must prove at the API.
- Validate `companyId` against the signed-in user's company list before using it; fall back to the first company instead of querying an arbitrary id.
- The PWA service worker must serve `index.html` for navigations (navigateFallback) so deep links work offline; coordinate with the PWA note.

## 2. Data fetching and caching

### What exists

- Fact: the P1-08 editors fetch everything in `useCatalog(client, companyId)`: `useState<CatalogLoad>`, one `loadAll` with `Promise.all` over `listServices`, `listServiceCategories` (live and removed) plus photos and signed preview URLs, a `reload()`, optimistic updates with rollback, and a serialised queue for reorders. They take a `DataClient` and a `companyId` and do not use any cache library. Source: `packages/ui/src/catalog/use-catalog.ts`; exports in `packages/ui/src/catalog/index.ts` (`CatalogEditor`, `useCatalog`, `ServiceList`, `CategoryList`, ...). The shared package must not gain a TanStack dependency because the studio mounts the same editors.
- Fact: the data layer already provides `listRequests(client, companyId, {status,type,includeTest,limit})` (default limit 50, max 200, newest first), `getRequest`, `listRequestEvents`, `setRequestStatus` (RPC `set_request_status`), `addRequestNote`, and `nextStatuses(type, status)` in `transitions.ts` for the allowed transitions. Source: `packages/data/src/repositories/requests.ts`, `packages/data/src/transitions.ts`.
- Fact: the portal already derives the website status from a `sites` row in `siteStatus()` (kinds `updated`, `pending`, `updating`, `failed`, `unpublished`, `unknown`). Source: `apps/portal/src/model.ts`.
- Fact: `public.sites` has a `select` policy for company members and agency staff, and nobody signed in can write it. `private.site_releases` is in the `private` schema and described as "operational, private"; the portal cannot read it, so "Website updated at …" must come from `sites.last_build_status_at`, as `siteStatus()` does. Source: `supabase/migrations/20261002071041_p0_05_sites_catalog_updates.sql` lines 53-75 and the section after.
- Fact: `@tanstack/react-query` 5.104.2, MIT, one dependency (`@tanstack/query-core` 5.104.2), peer `react ^18 || ^19`, modified 2026-10-11, `sideEffects: false`. Measured +10.9 KB gzip for `QueryClientProvider` + `useQuery` + `useMutation` (80,000 B vs 69,067 B). Source: `npm view @tanstack/react-query`; own esbuild measurement.
- Fact: `refetchInterval` accepts `number | false | ((query) => number | false | undefined)`, so polling can stop by itself when the status settles. Source: `@tanstack/query-core` 5.104.2 type definitions (`hydration-UAqdtMIf.d.ts`, line ~2615).
- Fact: the default `gcTime` is 5 minutes in the browser (`3e5`). Source: `@tanstack/query-core/build/modern/removable.js`, line 35. Defaults for `staleTime` (0) and `refetchOnWindowFocus` (true) are well known; the useQuery reference page returned HTTP 500 on 2026-10-12, so those are **[U]** here.
- Fact: Supabase Realtime `postgres_changes`: RLS applies per subscriber, **except for `DELETE` events**; each change is authorised once per subscriber; changes are processed on a single thread; with RLS the capacity drops sharply (docs example: 500 clients get 64 msg/client/s without RLS, 6 with it on Micro compute); the table must be in the `supabase_realtime` publication (`alter publication supabase_realtime add table ...`); filters are AND-only, `eq` supported. Source: https://supabase.com/docs/guides/realtime/postgres-changes (fetched 2026-10-12).
- Fact: no migration in `supabase/` mentions a publication or Realtime today (grep for `publication` and `realtime` found nothing). Source: repo grep, 2026-10-12.

### Recommendation (marked): TanStack Query for requests and status; keep `useCatalog` as is

Why a library instead of simple hooks: the portal needs four behaviours that are easy to get subtly wrong by hand: race-free loading when the user switches company or filter quickly, de-duplication between the list and detail screens, **pausing polling in hidden tabs and refetching on focus**, and invalidation after a status change or note. Cost is one MIT dependency of about 11 KB gzip from a maintainer group that already ships the router we decided against. If the team prefers zero dependencies, a `useAsync` plus a `usePolling` hook is about 100 lines but must reimplement all four (and their tests); that is the weaker option here.

Scope it narrowly: queries only for what the portal itself renders (`requests`, `request`, `requestEvents`, `siteStatus`, `companies`). Do not wrap the catalog editors.

```ts
// Query keys always lead with user and company, so a switch can never show another company's rows.
const keys = {
  requests: (u: string, c: string, status: RequestStatus) => [u, c, "requests", status] as const,
  request: (u: string, c: string, id: string) => [u, c, "request", id] as const,
  events: (u: string, c: string, id: string) => [u, c, "events", id] as const,
  site: (u: string, c: string) => [u, c, "site"] as const,
};

useQuery({
  queryKey: keys.site(userId, companyId),
  queryFn: () => fetchSite(client, companyId), // select ... from sites where company_id = ... (RLS-scoped)
  refetchInterval: (q) => {
    const s = q.state.data ? siteStatus(q.state.data) : null;
    return s && (s.kind === "updating" || s.kind === "pending") ? 5_000 : false; // 5 s; stop when settled
  },
  // refetchIntervalInBackground defaults to false [U]: it must stay false so a hidden tab does not poll.
  refetchOnWindowFocus: true,
});

// After setRequestStatus / addRequestNote succeed:
await queryClient.invalidateQueries({ queryKey: [userId, companyId, "request"] });
await queryClient.invalidateQueries({ queryKey: [userId, companyId, "requests"] });
await queryClient.invalidateQueries({ queryKey: [userId, companyId, "events"] });
```

- After a catalog change the editors do not know about the site status query. Call `queryClient.invalidateQueries({ queryKey: [userId, companyId, "site"] })` from the portal when `CatalogEditor` reports a write (check whether it exposes a callback; if not, a small `onChanged` prop in `@alahillah/ui` is the follow-up) and otherwise rely on the focus refetch. The database trigger sets `changes_pending_since` immediately, so one refetch right after a write shows "pending" and starts the poll.
- Polling cost: one indexed row by `company_id` every 5 s while a build is pending (typical 2 to 5 minutes including the 2-minute debounce [I from the sites schema comments]). Back off to 10 to 15 s after the first minute if load matters.
- New requests: refetch the open list on window focus and every 60 s while visible; real push is P2-05.
- Mutations: use `useMutation` for `setRequestStatus`, offer only `nextStatuses(request.type, request.status)` (the database enforces the same table), show success and error states (portal rules), and refetch rather than update the cache optimistically (status moves are rare; the server also writes `request_events`).

### Supabase Realtime: not now

- It would give instant "new request" and "website updated" updates and does honour RLS for inserts and updates [V], but: no table is in the publication, so a new migration (append-only), RLS-aware tests, and a `replica identity` decision are needed; capacity falls with RLS and many subscribers [V]; a WebSocket on a phone that sleeps needs reconnect handling and still needs a refetch on resume; DELETE events bypass RLS [V] (soft deletes avoid it, but it is a trap). For an owner base of tens to hundreds, polling one small row is simpler and has no new failure mode.
- Follow-up trigger: revisit when push notifications (P2-05) land or when owners complain about "new request" delay. Plan size limits and the Free-tier connection cap are **[U]**: check https://supabase.com/docs/guides/realtime/limits before deciding.
- supabase-js already bundles the Realtime client, so Realtime would add no bundle weight; the cost is in operations and tests, not bytes [I].

### Pitfalls

- supabase-js `auth.onAuthStateChange` callbacks must not `await` other Supabase calls inside the callback (deadlock risk documented by Supabase; verify before relying on it **[U]**). Only call `queryClient.clear()` and set state in the callback.
- Returning an error from `queryFn`: the data layer throws `DataError`/`NotFoundError`; map through `failureKey()` style message keys, never show database wording (security review P1-08).
- A request list of 50 (default limit) is enough for P1-14 filters; add "Load more" with `useInfiniteQuery` only if the list needs it (the repository has no cursor parameter today, only `limit`; **[I]** order is `created_at desc, id`).
- Test environment: wrap tests in a fresh `QueryClient` with `retry: false` and `gcTime: Infinity` to avoid open timers.

## 3. Privacy: clear the cache on sign-out and company switch

Requirement: "No personal data cached offline beyond what the browser session needs; clear it on sign-out" (prompt, Must not).

Facts:

- Fact: `queryClient.clear()` empties both the query cache and the mutation cache the client is connected to. `removeQueries()` without filters removes every query; `cancelQueries()` stops in-flight fetches (by default reverting the query state); `resetQueries()` keeps queries in the cache, so it is **not** a privacy tool. Source: https://tanstack.com/query/latest/docs/reference/QueryClient (fetched 2026-10-12).
- Fact: Query's cache is in memory only. It is persisted only if you add `persistQueryClient` or a persister package, which we must not add. [I] (no persister is part of `@tanstack/react-query`'s dependency list: only `query-core`.)

Recommended implementation:

1. One `QueryClient` created in a module (or `useState(() => new QueryClient(...))`) in `App`, set `defaultOptions.queries.gcTime` to 5 minutes (the default) or lower, `staleTime` 30 s, `retry: 1`.
2. In the same `onAuthStateChange` that sets the session: on `SIGNED_OUT`, or when `next?.user.id !== previous.user.id`, run `void queryClient.cancelQueries().then(() => queryClient.clear())`. Do the same in the sign-out button handler before calling `supabase.auth.signOut`. The `SIGNED_OUT` event also fires in other tabs when one tab signs out (shared storage) [I]; test with two pages.
3. Company switch: call `queryClient.clear()` as well (the explicit requirement) and render the workspace as `<Workspace key={companyId} />` so catalog state, note drafts and open forms are dropped. Query keys already start with `[userId, companyId]`, so even a missed clear cannot show another company's rows.
4. `useCatalog` keeps data in component state: it disappears when the tree for that company unmounts. Verify with a test that the signed-out screen renders no company data.
5. Service worker: exclude `*.supabase.co` (REST, Auth, Storage, signed photo URLs) from any runtime cache; precache only the build assets. Otherwise `clear()` achieves nothing. Photo previews are signed URLs; they live in the browser HTTP cache for their lifetime, which is acceptable for that session but should be noted in the security review.
6. Sign-out scope: the spike uses `signOut({ scope: "local" })`. Sign-out everywhere (`scope: "global"`) is a separate requirement of the sign-in research; the cache clear applies either way.

Test to write (unit with a fake client, plus E2E): sign in as A, load requests, sign out, sign in as B, assert none of A's rows appear and the first render shows a loading state, not stale data.

## 4. Relative and absolute time in Asia/Dubai

Facts:

- Fact: `@alahillah/i18n` already pins `en-AE` and `ar-AE-u-nu-latn` through `intlLocale()` and provides `formatDate(date, locale, options)` with default `dateStyle: "medium"`, `timeZone: "Asia/Dubai"`; it has no relative-time helper. Source: `packages/i18n/src/index.ts`.
- Fact: the portal's `IntlProvider` receives `locale={intlLocale(locale)}` and `timeZone="Asia/Dubai"`, and an `onError` that **throws in development** and logs in production. Source: `apps/portal/src/i18n.tsx`.
- Fact: `useFormatter().relativeTime(date, nowOrOptions)` exists in use-intl 4.14.9. Options: `now`, `unit`, `numberingSystem`, `style`. Without `unit` it picks the largest fitting unit by rolling windows: under 60 s second, under 1 h minute, under 24 h hour, under 7 days day, under 30.4 days week, under 365 days month, else year. It rounds the value and uses `numeric: "always"` for everything except seconds, so output never says "yesterday" (a calendar notion) but "1 day ago". Without `now` it reports an `ENVIRONMENT_FALLBACK` error through `onError` and falls back to `new Date()`. Source: `use-intl@4.14.9` tarball, `dist/esm/development/initializeConfig-CUsOI8u2.js` lines 229-400; types in `dist/types/core/createFormatter.d.ts` and `RelativeTimeFormatOptions.d.ts`.
- Fact: the difference is computed from epoch milliseconds, so time zone does not affect relative output. Time zone matters only for the absolute string. Source: same file, `relativeTime`.
- Fact: Node 24.21 output with the pinned tags: `en-AE`: "5 minutes ago", "3 hours ago", "13 Oct 2026, 12:30 AM"; `ar-AE-u-nu-latn`: "قبل 5 دقائق", "قبل 3 ساعات", "13‏/10‏/2026، 12:30 ص" (Western digits; the date for `2026-10-12T20:30:00Z` is already the 13th in Dubai, UTC+4). Source: command run 2026-10-12. Engines other than V8 may differ in wording; E2E runs in Chromium only.

Recommendation (marked):

- In components use `useFormatter()` with `useNow({ updateInterval: 30_000 })` from use-intl [U: `useNow` exists in use-intl; the next-intl docs link in the error message describes it, confirm the export name in the installed types] and pass the result as `now`:

```tsx
const format = useFormatter();
const now = useNow({ updateInterval: 30_000 }); // one shared tick; or a context that provides `now`
const relative = format.relativeTime(request.created_at, now);
const absolute = format.dateTime(new Date(request.created_at), {
  dateStyle: "medium",
  timeStyle: "short",
}); // provider timeZone = Asia/Dubai
```

- Show both: the relative text visibly and the absolute time in a `<time dateTime={iso} title={absolute}>` plus visible text in the detail view (a phone has no hover). Render absolute for items older than 7 days if the list is tight.
- For unit tests (the prompt asks for "time formatting (Asia/Dubai)" unit tests) add one pure function, `formatWhen(date, now, locale): { relative: string; absolute: string }`, built on `Intl.RelativeTimeFormat`/`DateTimeFormat` with `intlLocale(locale)` and `timeZone: "Asia/Dubai"`, and use it from the component. Put it in `@alahillah/i18n` (rule 4 says formatting goes through that package; it would be the first helper there that takes a clock, so keep `now` as a required argument) or in `apps/portal/src/model.ts`. That choice touches shared code; decide in the plan. If the team prefers one code path, call `useFormatter()` only and test with a `IntlProvider` and a fixed `now`.
- Test with a `now` fixed at a Dubai midnight boundary (for example `2026-10-12T20:30:00Z`) to prove the absolute date rolls to the next day in Dubai while the owner's device zone is UTC.

### Pitfalls

- Missing `now` throws in development (provider `onError`), and in production silently uses the current time (so snapshots and tests drift). Always pass it.
- Do not use `toLocaleString()` or bare `ar`/`ar-SA`: rule 4 forbids it (Arabic-Indic digits, Hijri calendar).
- A request number such as `QT-0042` inside Arabic text needs `<bdi dir="ltr">` (see `reference.ts`); relative strings do not.
- `numeric: "always"` means "1 day ago" for 25 hours ago; acceptable and consistent. Do not special-case "yesterday".

## Open questions (for the plan)

1. Hand-rolled router vs `react-router@8.4.0` declarative: the recommendation is hand-rolled, but the team owns the Link/focus/title code. Decide when the plan is approved.
2. TanStack Query is a new runtime dependency; rule 10 needs the exact pin (5.104.2 or newer at install time) and a note in the PR (this file is the note). Query releases almost daily, and pnpm's 1-day `minimumReleaseAge` applies; pick a version older than a day.
3. Where does `formatWhen` live (`@alahillah/i18n` or the portal)? And does `CatalogEditor` expose an "after write" callback so the portal can refresh the site status immediately [U]? Check `catalog-editor.tsx` before planning.
4. `useNow` export and its option names in use-intl 4.14.9: [U] (the package was inspected for `relativeTime` only).
5. Whether Realtime free-tier limits matter: [U], only needed if Realtime is revisited.
6. `refetchIntervalInBackground` and `refetchOnWindowFocus` defaults, and the auth-callback "no await inside" rule: [U] this session (the useQuery reference returned HTTP 500; the Supabase auth page was not re-fetched). Verify against the installed type definitions' doc comments when installing.

## Sources

- npm registry (2026-10-12): `npm view react-router`, `@tanstack/react-router`, `@tanstack/react-query`, `wouter`, `use-intl` (versions, license, dependencies, peerDependencies, `time`).
- Own measurement: esbuild minified, gzip -9, scratch dir `/private/tmp/claude-501/scratch2` (React 19.3.0 baseline 69,067 B).
- https://unpkg.com/react-router@8.4.0/docs/upgrading/v7.md (v8 requirements and breaking changes)
- https://tanstack.com/query/latest/docs/reference/QueryClient (`clear`, `cancelQueries`, `resetQueries`, `removeQueries`)
- https://supabase.com/docs/guides/realtime/postgres-changes (RLS, limits, publication, filters)
- `@tanstack/query-core@5.104.2` files in node_modules of the scratch install (`removable.js`, type definitions)
- `use-intl@4.14.9` tarball (`initializeConfig-CUsOI8u2.js`, `createFormatter.d.ts`, `RelativeTimeFormatOptions.d.ts`)
- Repo files: `CLAUDE.md`, `pnpm-workspace.yaml`, `.claude/rules/portal.md`, `apps/portal/src/{App,i18n,model,supabase}.ts(x)`, `packages/ui/src/catalog/{index,use-catalog}.ts`, `packages/data/src/repositories/requests.ts`, `packages/data/src/{transitions,reference,rpc}.ts`, `packages/i18n/src/index.ts`, `supabase/migrations/20261002071041_p0_05_sites_catalog_updates.sql`, `docs/research/2026-10-07-P1-08-catalog-editors.md`
