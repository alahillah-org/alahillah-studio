# Next.js 16.3 static export for the site renderer: routes, SEO metadata, sitemap, fonts alias, scripts, performance (P1-10)

Date: 2026-10-06 · Installed versions: `next@16.3.7` (repo, bundled docs read), `react@19.3.0`, `react-dom@19.3.0`, `typescript@6.0.3`, `tailwindcss@4.3.3`, `next-intl@4.14.9`, Node 24.21.0. Experiments ran on `next@16.3.8` and on `next@16.3.7` (outputs identical, see 1.6); scratch only: `@tailwindcss/postcss@4.3.3`, `server-only@0.0.1`, pnpm 12.6.0.

Prompt: [P1-10](../prompts/phase-1/P1-10-site-renderer.md), "Research first" items on static export, `generateMetadata`, `sitemap.ts`/`robots.ts`, `not-found`, fonts. Sibling note for the other half of the prompt (Turnstile widget, form accessibility, LocalBusiness JSON-LD): [2026-10-06-P1-10-turnstile-forms-jsonld.md](2026-10-06-P1-10-turnstile-forms-jsonld.md); this note does not repeat it. Earlier notes this builds on: [P0-03](2026-10-01-P0-03-static-release-pipeline.md) section 1, [P1-03 next-intl](2026-10-04-P1-03-next-intl.md), [P1-03 fonts](2026-10-04-P1-03-fonts.md).

Evidence tags:

- **[D]** bundled docs of the installed version, `apps/site-renderer/node_modules/next/dist/docs/01-app/<path>` (the path is given after the tag).
- **[N]** compiled source in `apps/site-renderer/node_modules/next/dist/`.
- **[LAB]** experiments run on 2026-10-06 **outside the repo**, in `/private/tmp/claude-501/-Users-muhammadbasith-Projects-alahillah-studio--claude-worktrees-site-renderer-feature-8eb736/ecb3286d-3452-42e5-8443-11fc99b22781/scratchpad/` (`research-next/`: one package; `ws/`: a pnpm workspace with `apps/app` and a raw-TypeScript package `packages/uifake`, to mirror the monorepo). Turbopack builds (`next build` prints "Next.js 16.3.8 (Turbopack)"), `output: "export"`, `trailingSlash: true`, `images.unoptimized`, no `app/layout.tsx`, root layout `app/[locale]/layout.tsx`, catch-all `app/[locale]/[[...slug]]`. No repo file was changed.
- **[GH]** GitHub API / release notes of `vercel/next.js`. **[NPM]** npm registry. **[WEB]** vendor pages fetched 2026-10-06.

## Summary (what to do)

- **Bump `next` to 16.3.8 in the catalog and nothing else.** It is a drop-in: the export output of a test site is identical to 16.3.7 once build id, chunk hashes and module ids are normalised, and the one change near `export/` is gated off for `output: "export"`. None of the seven advisories fixed in 16.3.8 is reachable in a static export; the one that matters for us is the dev-server MCP leak (laptops running `next dev`: studio and the renderer's `dev` script). Edit `pnpm-workspace.yaml` (`catalog.next`), drop the now unneeded `next@16.3.7` and `@next/*@16.3.7` lines from `minimumReleaseAgeExclude`; `apps/studio` shares the catalog, so run its checks too.
- **Do not add `app/[locale]/services/[service]/page.tsx`. Render service detail pages through the existing `[[...slug]]` route** (virtual pages with path `["services", <slug>]`, plus a snapshot rule that reserves `services/<anything>` like `404` is reserved today). A separate route builds and `/en/services/` stays on the catch-all, but (a) its `generateStaticParams` is called once per locale and **any single empty array fails the whole build** (a locale without published services, or a site without services); (b) a catch-all path that overlaps the service route is **silently** dropped (no error, no warning). The catch-all always has the home page, so it never hits the empty-array error.
- **Metadata: build absolute URLs yourself** (`https://<production host>/<locale>/<path>/`, trailing slash kept) and pass them to `alternates.canonical`, `alternates.languages` (including the exact key `"x-default"`), `openGraph.url` and `openGraph.images[].url`; also set `metadataBase` as a safety net. Do not trust the docs' "build error without `metadataBase`": a relative canonical is emitted verbatim and a relative `og:image` becomes `http://localhost:3000/...` with only a warning. Add `check-export` rules: every canonical/hreflang/`og:*` URL absolute with the production host, no `localhost`, hreflang reciprocal, parsed case-insensitively (React writes `hrefLang`).
- **`app/sitemap.ts` and `app/robots.ts` work without a root layout**, write plain files `out/sitemap.xml` and `out/robots.txt`, may read the snapshot with `fs` at build (and import `server-only` modules), and **require `export const dynamic = "force-static"`** (build error otherwise). `alternates.languages` renders `<xhtml:link rel="alternate" hreflang=...>` including `x-default`. Use the snapshot's timestamp, never `new Date()`, for `lastModified` so a rebuild is byte-identical.
- **Font pair via `turbopack.resolveAlias`: the value must be a project-relative path (`./fonts/x.css`) or a bare package specifier (`@alahillah/ui/fonts/x.css`, resolved through the package's `exports`); an absolute path fails.** Import the alias from a **JS import in the layout** (`import "@site/fonts.css"`), not with `@import` inside the Tailwind-processed `globals.css` (Tailwind's own resolver does not know the alias). `next.config.ts` is also evaluated by `next typegen` (the `typecheck` script), so it must fall back to the default pair when the env var is unset, and it must not import `lib/snapshot.ts` (`server-only` throws in plain Node).
- **Turnstile: inject the script yourself when the form nears the viewport or gets focus; do not use `next/script`.** `afterInteractive` adds a `<link rel="preload" as="script">` to the head (eager fetch) and `lazyOnload` loads on every page after `load`; neither knows about visibility. See the sibling note for the widget code.
- **Performance and CSP reality for a static App Router page:** about **130 KB gzip (111 KB brotli) of JavaScript in 6 requests** even with zero client components, and no documented option removes it; budget for it and spend effort on the LCP image, fonts and CSS instead (Lighthouse was not run here: no Chrome). Every exported page also carries **inline executable scripts** (`self.__next_f.push(...)`, about 7 KB per page and different on every page), and static pages cannot use nonces, so the router's CSP (P1-12) needs `'unsafe-inline'` for scripts or per-page hashes computed after the build.

## Verified facts

### 1. Next.js 16.3.8 versus 16.3.7

- Fact: both are on npm. `16.3.7` published 2026-09-29T09:04:19Z, `16.3.8` published 2026-09-30T16:07:21Z; `latest` dist-tag is `16.3.8`; license MIT; `engines.node >=20.9.0`; peers `react ^19`; optional dependencies `@next/swc-*@16.3.8` and `sharp ^0.35.4` (the same `sharp` range as 16.3.7). Publisher `GitHub Actions <npm-oidc-no-reply@github.com>`. Source: [NPM] `npm view next time --json`, `npm view next@16.3.8 ...`.
- Fact: GitHub release `v16.3.8` (published 2026-09-30T16:13:46Z) says "This release contains security fixes for the following advisories" and lists seven (patched version: the advisory API masks most as `16.3.?`; only GHSA-h694 states `16.3.8` exactly, the release notes put all seven in this release). Source: [GH] `gh release view v16.3.8 --repo vercel/next.js`, `gh api repos/vercel/next.js/security-advisories/<id>`.

  | Advisory                                 | Severity | What                                                                                                                                   | Reachable in our static export?                                          |
  | ---------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
  | GHSA-cjq9-62q9-8jv4 (CVE-2026-94483)     | high     | SSRF in Image Optimization through allow-listed remote URLs; "If no `images.remotePatterns` are configured, your app is not affected." | No: `images.unoptimized`, no `remotePatterns`, no image server           |
  | GHSA-f87g-xv8r-7p7x                      | medium   | `opengraph-image` / `twitter-image` metadata routes ignore `dynamicParams` (webpack builds)                                            | No: no file-based OG image routes, Turbopack                             |
  | GHSA-4jqv-mc3x-m676, GHSA-mcj8-r9mp-w47p | medium   | cache poisoning of SSG/ISR in self-hosted `next start`                                                                                 | No server                                                                |
  | GHSA-3w37-wq28-93x7, GHSA-h694-7cp9-m8p3 | medium   | `use cache` leaks (Draft Mode; nested root params)                                                                                     | No `use cache`, no Cache Components                                      |
  | GHSA-39w2-rjm5-chcv                      | low      | `next dev` MCP endpoint does not check the request origin; "Only applications run with `next dev` are affected"                        | Only on laptops: studio and `pnpm --filter @alahillah/site-renderer dev` |

  Earlier critical advisory GHSA-vcvr-r3jv-pc5j (RCE in `next/og` `ImageResponse`, CVE-2026-94545) covers `>= 16.2.0 < 16.3.6`, so the installed 16.3.7 already has that fix; the renderer does not use `next/og`.

- Fact: `v16.3.7...v16.3.8` is 8 commits and 186 files, mostly tests: image DNS pinning, `dynamicParams` in webpack OG routes, draft-mode `use cache` dedup, MCP DNS rebinding, case-sensitive Next data paths, nested-cache metadata propagation, "Scope response cache keys to their source route (#218)". The only edits under `packages/next/src/export/` add a `routeCache` metadata field; they are active only when `useScopedBuildArtifacts = Boolean(nextConfig.adapterPath) && nextConfig.output !== 'export' && options.buildExport`, and `routeCache` is computed only when `commonRenderOpts.nextConfigOutput !== 'export'`. `build/index.ts` switches file names with `config.adapterPath && config.output !== 'export'` the same way. Source: [GH] `gh api repos/vercel/next.js/compare/v16.3.7...v16.3.8` (patches read).
- Fact [LAB]: the same scratch app (catch-all, services route, sitemap, robots, client components) built on 16.3.7 and on 16.3.8 gave 28 non-asset files whose contents are identical after normalising the build id, `/_next/static/...` hashes and module ids. Not run on the real renderer: it needs `SITE_SNAPSHOT_PATH`; run `pnpm --filter @alahillah/site-renderer build:sample` and `check:export` after the bump.
- Fact: pins to change: `pnpm-workspace.yaml` `catalog.next: 16.3.7`; `minimumReleaseAgeExclude` has `next@16.3.7` and eight `@next/*@16.3.7` entries (its own comment says to remove them when old enough; 16.3.8 is 6 days old on 2026-10-06). `next-intl@4.14.9` peers `next ^12 ... ^16.0.0` (fine). `apps/studio/package.json` and `apps/site-renderer/package.json` both use `"next": "catalog:"`. Source: repo files; [NPM] `npm view next-intl@4.14.9 peerDependencies`.
- Aside for the image pipeline item: `sharp@0.35.5` (Apache-2.0, latest, modified 2026-09-27, no `install`/`postinstall` script in its package metadata) is already in `pnpm-lock.yaml` through Next's optional dependency; a direct dependency for the build script is still a deliberate addition (rule 10). Source: [NPM] `npm view sharp@0.35.5 scripts`.

### 2. `generateStaticParams`, nested segments, catch-all precedence

- Fact [LAB]: with `app/[locale]/layout.tsx` (static params for `locale`), `app/[locale]/[[...slug]]/page.tsx` and `app/[locale]/services/[service]/page.tsx` side by side, `next build` succeeds with no conflict error or warning. Route table: `/[locale]/[[...slug]]` and `/[locale]/services/[service]` listed separately. `out/en/services/cleaning/index.html` comes from the service route (`<title>Service cleaning en`), and `out/en/services/index.html` from the catch-all with `slug = ["services"]` (its client files are `__next.$d$locale.$oc$slug.__PAGE__.txt`; the service route's are `__next.$d$locale.services.$d$service.__PAGE__.txt`). So the static segment `services` does not capture `/en/services/` (the service folder has no `page.tsx`), and `/en/services/x/` goes to the more specific route.
- Fact [LAB]: a **path claimed by both routes** (catch-all returns `{ slug: ["services", "cleaning"] }` and the service route returns `cleaning`) is **not an error**: the build says "Generating static pages (16/16)" instead of 15, and the service route's file is the one in `out/` (same result in 3 builds). No message either way. This is the silent collision a snapshot page with slug `services/cleaning` would cause.
- Fact: parent params. "If multiple dynamic segments in a route use `generateStaticParams`, the child `generateStaticParams` function is executed once for each set of `params` the parent generates." and "the params argument can be accessed synchronously and includes only parent segment params". [D] `03-api-reference/04-functions/generate-static-params.md` ("Multiple Dynamic Segments in a Route"). [LAB]: both children logged `parent params = {"locale":"en"}` then `{"locale":"ar"}`; the argument is a plain object, not a Promise (the existing renderer code already relies on this).
- Fact [LAB]: **an empty array from a child call fails the build even when other calls return routes.** With `en` returning 2 services and `ar` returning `[]`: `Error: Page "/[locale]/services/[service]" returned an empty array from "generateStaticParams()". With "output: export", at least one route must be generated. See more info here: https://nextjs.org/docs/messages/generate-static-params`, then `Failed to collect page data`. So a locale with no published service, or a site with no services at all, cannot use a separate service route. The workaround "return a placeholder and call `notFound()`" builds but ships `out/<locale>/services/__none__/index.html` as `<html id="__next_error__">` (no `lang`, no `dir`), so it needs pruning: rejected.
- Fact [LAB]: `dynamicParams`: omitting it in an export build works (nothing outside the returned list is generated, there is no runtime); `export const dynamicParams = false` works; `export const dynamicParams = true` fails: `"dynamicParams: true" cannot be used with "output: export".` [D] `03-api-reference/03-file-conventions/02-route-segment-config/dynamicParams.md` says `false` means unlisted segments "will return a 404" (that is the dev-server behaviour; export has no server). [D] `02-guides/static-exports.md` lists "Dynamic Routes with `dynamicParams: true`" and "without `generateStaticParams()`" as unsupported. The existing `dynamicParams = false` exports are correct and can stay.
- Fact: a `[locale]` root param is also readable through `next/root-params` in nested `generateStaticParams`. [D] same file, "Good to know" after "Generate params from the top down". Not needed: the existing code uses the parent `params` argument.

### 3. `generateMetadata` and `Metadata`

All values below were produced by the exported HTML in [LAB] (head of `out/en/about/index.html`), checked against [D] `03-api-reference/04-functions/generate-metadata.md` and the types in [N] `lib/metadata/types/*.d.ts`.

- Fact: input and output for `alternates` with **absolute** URLs and `trailingSlash: true`. Input `canonical: "https://acme.example/en/about/"`, `languages: { en: ..., ar: ..., "x-default": "https://acme.example/en/about/" }`. Output, in this order inside `<head>`, after `<title>`, `description`, `robots` (if set) and `other`:

  ```html
  <link rel="canonical" href="https://acme.example/en/about/" />
  <link rel="alternate" hreflang="en" href="https://acme.example/en/about/" />
  <link rel="alternate" hreflang="ar" href="https://acme.example/ar/about/" />
  <link rel="alternate" hreflang="x-default" href="https://acme.example/en/about/" />
  ```

  The exact key is `"x-default"` (the type `Languages<T>` is `{ [s in HrefLang]?: T }` with `HrefLang = LangCode | 'x-default'`, and `LangCode` includes `ar`, `en`, `ar-AE`, `en-AE`, ...). The `<head>` is rendered by React, so attribute names come out camelCase (`hrefLang`, also `charSet`, `fetchPriority`); browsers and parsers treat HTML attribute names case-insensitively, but a plain `/hreflang=/` regex in a test or in `check-export` will not match.

- Fact: trailing slashes are kept as given. Absolute URLs pass through unchanged. With `metadataBase: new URL("https://acme.example")` and relative values `"/en/"` and `"/en/about/"` the output is `https://acme.example/en/` and `https://acme.example/en/about/` (slash kept). [D] documents the root special case: a field value `/` resolves to `https://acme.com` (no slash); irrelevant when URLs are absolute and end in `/<locale>/`.
- Fact: **no `metadataBase`, absolute URLs only: fine**, no warning. **No `metadataBase`, relative values: the build still succeeds.** The build prints `metadataBase property in metadata export is not set for resolving social open graph or twitter images, using "http://localhost:3000"`, and the HTML contains `<link rel="canonical" href="/en/"/>`, relative `hreflang` hrefs, `og:url` `/en/`, but `og:image` and `twitter:image` as `http://localhost:3000/og/home.jpg`. [D] says "Using a relative path in a URL-based `metadata` field without configuring a `metadataBase` will cause a build error": **that does not match 16.3.8 behaviour** (see Conflicts). Google requires fully-qualified hreflang URLs ("`https://example.com/foo`, not `//example.com/foo` or `/foo`", [WEB] Google Search Central localized versions, updated 2026-09-21).
- Fact: `openGraph` input `{ url, siteName: "Acme", type: "website", locale: "en_AE", alternateLocale: ["ar_AE"], title, description, images: [{ url, width: 1200, height: 630, alt: "Acme logo" }] }` produced:

  ```html
  <meta property="og:title" content="OG title" />
  <meta property="og:description" content="OG description" />
  <meta property="og:url" content="https://acme.example/en/about/" />
  <meta property="og:site_name" content="Acme" />
  <meta property="og:locale" content="en_AE" />
  <meta property="og:image" content="https://acme.example/og/home.jpg" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="Acme logo" />
  <meta property="og:locale:alternate" content="ar_AE" />
  <meta property="og:type" content="website" />
  ```

  `alternateLocale` is typed `Locale | Array<Locale>` ([N] `opengraph-types.d.ts`). `twitter: { card: "summary_large_image", images: [url] }` produced `twitter:card`, `twitter:image`, and **inherited** `twitter:title` / `twitter:description` from `openGraph` when the twitter object does not set them. Open Graph says `og:locale` is "Of the format `language_TERRITORY`. Default is `en_US`" and `og:image:alt` should be given when `og:image` is ([WEB] https://ogp.me/). Whether Facebook accepts `ar_AE`/`en_AE` is unverified (its locale list was not reachable, HTTP 404).

- Fact: `robots: { index: false }` produced `<meta name="robots" content="noindex"/>` (the form the renderer's 404 page already uses). `other: { release: "..." }` produced `<meta name="release" content="..."/>` (the existing release stamp). Source: [LAB]; [D] `robots`, `other` sections.
- Fact: metadata is in `<head>` of every statically exported page (checked on home, catch-all pages, service pages, `/en/404/`). The docs' "streaming metadata" (appended to `<body>` for non-bot user agents) applies to request-time rendering; prerendered export HTML has everything in `<head>`. Source: [LAB]; [D] "Streaming metadata".
- Fact: `generateMetadata` is evaluated per exported page; metadata objects of the layout and the page are shallowly merged and nested objects like `openGraph` are replaced, not merged. [D] "Merging". So set `openGraph` completely in the page's `generateMetadata`.
- Fact [LAB]: the same `generateMetadata` used for `/en/404/` (the catch-all 404 page) would also emit canonical and hreflang pointing to the 404 URL; the current code returns only `title`, `robots` and the release stamp for that page, which is right.

### 4. `app/sitemap.ts` and `app/robots.ts` in export without a root layout

- Fact [LAB]: both build with no `app/layout.tsx`; route table lists `○ /robots.txt` and `○ /sitemap.xml`; output files are `out/sitemap.xml` and `out/robots.txt` as **plain files** (not `sitemap.xml/index.html`), also with `trailingSlash: true`. Nothing else is emitted for them.
- Fact [LAB]: `export const dynamic = "force-static"` is **required**. Without it: `Error: export const dynamic = "force-static"/export const revalidate not configured on route "/robots.txt" with "output: export".` then `Failed to collect page data for /robots.txt`. [D] `02-guides/static-exports.md` ("Route Handlers": "you must explicitly mark the handler as static by adding `export const dynamic = 'force-static'` when a static export is enabled"); the sitemap/robots docs call these files "special Route Handler[s] ... cached by default", which is not enough in export.
- Fact [LAB]: build-time data works: `readFileSync(resolve(process.cwd(), process.env.SNAP ?? "data.json"))` in `sitemap.ts`/`robots.ts`, also through a module that starts with `import "server-only"` (Next resolves that import to its own empty module for server code).
- Fact [LAB]: sitemap output with `alternates.languages: { en, ar, "x-default" }`:

  ```xml
  <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
  <url>
  <loc>https://acme.example/en/</loc>
  <xhtml:link rel="alternate" hreflang="en" href="https://acme.example/en/" />
  <xhtml:link rel="alternate" hreflang="ar" href="https://acme.example/ar/" />
  <xhtml:link rel="alternate" hreflang="x-default" href="https://acme.example/en/" />
  <lastmod>2026-10-06</lastmod>
  </url>
  ```

  The `xmlns:xhtml` declaration appears only when some entry has alternates. URLs and trailing slashes are written verbatim; `lastModified` accepts a string or a `Date`. [D] `03-api-reference/03-file-conventions/01-metadata/sitemap.md` ("Generate a localized Sitemap", Returns type `alternates?: { languages?: Languages<string> }`, introduced v14.2.0). Google: in a sitemap use `<xhtml:link rel="alternate" hreflang="..." href="..."/>` and "Each `<url>` entry must include links to every variant including itself" ([WEB] Google localized versions page).

- Fact [LAB]: `robots.ts` returning `{ rules: { userAgent: "*", allow: "/" }, sitemap: "https://acme.example/sitemap.xml", host: "https://acme.example" }` produced:

  ```
  User-Agent: *
  Allow: /

  Host: https://acme.example
  Sitemap: https://acme.example/sitemap.xml
  ```

  [D] `robots.md` (`host?: string`, `sitemap?: string | string[]`). Whether any crawler we care about honours `Host:` is unverified (it was a Yandex directive); omit it.

- Fact: file-based metadata files sit at `app/` root and apply to the whole host; per-locale sitemaps are possible by nesting (`app/[locale]/sitemap.ts`) or `generateSitemaps`, not tested and not needed for the single `sitemap.xml` the prompt asks for. [D] sitemap.md "Generating multiple sitemaps".

### 5. JSON-LD

- Fact: [D] `02-guides/json-ld.md`: "Our current recommendation for JSON-LD is to render structured data as a `<script>` tag in your `layout.js` or `page.js` components." and "The following snippet uses `JSON.stringify`, which does not sanitize malicious strings used in XSS injection. To prevent this type of vulnerability, you can scrub `HTML` tags from the `JSON-LD` payload, for example, by replacing the character, `<`, with its unicode equivalent, `<`." The snippet is `<script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />`. "Good to know: The `next/script` component is optimized for loading and executing JavaScript. Since JSON-LD is structured data, not executable code, a native `<script>` tag is the right choice here." It suggests `schema-dts` for types and the Rich Results Test / Schema Markup Validator for checks.
- Fact [LAB]: a business name `Acme </script><script>alert(1)</script>` came out as `"name":"Acme </script><script>alert(1)</script>"` inside one `<script type="application/ld+json">` in `<body>` (server-rendered, inside the page's `<main>`). The data block is not one of the executable inline scripts counted in section 10. Arabic text needs no escaping beyond UTF-8 (`<meta charSet="utf-8"/>` is emitted by Next). Content of the JSON-LD (LocalBusiness fields, `@id`, hours) is in the sibling note.

### 6. `not-found` in static export

- Fact [LAB]: every export emits Next's built-in English-only not-found files whatever else exists: `out/404.html` (`<html>` without `lang`/`dir`, `<title>404: This page could not be found.`), `out/404/index.html` and `out/_not-found/**`. The current `build` script removes `out/404.html out/404 out/_not-found`, and `check-export.ts` fails if any remain. Our per-locale pages `out/en/404/index.html`, `out/ar/404/index.html` (from the catch-all with slug `["404"]`) are separate and correct: `<html lang="en" dir="ltr">`.
- Fact [D]: `03-api-reference/03-file-conventions/not-found.md`: `global-not-found.js` is "(experimental)", needs `experimental.globalNotFound: true`, "must return a full HTML document", takes no props; it is aimed at exactly our layout ("Your root layout is defined using top-level dynamic segments (e.g. `app/[country]/layout.tsx`)"), but a component without props or params cannot know the locale. [N] `server/config-shared.d.ts` still has `globalNotFound?: boolean` under `experimental` in 16.3.8.
- Fact [LAB]: enabling `experimental.globalNotFound` with `app/global-not-found.tsx` in an export build gives the **same file set** (`404.html`, `404/index.html`, `_not-found/**`; `404.html` now holds the global component). It does not remove the pruning step and gives one locale-less page. **Not clearly better: keep the current approach** (per-locale `/<locale>/404/` page served by the router with status 404, Next's files pruned, `check-export` guard).
- Fact: `app/[locale]/not-found.tsx` is used when `notFound()` is thrown inside the segment. [D] "`not-found.js` ... used when the `notFound` function is thrown within a route segment". Inference (not tested as a separate file): an export has no request time, so it would not replace the per-locale pages above. The placeholder test in section 2 showed that a `notFound()` thrown while prerendering a listed param yields a broken `<html id="__next_error__">` page, not a locale 404.

### 7. Third-party scripts: `next/script` versus own injection (Turnstile)

- Fact [D]: `03-api-reference/02-components/script.md`: strategies are `beforeInteractive` (injected in the initial HTML; "must be placed inside a root layout", such as `app/[locale]/layout.tsx`), `afterInteractive` (default: "injected into the HTML client-side and will load after some (or all) hydration"), `lazyOnload` ("injected into the HTML client-side during browser idle time and will load after all resources on the page have been fetched"), `worker` ("not yet stable and does not yet work with the App Router"). There is no visibility-based strategy. `onLoad`/`onReady`/`onError` need a Client Component.
- Fact [LAB] (what `<Script>` writes into the exported HTML, Turnstile URL as `lazyOnload`, others `afterInteractive`/`beforeInteractive`, inside a client component, not the root layout):
  - `lazyOnload` Turnstile: **nothing at all** in `index.html` (the URL occurs 0 times). [N] `client/script.js`: `loadLazyScript` waits for `window.load`, then `requestIdleCallback`, then appends `<script data-nscript="lazyOnload">` to `document.body` on **every** page that renders the component.
  - `afterInteractive`: a head `<link rel="preload" href="..." as="script"/>` (the App Router branch calls `ReactDOM.preload(src, { as: "script" })` during SSR, [N] `client/script.js`), and the element itself is appended on mount (`useEffect` → `loadScript`). So the browser **fetches it at page load**, which is the opposite of "only when the form becomes visible".
  - `beforeInteractive`: preload link plus an inline body script `self.__next_s=self.__next_s||[]).push([url,{"id":...}])` (only in the root layout would it be put in the head).
  - inline `<Script id>{code}</Script>` (`afterInteractive`): nothing in the HTML (0 matches), injected on mount.
- Fact [N]: the loader deduplicates by `id || src` (`LoadCache`/`ScriptCache`), so mounting twice does not fetch twice. A `<Script>` that is only **rendered after an IntersectionObserver flips state** would not be in the server HTML, so no eager preload would be written; it would then load on mount. That is the one way to get "load when visible" out of `next/script`, but it was read from the source and not run in a browser (Unverified), and it adds `next/script` machinery to avoid roughly 15 lines of own code.
- Fact [WEB]: Cloudflare: the script URL is `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` (optional `&onload=<fn>`), "must be fetched from the exact URL ... Proxying or caching this file will cause Turnstile to fail" (page updated 2026-06-17); `turnstile.render(container, { sitekey, action, language, ... })` takes `language` and `action` ("up to 32 alphanumeric characters including `_` and `-`", updated 2026-06-28); `ar` and `ar-eg` are supported (updated 2026-05-05). The sibling note has the lab results on the live widget, sizes, CSP and E2E stub.

### 8. `next.config.ts` reading a JSON file; `turbopack.resolveAlias`

- Fact [LAB]: a `next.config.ts` that does `JSON.parse(readFileSync(resolve(process.cwd(), process.env.SNAP), "utf8"))` and derives `theme.fontPair` works under `next build` (Turbopack); `process.cwd()` is the app directory. Local imports from the config with an explicit `.ts` extension (`import { pairOf } from "./lib/pair.ts"`) also work (Next compiles the config).
- Fact [LAB]: **`next typegen` evaluates `next.config.ts`.** A config that throws when the env var is unset gave `> Unexpected error while generating route types ... Error: CONFIG-EVALUATED: SNAP is not set`. The renderer's `typecheck` script is `next typegen && tsc --noEmit`; `next dev` evaluates the config too.
- Fact [LAB]/[N]: `server-only@0.0.1`'s `exports["."]` is `{ "react-server": "./empty.js", "default": "./index.js" }` and `index.js` throws "This module cannot be imported from a Client Component module". Node resolving it from `next.config.ts` takes `default` and throws, so the config must not import `lib/snapshot.ts` (it starts with `import "server-only"`). Read the JSON directly or import only `lib/snapshot-schema.ts` (zod, no `server-only`).
- Fact [LAB] (Turbopack 16.3.8; `import "@site/fonts.css"` in the layout and `@import "@site/fonts-css.css"` in a plain CSS file):

  | `resolveAlias` value                                                                                          | JS `import`                                                                                                             | CSS `@import` (plain CSS) |
  | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------- |
  | `"./fonts/b.css"` (project-relative)                                                                          | works                                                                                                                   | works                     |
  | `"uifake/fonts/b.css"` (bare package specifier, resolved through the package's `exports` map `./fonts/*.css`) | works                                                                                                                   | works                     |
  | `"/private/tmp/.../apps/app/fonts/b.css"` (absolute)                                                          | **fails**: `Module not found: Can't resolve './private/tmp/.../fonts/b.css'` (treated as relative, a `./` is prepended) | fails                     |

  Only the chosen pair's CSS appeared in `.next/static/chunks/*.css` (`.pair-b{...}`), nothing of pair a. [D] `03-api-reference/05-config/01-next-config-js/turbopack.md` "Resolving aliases" shows only package-name targets (`underscore: 'lodash'`) and a `{ browser: ... }` condition; it says nothing about path forms. The P1-03 fonts and next-intl notes already found relative paths necessary; absolute paths are now proven not to work.

- Fact [LAB]: **with Tailwind v4, an aliased `@import` inside the Tailwind-processed `globals.css` fails**: `@import "tailwindcss"; @import "@site/fonts-css.css";` gives `Error: Can't resolve '@site/fonts-css.css' in '.../app'` from `enhanced-resolve` (Tailwind's own import resolver, which does not know Turbopack's aliases). A JS `import "@site/fonts.css"` in `app/[locale]/layout.tsx` works with Tailwind installed, for both a relative and a bare-package target, and the target file is still processed by PostCSS. Real package specifiers inside `globals.css` (`@import "@alahillah/ui/fonts/typography.css"`, as today) work because Tailwind resolves them through `exports`.
- Fact [LAB]: TypeScript accepts `import "@site/fonts.css"` without a declaration: `next/types/global.d.ts` has `declare module '*.css' {}`; `tsc --noEmit` passed with TypeScript 6.0.3.
- Fact: every result above is for Turbopack, which `next build` uses by default in 16.3.x (build banner "Next.js 16.3.8 (Turbopack)"); the repo's scripts do not pass `--webpack`. The alias under `next build --webpack` and under `next dev` was not tested.

### 9. Client components from a workspace package in export

- Fact [LAB]: in the `ws/` pnpm workspace, `packages/uifake` (`"type": "module"`, `exports: { ".": "./src/index.ts", "./fonts/*.css": ... }`, raw `.ts`/`.tsx`, internal imports written with extensions: `export { Counter } from "./client.tsx"`, `import { label } from "./label.ts"`, `"use client"` in `client.tsx`) was imported from a server page as `import { Counter, ServerThing } from "uifake"` **without** `transpilePackages`. The build passed (`tsconfig` with `allowImportingTsExtensions` as in the repo's `tsconfig.base.json`); the exported HTML contains the server-rendered `<button>count 0</button>` and the Flight payload references the client module (`I[28316,["/_next/static/chunks/....js"],"Counter"]`, also `"Form"` for an app-local client component), so it is a client reference with its own chunk. Hydration was not exercised in a browser (see Unverified).
- Fact [D]: `03-api-reference/05-config/01-next-config-js/transpilePackages.md`: "Turbopack transpiles workspace packages (npm, pnpm, or Yarn workspaces) in your monorepo automatically under both routers." `transpilePackages` is needed for a `node_modules` dependency that ships raw TypeScript. Values are package names; "Paths and glob patterns are not supported". The existing `transpilePackages: ["@alahillah/i18n"]` is therefore harmless but not needed; `@alahillah/sections` and `@alahillah/ui` (workspace packages) need no entry. Turbopack's root is detected from `pnpm-lock.yaml` ([D] turbopack.md "Root directory"), which is at the repo root.
- Fact: the `@alahillah/sections` entry point is `./src/index.ts` and its client components are in `gallery/carousel.tsx`, `gallery/lightbox.tsx`, `header/mobile-menu.tsx`, `hours-contact-map/map-embed.tsx` (`"use client"`); `packages/ui` exports `./components/*` (`./src/components/*.tsx`) and `./fonts/*.css`. A barrel `index.ts` that re-exports server and client modules is fine for the server graph; the scratch build is consistent with only the rendered `"use client"` modules going to the browser (the page chunk was 16.9 KB raw without client components and 22.6 KB with the form and counter), but that is not a tree-shaking proof: recheck bundle sizes after wiring the real sections.

### 10. Performance of a static App Router page

- Fact [LAB]: minimum shipped JavaScript with **no client component at all** (server page, `trailingSlash`, no scripts): `out/en/about/index.html` references 6 scripts: 182,803 + 229,138 + 9,688 + 14,374 + 304 + 16,889 = 453,196 bytes raw, **130.3 KiB gzip (level 9), 111.4 KiB brotli (quality 11)** (KB in this note means 1024 bytes for these totals); HTML 9.6 KB; CSS 75 bytes. One more `noModule` polyfill chunk (112 KB raw) is referenced for old browsers and is not fetched by browsers that support modules. With a small client form (`IntersectionObserver` + an `afterInteractive` `<Script>`) and a counter button: 132.4 KB gzip. The two big chunks are React DOM (about 71 KB gzip) and Next's client router/runtime (about 48 KB gzip). Chunk sizes are for this scratch app; the renderer will add its own client code (menu, gallery, form).
- Fact: no zero-JS mode for the App Router export. A search of the bundled docs for `runtimeJS`, "disable JavaScript", "without JavaScript" found nothing applicable (the Pages Router option is not documented for the App Router). Source: grep of `docs/`.
- Fact [D]: `03-api-reference/05-config/01-next-config-js/inlineCss.md` (front matter `version: experimental`): replaces `<link>` tags with `<style>`; "Enable if you use atomic CSS (like Tailwind) and want to optimize first-load performance for new visitors"; limitations: "Styles are duplicated during initial page load - once within `<style>` tags for SSR and once in the RSC payload"; "When navigating to prerendered pages, styles will use `<link>` tags instead"; production builds only. [LAB]: works in an export build: `<style data-precedence="next" data-href="/_next/static/chunks/....css">...</style>`, no `<link rel="stylesheet">`, the CSS text appears twice in the HTML (`--pair-css` found 2 times), and the CSS file is still emitted.
- Fact [D]: `optimizePackageImports.md` (experimental) lists `lucide-react` among the packages optimised **by default**; no config is needed for the sections' icons. `reactCompiler.md`: needs the extra package `babel-plugin-react-compiler`; it targets re-rendering cost in client components, not bundle size; not useful for a mostly server-rendered static site.
- Fact [LAB]: a responsive LCP image can be preloaded from a Server Component with `import { preload } from "react-dom"`: `preload("/img/hero-1280.avif", { as: "image", imageSrcSet: "... 640w, ... 1280w", imageSizes: "100vw", fetchPriority: "high", type: "image/avif" })` produced `<link rel="preload" as="image" type="image/avif" fetchPriority="high" imageSrcSet="..." imageSizes="100vw"/>` in `<head>`, next to a plain `<picture><source type="image/avif" srcSet sizes/><img width height fetchPriority="high" decoding="async"/></picture>`. This is the same `preload()` approach the fonts note uses for woff2. [D] `image.md` documents `next/image`'s `preload` prop, `unoptimized` and `loaderFile` (a custom loader can map `width` to our own variant files); the prompt's `<picture>`/`srcset` pipeline does not need `next/image`.
- Fact [LAB]/[D]: **inline scripts in exported HTML.** Each page has 3 Next-generated inline scripts: `(self.__next_f=self.__next_f||[]).push([0])` and `self.__next_f.push([1,"..."])` (the Flight payload, 7,228 bytes on the scratch page, different per page), plus `self.__next_s` for `beforeInteractive`. [D] `02-guides/content-security-policy.md`: "Static pages are generated at build time, when no request or response headers exist—so no nonce can be injected."; the "Without Nonces" example uses `script-src 'self' 'unsafe-inline'`; the experimental `sri` option adds `integrity` to external script tags ("Limitations of SRI ... Experimental ... Build-time only"), it does not cover inline scripts. JSON-LD blocks are data, not executable.
- Fact: Lighthouse was **not** run (no Chrome or Playwright browser on this machine; the pinned Docker image is a CI/other step). Nothing in this note measures LCP, TBT or CLS.

## Recommended approach

**1. Bump.** `pnpm-workspace.yaml`: `next: 16.3.8`, remove the `next@16.3.7` and `@next/*@16.3.7` entries from `minimumReleaseAgeExclude`; `pnpm install`; then `pnpm verify`, `build:sample`, `check:export`, and the studio checks.

**2. Routes: one route, service detail as virtual pages.** Keep `app/[locale]/[[...slug]]/page.tsx`. Extend `lib/site.ts` so `publishedPages` (or a new `publishedRoutes`) also returns a service detail entry per published service with `path: ["services", service.slug]`; reserve slugs in `snapshotSchema` exactly like `404`:

```ts
// snapshot-schema.ts (sketch): a page slug may be "services" but not "services/<x>"
if (slug.startsWith("services/"))
  ctx.addIssue({ code: "custom", path, message: '"services/..." is reserved for service pages' });
```

```ts
// page.tsx generateStaticParams (sketch): everything comes from one function, so an empty list is impossible
return [
  ...publishedRoutes(snapshot, locale).map((r) => ({ slug: r.path })),
  { slug: [NOT_FOUND_SLUG] },
];
```

Add a unit test that fails when two routes of one locale share a path and one that asserts the home page exists for every published locale (already enforced by `publishedLocales`). If the team prefers a typed `services/[service]` route anyway, it needs a per-locale guard that removes the route from the build when a locale has no services, which Next does not offer in export: another reason not to.

**3. SEO helpers (pure, unit-tested; `host` must come from the snapshot, no such field exists in the spike schema yet).**

```ts
// lib/seo.ts (sketch)
export const absoluteUrl = (host: string, locale: Locale, path: readonly string[]) =>
  host + pageHref(locale, path); // pageHref ends in "/"

export function alternatesFor(snapshot: Snapshot, page: Page, locale: Locale) {
  const host = snapshot.site.host; // add to the schema: "https://example.ae", no trailing slash
  const languages: Record<string, string> = {};
  for (const l of publishedLocales(snapshot)) {
    const p = publishedPages(snapshot, l).find((x) => x.page.id === page.id);
    if (p) languages[l] = absoluteUrl(host, l, p.path); // omit locales where the page is unpublished
  }
  languages["x-default"] = languages[snapshot.site.locales.default] ?? Object.values(languages)[0]!;
  return { canonical: languages[locale]!, languages };
}
```

```ts
// generateMetadata for a normal page (sketch)
return {
  metadataBase: new URL(host), // safety net only
  title,
  description,
  alternates: alternatesFor(snapshot, page.page, locale),
  openGraph: {
    type: "website",
    url: canonical,
    siteName,
    locale: "en_AE",
    alternateLocale: ["ar_AE"],
    title,
    description,
    images: [{ url: absoluteImage, width: 1200, height: 630, alt }],
  },
  twitter: { card: "summary_large_image", images: [absoluteImage] },
  robots: demo ? { index: false } : undefined,
  other: { release },
};
// the /<locale>/404/ page keeps: { title, robots: { index: false }, other }  (no canonical, no hreflang, no og)
```

Notes: with one published locale, emit `canonical` only (no `languages`, no `x-default`), which falls out of the loop above if you skip `languages` when it has fewer than two real locales. Check the OG locale strings before shipping (Unverified).

**4. Sitemap and robots.**

```ts
// app/sitemap.ts (sketch)
// getSnapshot() lives in a `server-only` module; importing it from a route file is fine (checked).
export const dynamic = "force-static";
export default function sitemap(): MetadataRoute.Sitemap {
  const snapshot = getSnapshot();
  return publishedLocales(snapshot).flatMap((locale) =>
    publishedRoutes(snapshot, locale).map((r) => ({
      url: absoluteUrl(host, locale, r.path),
      lastModified: snapshot.builtAt, // deterministic; add the field, never new Date()
      alternates: { languages: alternatesFor(snapshot, r.page, locale).languages },
    })),
  );
}
// app/robots.ts: { rules: { userAgent: "*", allow: "/" }, sitemap: `${host}/sitemap.xml` }   // no `host:`; demo builds: allow, noindex comes from the router header (prompt)
```

Exclude `/<locale>/404/` from the sitemap. Hreflang in the head and in the sitemap must agree (generated from the same function). The fetched Google page documents the sitemap form and the reciprocal/self-reference rule; that head tags and sitemap alternates may be used together as long as they agree is an inference (Unverified).

**5. Font pair alias and fallbacks (`next.config.ts`).**

```ts
// sketch: tolerate a missing env var (next typegen, next dev) and never import server-only code
const file = process.env.SITE_SNAPSHOT_PATH;
const pair = file ? readPair(resolve(process.cwd(), file)) : "alexandria-noto-kufi";   // readPair: JSON.parse + minimal zod check
turbopack: { resolveAlias: { "@site/fonts.css": `@alahillah/ui/fonts/${pair}.css` } },     // bare specifier: no relative path into ../../packages
```

and in `app/[locale]/layout.tsx`: `import "@site/fonts.css"; import "../globals.css";` (no `@import` of the alias in `globals.css`). Validate `pair` against the known list in the config so a bad theme fails fast with a readable error, and keep the default as the fallback only when the variable is unset (a set variable pointing at a bad file should throw). `pnpm typecheck` must pass without `SITE_SNAPSHOT_PATH`.

**6. Turnstile.** Own loader module (promise cache; inject `<script src=...?render=explicit async defer>` once; resolve on `load`, reject on `error` and allow a retry), called from an IntersectionObserver on the form or the first `focusin`/`pointerdown`, not `next/script`. Details and the E2E stub: sibling note.

**7. `check-export` additions.** Parse HTML with a real parser or case-insensitive regexes (`hrefLang`). Per HTML page except `/<locale>/404/`: exactly one canonical, absolute, starting with the snapshot host and ending in `/`; hreflang set reciprocal across pages and missing for unpublished locales; `x-default` present when two locales are published; no `localhost` anywhere in `out/`; `og:image` absolute. `out/sitemap.xml` lists every published page with matching `xhtml:link` sets; `out/robots.txt` exists and its `Sitemap:` uses the host. JSON-LD blocks parse as JSON and contain no raw `<`. No `out/404.html`, `out/404/`, `out/_not-found/` (already). Keep the secret grep.

**8. For P1-12 (router CSP).** Inline Flight scripts mean `script-src 'self' 'unsafe-inline'` plus `https://challenges.cloudflare.com`, or a per-page `sha256-...` list produced by a post-build step (the payload differs per page, so the router needs a path-to-hash map or the hashes in a `Content-Security-Policy` meta tag baked in at build). That decision belongs to P1-12; raise it there.

## Pitfalls / gotchas

- A child `generateStaticParams` that returns `[]` for any one parent value fails the export, even if the other values have routes. Keep every route's param list guaranteed non-empty (the catch-all always has the home page).
- Overlapping paths between a static-segment route and the catch-all are dropped silently; reserve the prefix in the schema and test for duplicate paths.
- Never rely on `metadataBase` to catch mistakes: the build does not fail on relative canonical/hreflang URLs, and `og:image` silently becomes `http://localhost:3000/...`. Check the output.
- `hrefLang`, `charSet`, `fetchPriority`, `imageSrcSet` are camelCase in the exported HTML (valid, case-insensitive). Tests written as `/hreflang=/` miss them.
- `export const dynamic = "force-static"` on `sitemap.ts` and `robots.ts` is mandatory in export. `dynamicParams = true` is an error; omitting it works.
- `next.config.ts` is evaluated by `next dev`, `next build`, `next typegen` and the Next TypeScript step; do not throw on a missing snapshot there, and do not import `server-only` code.
- Absolute paths in `turbopack.resolveAlias` fail with a misleading "Can't resolve './private/...'" message.
- `@import` of an aliased path inside the Tailwind CSS entry fails; use a JS import in the layout.
- `next/script`: `afterInteractive` preloads eagerly (head link), `lazyOnload` runs on every page, inline `<Script>` leaves no trace in the HTML, `beforeInteractive` belongs in the root layout.
- `lastModified: new Date()` and any build-time clock make two builds of the same snapshot differ; the project promises reproducible, frozen sites.
- Do not emit canonical, hreflang or Open Graph on the `/<locale>/404/` pages or list them in the sitemap.
- The built-in `out/404.html`, `out/404/`, `out/_not-found/` come back with `globalNotFound` too; keep the prune and the guard.
- Next's inline scripts are page-specific; any CSP that forbids inline scripts breaks hydration (not rendering). Decide this in P1-12, not after the first deploy.
- Reading `process.cwd()` in routes and config assumes builds start in `apps/site-renderer` (turbo runs scripts there); the existing loader already does this.
- `next dev` (renderer `dev` script) is affected by GHSA-39w2-rjm5-chcv until the bump; it binds to 127.0.0.1 already.

## Conflicts and unverified items

Conflicts:

- **Docs versus behaviour (metadataBase).** [D] `generate-metadata.md`: "Using a relative path in a URL-based `metadata` field without configuring a `metadataBase` will cause a build error." Observed on 16.3.8: only a warning about social images, relative canonical/hreflang/og:url emitted as given, social image URLs rewritten to `http://localhost:3000`. Trust the observation; guard in `check-export`.
- **Docs versus export (generateStaticParams).** [D] says returning an empty array renders "all paths the first time they're visited"; with `output: "export"` it is a build error (message quoted in section 2). Known since P0-03 (E1454), now also shown per parent value.
- **Docs versus export (sitemap/robots).** [D] says `sitemap.js`/`robots.js` are "cached by default"; in export they still need `dynamic = "force-static"`.
- **Prompt "Research first" lists "fonts via `next/font` in export".** Superseded by the approved [P1-03 fonts note](2026-10-04-P1-03-fonts.md): plain Fontsource CSS, pair chosen by `turbopack.resolveAlias`, preload with `react-dom`. This note only adds the alias constraints (relative or bare specifier, JS import, config fallback).
- **Prompt route `/<locale>/services/<service-slug>/` with "`generateStaticParams` ... including service detail pages".** The URL is kept; the implementation differs (virtual pages in the catch-all) for the reasons in section 2. No plan or ADR text is contradicted (plan §13/§18 were not re-read for this note; check §13 wording before changing the route layout).
- **Prompt "bump to 16.3.8 (security release)".** Confirmed, but none of the seven advisories changes what a static export serves; the practical gain is the dev-server fix plus staying on the supported patch line.
- **Sibling note and this note.** Both recommend dynamic script injection for Turnstile; no disagreement. The sibling note's Turnstile lab was not re-run here.

Unverified:

- Lighthouse scores, LCP/TBT/CLS: not measured (no Chrome here). The 130 KB gzip floor is measured; its Lighthouse mobile effect is not.
- Hydration of the workspace client component in a real browser (only prerendered HTML, Flight references and chunk contents checked). The Playwright E2E will prove it.
- A conditionally mounted `<Script strategy="afterInteractive">`: behaviour read from `next/dist/client/script.js`, not run in a browser.
- `og:locale` values `ar_AE`/`en_AE` on Facebook (list unreachable); no verified Facebook locale list was available, so check the strings before shipping.
- Whether `Host:` in `robots.txt` is honoured by any crawler we care about; `x-default` plus head hreflang together with sitemap hreflang (inference: allowed if consistent).
- `turbopack.resolveAlias` under `next dev` (Turbopack dev) and in `next build --webpack`; the renderer's builds use the default Turbopack.
- `generateSitemaps` / nested per-locale sitemaps (not tested).
- Real-renderer run on 16.3.8 (scratch only); `@alahillah/sections` and `lucide-react` bundle effect on the client JS floor.
- Whether the `services/` reservation also needs `/<locale>/services/` itself to stay a normal page (works in the experiment; the real list page content is a P1-06/P1-10 design question).
- Plan §13/§18 and ADR-0007 wording about routes and SEO were not re-read here.

## Sources

Bundled docs (Next 16.3.7), under `/Users/muhammadbasith/Projects/alahillah-studio/.claude/worktrees/site-renderer-feature-8eb736/apps/site-renderer/node_modules/next/dist/docs/01-app/`:

- `02-guides/static-exports.md` (unsupported features, route handlers `force-static`)
- `02-guides/json-ld.md`
- `02-guides/content-security-policy.md` ("How nonces work", "Without Nonces", SRI limitations)
- `02-guides/production-checklist.md` (Core Web Vitals pointer)
- `03-api-reference/04-functions/generate-static-params.md`
- `03-api-reference/04-functions/generate-metadata.md` (metadataBase, URL composition, openGraph, robots, twitter, alternates, other, streaming metadata, merging)
- `03-api-reference/03-file-conventions/02-route-segment-config/dynamicParams.md`
- `03-api-reference/03-file-conventions/01-metadata/sitemap.md`, `robots.md`
- `03-api-reference/03-file-conventions/not-found.md` (`global-not-found.js` experimental)
- `03-api-reference/03-file-conventions/dynamic-routes.md`
- `03-api-reference/02-components/script.md`, `image.md`
- `03-api-reference/05-config/01-next-config-js/turbopack.md`, `transpilePackages.md`, `inlineCss.md`, `optimizePackageImports.md`, `reactCompiler.md`

Installed source: `apps/site-renderer/node_modules/next/dist/client/script.js`, `next/dist/lib/metadata/types/alternative-urls-types.d.ts`, `opengraph-types.d.ts`, `twitter-types.d.ts`, `next/dist/server/config-shared.d.ts`, `next/types/global.d.ts`.

Online (fetched 2026-10-06):

- https://github.com/vercel/next.js/releases/tag/v16.3.8
- https://github.com/vercel/next.js/compare/v16.3.7...v16.3.8 (via `gh api repos/vercel/next.js/compare/v16.3.7...v16.3.8`)
- GitHub advisories (`gh api repos/vercel/next.js/security-advisories/<id>`): GHSA-cjq9-62q9-8jv4, GHSA-f87g-xv8r-7p7x, GHSA-4jqv-mc3x-m676, GHSA-mcj8-r9mp-w47p, GHSA-3w37-wq28-93x7, GHSA-h694-7cp9-m8p3, GHSA-39w2-rjm5-chcv, GHSA-vcvr-r3jv-pc5j
- npm registry: `npm view next time dist-tags`, `npm view next@16.3.8 ...`, `npm view next-intl@4.14.9 peerDependencies`, `npm view sharp@0.35.5 ...`
- https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/ (updated 2026-06-17)
- https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/widget-configurations/ (updated 2026-06-28)
- https://developers.cloudflare.com/turnstile/reference/supported-languages/ (updated 2026-05-05)
- https://developers.google.com/search/docs/specialty/international/localized-versions (updated 2026-09-21)
- https://ogp.me/ (og:locale, og:locale:alternate, og:image:alt, og:url)
- Earlier notes: `docs/research/2026-10-01-P0-03-static-release-pipeline.md`, `2026-10-04-P1-03-next-intl.md`, `2026-10-04-P1-03-fonts.md`, `2026-10-06-P1-10-turnstile-forms-jsonld.md`

Experiments (not committed; scratch directories listed under Evidence tags): route collision, empty child `generateStaticParams`, `dynamicParams` variants, metadata with and without `metadataBase`, sitemap/robots with and without `force-static`, `globalNotFound`, `next/script` strategies, alias modes (relative, absolute, bare package, with Tailwind), `inlineCss`, `react-dom` image preload, 16.3.7 versus 16.3.8 output diff, JS size measurement.
