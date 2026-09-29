# Rendering, Publishing, Custom Domains & Self-Hosting for a Multi-Site Next.js "Canva for Websites" Studio (UAE agency, 1–2 devs)

Research date: 2026-09-29. Current Next.js at time of writing: 16.3.6 (released 2026-09-22). Items older than 2025 are flagged inline as [pre-2025].

---

## 1. Rendering architecture: (a) multi-tenant Next.js by Host header + ISR, (b) static export per publish into immutable object-storage folders, (c) hybrid

### Takeaway
For a tiny team that must guarantee "frozen" delivered sites, instant rollback and a small attack surface, the best fit is a **hybrid**: the studio + draft/demo preview run as one dynamic (multi-tenant) Next.js app, while **every publish produces an immutable static build per site version** (HTML/CSS/JS/images in `sites/{siteId}/{versionId}/` on S3-compatible storage) served by a thin edge (Caddy or Cloudflare) that maps hostname → live version pointer; forms/cart post to one small shared API. Pure option (a) is fastest to build but means every engine deploy silently changes every live site and every Next.js server CVE hits all customer domains at once.

### Cited Findings
**Option (a) — one multi-tenant Next.js app (Platforms pattern)**
- The official Next.js multi-tenant guide is a one-liner pointing to the Vercel Platforms Starter Kit as "our recommended architecture" (docs page version 16.3.6, lastUpdated 2025-04-15). — [Next.js multi-tenant guide](https://nextjs.org/docs/app/guides/multi-tenant)
- The Platforms starter kit uses Next.js 16 + React 19, a `proxy.ts` (formerly middleware) that detects subdomains across local/prod/Vercel-preview environments, Upstash Redis with a `subdomain:{name}` key pattern, and is "designed to be deployed on Vercel" with a wildcard DNS record `*.yourdomain.com`. — [vercel/platforms GitHub](https://github.com/vercel/platforms)
- Self-hosted ISR: "Caching and revalidating pages (with ISR) use the same Next.js server cache. By default, this cache is stored on the local filesystem (on disk) of each Next.js server instance. This works automatically for a single self-hosted `next start` instance with persistent local disk." — [Next.js self-hosting guide](https://nextjs.org/docs/app/guides/self-hosting)
- Multi-instance: default cache is in-memory (50 MB) + disk per instance; to share, configure `cacheHandler` + `cacheMaxMemorySize: 0` (Redis example provided); for `'use cache'` backends use `cacheHandlers`. "By default, calling `revalidateTag()` on one instance only invalidates the cache on that instance" — you must implement `refreshTags()` in the handler to sync tag state from shared storage (e.g., Redis). — [Next.js self-hosting guide](https://nextjs.org/docs/app/guides/self-hosting)
- `revalidatePath` "is a convenience layer on top of cache tags." — [Next.js self-hosting guide](https://nextjs.org/docs/app/guides/self-hosting)
- Next.js 16: `revalidateTag()` now requires a `cacheLife` profile as 2nd argument (e.g., `'max'`) giving stale-while-revalidate semantics ("users ... receive cached data immediately while Next.js revalidates in the background"); new `updateTag()` (Server Actions only) gives read-your-writes; Cache Components (`cacheComponents: true`, `"use cache"`) are opt-in and "all dynamic code ... is executed at request time by default." — [Next.js 16 blog](https://nextjs.org/blog/next-16)
- ISR responses carry `s-maxage=<revalidate>, stale-while-revalidate`; dynamic pages get `private, no-cache, no-store, max-age=0, must-revalidate`; fully prerendered pages get `Cache-Control: public` and can be cached at a CDN. — [Next.js self-hosting guide](https://nextjs.org/docs/app/guides/self-hosting)
- Multi-server requirements: consistent `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` across instances (else "Failed to find Server Action"), a `deploymentId` for version-skew protection (assets get `?dpl=`; mismatch triggers a hard reload), and cache tag coordination. — [Next.js self-hosting guide](https://nextjs.org/docs/app/guides/self-hosting)
- Next.js team: "Many Next.js apps are deployed as a single Node.js server running `next start`... without limitations", but once you scale to multiple instances, cache sync, propagation of on-demand revalidation and streaming are "functional requirements, not optimizations." — [Next.js Across Platforms (Mar 25, 2026)](https://nextjs.org/blog/nextjs-across-platforms)

**Option (b) — static export per publish**
- `output: 'export'` makes `next build` emit one HTML file per route into `out/`, deployable "on any web server that can serve HTML/CSS/JS static assets"; Server Components run at build time. — [Next.js static exports guide (v16.3.6, updated 2026-08-25)](https://nextjs.org/docs/app/guides/static-exports)
- Not supported in static export: dynamic routes with `dynamicParams: true` or without `generateStaticParams()`, Route Handlers relying on Request, cookies, rewrites, redirects, headers, Proxy, ISR, Image Optimization with default loader, Draft Mode, Server Actions, Intercepting Routes. — [Next.js static exports guide](https://nextjs.org/docs/app/guides/static-exports)
- GET Route Handlers marked `export const dynamic = 'force-static'` are rendered to static files at build (e.g., JSON/TXT) — usable for `sitemap.xml`, `robots.txt`, `feed.json` per site. — [Next.js static exports guide](https://nextjs.org/docs/app/guides/static-exports)
- `next/image` in static export requires a custom `loader`; "images are optimized at runtime, not during the build." — [Next.js self-hosting guide](https://nextjs.org/docs/app/guides/self-hosting)
- Static-host routing example: nginx `try_files $uri $uri.html $uri/ =404;` (or use `trailingSlash: true` to emit `/me/index.html`). — [Next.js static exports guide](https://nextjs.org/docs/app/guides/static-exports)
- Hashed build assets are served with `public, max-age=31536000, immutable` ("cannot be overridden"). — [Next.js self-hosting guide](https://nextjs.org/docs/app/guides/self-hosting)

**Option (c) — hybrid building blocks**
- Next.js 16.2 made the Adapter API stable: build emits "a typed, versioned description of your application: routes, prerenders, static assets, runtime targets, dependencies, caching rules" (hooks `modifyConfig`, `onBuildComplete`) — a supported way to post-process build output (e.g., upload prerenders to S3). — [Next.js Across Platforms](https://nextjs.org/blog/nextjs-across-platforms)
- Astro renders React components "to static HTML by default"; they hydrate only with a `client:*` directive (islands) — an alternative static renderer that can reuse the same React section components. — [Astro React integration docs](https://docs.astro.build/en/guides/integrations-guide/react/)

### Inferences
Comparison (my synthesis from the findings above):

| Criterion | (a) Multi-tenant Next.js + ISR | (b) Static export per version | (c) Hybrid (recommended) |
|---|---|---|---|
| Performance | Good if ISR/CDN caching tuned; cold/miss renders hit Node; TTFB from origin region unless CDN caches HTML | Best: pure static files, fully CDN-cacheable, no server render on any request | Same as (b) for public sites; studio/preview dynamic |
| "Frozen" guarantee | **Weak**: every engine deploy re-renders all sites with new component code; needs versioned components + visual regression tests to be safe | **Strong**: published artefact is bytes; engine update changes nothing until you deliberately rebuild | Strong for live sites; security rebuilds are explicit, diffable new versions |
| Rollback | Pointer switch + tag revalidation; SWR semantics of `revalidateTag(tag,'max')` mean first request after rollback may still get stale page unless the version id is part of the cache key | Pointer switch (hostname → versionId); old versions remain byte-identical | Same as (b) |
| Security surface | Full Next.js/RSC server exposed on every customer domain (Proxy, RSC Flight endpoints, image optimizer, `next/og`) | Only static file server + your forms API | Next server only on studio/preview hosts (can be IP/auth-restricted) |
| Ops for 1–2 devs | Simplest to start (one app, one deploy); gets hard at multi-instance (shared cache handler, refreshTags, encryption key, deploymentId) | Needs a build pipeline/queue per publish (one `next build` per site version), storage layout, edge mapping | Moderate: studio app + builder worker + static edge + forms API |
| Dynamic forms/cart | Server Actions / route handlers in-app | Client components `fetch()` to shared API (CORS) | Same as (b) |

- Static-export-per-site means `generateStaticParams()` must enumerate every page (and each locale `/en`, `/ar`) from the site JSON at build time; redirects/headers (e.g., hreflang via `Link` header, security headers) must be done at the edge (Caddy/Cloudflare) because Next `headers`/`redirects` are unsupported in export. hreflang/canonical can be emitted in HTML `<head>` via Metadata API at build time.
- A per-publish build of a ~10–30 page site should be seconds-to-a-minute on a small VM, but I found no benchmark (see Gaps). A simple job queue (e.g., a Postgres-backed queue) with concurrency 1–2 is adequate at <300 sites.
- **Recommended architecture for this context:**
  1. **Studio app** (Next.js 16.x, self-hosted, Postgres): editor, draft preview rendered dynamically from JSON; restricted to agency staff.
  2. **Builder worker**: on "Publish" or "Create demo", snapshot JSON → run a pinned "renderer" build (Next.js `output: 'export'` or Astro static) with `ENGINE_VERSION` recorded → upload to `s3://sites/{siteId}/{versionId}/` (write-once) → write manifest row.
  3. **Static edge**: Caddy (on-demand TLS) and/or Cloudflare for SaaS serving hostname → `live_version_id` → files; `X-Robots-Tag` for demos; security/hreflang headers set here.
  4. **Forms/Cart API**: small TypeScript service (can be Next route handlers in a separate app, or Hono/Fastify) with per-site origin allow-list, captcha/rate-limit, routing to live vs test destination.
  5. **Security patching**: engine patch → automated rebuild of affected live versions as new version rows → screenshot diff → promote → keep previous for rollback.

### Gaps
- No published benchmarks found for build time/cost of per-site Next.js static export vs Astro for small sites.
- Did not verify whether the Platforms starter kit's custom-domain flow depends on Vercel's Domains API (the README summary did not mention it).

---

## 2. Next.js self-hosting realities 2025–2026, and alternative public renderers (Astro, React Router v7, TanStack Start)

### Takeaway
Next.js 16.3.x (Active LTS) self-hosts fine as a single `next start`/standalone Docker container; ISR, Proxy (ex-middleware), image optimization, streaming and `after()` all work, but multi-instance setups need a custom cache handler with `refreshTags()`, a shared Server Actions key and `deploymentId`. The stable Adapter API (16.2, Mar 2026) plus OpenNext reduce lock-in. For purely static public sites, Astro 6 (now owned by Cloudflare, still MIT/open source) is a strong alternative renderer that can reuse React section components as static HTML/islands, at the cost of maintaining a second framework.

### Cited Findings
**Versions and policy**
- Next.js 16 released Oct 21, 2025: `proxy.ts` replaces `middleware.ts` and "runs on the Node.js runtime"; `middleware.ts` still available for Edge but deprecated; Turbopack default bundler; Cache Components; Build Adapters API (alpha); Node.js 20.9+ minimum; React 19.2; AMP, `next lint`, `serverRuntimeConfig/publicRuntimeConfig` removed; async `params`/`cookies()`/`headers()` required. — [Next.js 16 blog](https://nextjs.org/blog/next-16); rename codemod: [middleware-to-proxy](https://nextjs.org/docs/messages/middleware-to-proxy)
- Next 16 `next/image` default changes: `minimumCacheTTL` 60s → 4h; `qualities` → `[75]`; `imageSizes` drops 16; local IP optimization blocked by default (`dangerouslyAllowLocalIP`); max 3 redirects; local src with query strings require `images.localPatterns` "to prevent enumeration attacks." — [Next.js 16 blog](https://nextjs.org/blog/next-16)
- Latest: 16.3.6 (Active LTS) and 15.5.26 (Maintenance LTS) released Sept 22, 2026 (out-of-band security update). — [Next.js Sept 22, 2026 security update](https://nextjs.org/blog/nextjs-security-update-september-22-2026)
- Support policy: a major is Active LTS until the next major; previous major enters Maintenance LTS (critical fixes + security only) and "will remain in Maintenance LTS for two years following the initial release"; 16.x Active LTS (released Oct 21, 2025), 15.x Maintenance LTS with EOL **Oct 21, 2026**; "For Maintenance LTS versions, updates will land as semver-minor releases, even if they are breaking changes." — [Next.js support policy](https://nextjs.org/support-policy)

**Self-hosting mechanics**
- `output: 'standalone'` creates `.next/standalone` with a minimal `server.js` and only traced `node_modules`; `public/` and `.next/static` are not copied by default ("should ideally be handled by a CDN") — copy them manually; run `PORT=8080 HOSTNAME=0.0.0.0 node server.js`; monorepos need `outputFileTracingRoot`; may need `outputFileTracingIncludes` for `sharp`. (Page lastUpdated 2025-10-08.) — [Next.js output docs](https://nextjs.org/docs/app/api-reference/config/next-config-js/output)
- Recommended: put a reverse proxy (e.g., nginx) in front to handle malformed requests, slow-connection attacks, payload limits, rate limiting. — [Next.js self-hosting guide](https://nextjs.org/docs/app/guides/self-hosting)
- Image Optimization works "with zero configuration when deploying using `next start`"; on glibc Linux, sharp "may require additional configuration to prevent excessive memory usage." — [Next.js self-hosting guide](https://nextjs.org/docs/app/guides/self-hosting)
- Proxy "works self-hosted with zero configuration when deploying using `next start`" but not with static export. — [Next.js self-hosting guide](https://nextjs.org/docs/app/guides/self-hosting)
- Streaming requires disabling proxy buffering (nginx `X-Accel-Buffering: no`); `after()` fully supported; graceful shutdown drain of 10–30 s recommended. — [Next.js self-hosting guide](https://nextjs.org/docs/app/guides/self-hosting)
- Runtime env vars: read after `await connection()` to allow "a singular Docker image that can be promoted through multiple environments"; `NEXT_PUBLIC_*` values are inlined at build. — [Next.js self-hosting guide](https://nextjs.org/docs/app/guides/self-hosting)
- Adapter API stable in 16.2 (March 2026), co-designed with OpenNext, Netlify, Cloudflare, AWS Amplify, Google Cloud; public adapter test suite; verified adapters at launch: Vercel (open source) and Bun; Netlify/Cloudflare/AWS adapters via OpenNext "in active development, with expected releases later this year"; "Breaking changes require a new major version of Next.js." — [Next.js Across Platforms](https://nextjs.org/blog/nextjs-across-platforms); [OpenNext 3-year post](https://opennext.js.org/news/2026-03-25-3-years-of-opennext)

**Alternative renderers**
- Astro 6.0 released March 10, 2026: stable Live Content Collections (request-time fetching "with no rebuild step"), stable CSP API with automatic hashing (for static and dynamic pages), built-in Fonts API (self-hosting fonts), redesigned dev server on Vite Environment API; requires Node 22+. — [Astro 6 blog](https://astro.build/blog/astro-6/)
- Cloudflare announced on Jan 16, 2026 that The Astro Technology Company team is joining Cloudflare; Astro "will remain open source." — [Cloudflare press release](https://www.cloudflare.com/press/press-releases/2026/cloudflare-acquires-astro-to-accelerate-the-future-of-high-performance-web-development/); [The New Stack](https://thenewstack.io/cloudflare-acquires-team-behind-open-source-framework-astro/)
- React in Astro: components render to static HTML by default and hydrate only with `client:*`; limitation: "Children passed into a React component from an Astro component are parsed as plain strings, not React nodes" (experimental `experimentalReactChildren` flag). — [Astro React integration](https://docs.astro.build/en/guides/integrations-guide/react/)
- React Router v7 (Nov 2024) merged Remix v2 as "Framework Mode" [pre-2025]. — [Wikipedia: React Router](https://en.wikipedia.org/wiki/React_Router)
- TanStack Start supports static prerendering to HTML (with link crawling, concurrency and route filters); Cloudflare added TanStack Start prerendering support Dec 19, 2025. Its docs/search results describe it as Release Candidate; I could not confirm a 1.0 GA as of Sept 2026. — [TanStack Start static prerendering](https://tanstack.com/start/latest/docs/framework/react/guide/static-prerendering); [Cloudflare changelog](https://developers.cloudflare.com/changelog/post/2025-12-19-tanstack-start-prerendering/)

### Inferences
- **Next 16 vs Next 15 choice:** 15.x goes EOL Oct 21, 2026 — any new build should target 16.3.x. Per the policy, 16.x should stay supported (Maintenance LTS) until ~Oct 2027 once 17 ships; plan an annual major-upgrade window for the engine.
- **Static export with Next.js** keeps one framework/one component library for studio preview and public output (the same React section components render in both), which is the main reason to prefer it over Astro for a 1–2 dev team. Downsides: Next.js static export still ships the React runtime + RSC payload for client navigation, so JS weight is higher than Astro's zero-JS default.
- **Astro** is the better pure-static renderer (zero JS by default, islands only for forms/cart, CSP built in, i18n routing) and can import the same React components as static HTML, but introduces a second build toolchain and composition quirks (children-as-strings). Reasonable if Lighthouse/JS-weight is a key selling point; otherwise Next `output: 'export'` is simpler.
- React Router v7 / TanStack Start: viable, but add framework churn without clear advantage for JSON→static pages; not recommended for this team.
- If running the dynamic Next.js studio on one VM: single `next start` in Docker with persistent volume for `.next/cache` avoids the entire multi-instance cache-handler problem; set `deploymentId` anyway for skew-safe redeploys.

### Gaps
- Could not confirm whether the OpenNext-based Cloudflare/AWS/Netlify adapters reached "verified adapter" status by Sept 2026.
- No 2026 source found comparing Next static-export JS payload vs Astro output for equivalent pages.

---

## 3. Security: 2025–2026 React Server Components / Next.js CVEs and what they imply for (i) one shared engine, (ii) per-customer code copies, (iii) static exports

### Takeaway
Next.js/RSC has had a steady stream of critical server-side vulnerabilities (Mar 2025 middleware bypass; Dec 2025 React2Shell CVSS 10 RCE exploited within ~a day; May 2026 13 advisories; July 2026 9; Aug 2026 two critical RCEs; Sept 22 2026 critical RCE in `next/og`). Almost all are only exploitable against a **running Next.js server**. Static exports remove this class from customer domains entirely; a single shared engine is the only viable model if a server must run (patch once, redeploy once, within hours for critical RCEs); many per-customer code copies are unmanageable for 1–2 devs.

### Cited Findings
**CVE-2025-29927 (March 2025) — middleware authorization bypass**
- Improper trust of the internal `x-middleware-subrequest` header let attackers skip middleware (auth/authz) entirely; affected versions before 12.3.5, 13.5.9, 14.2.25, 15.2.3; risk especially for self-hosted instances; mitigation: strip/block the header at the reverse proxy/edge and upgrade. — [Datadog Security Labs](https://securitylabs.datadoghq.com/articles/nextjs-middleware-auth-bypass/); [JFrog](https://jfrog.com/blog/cve-2025-29927-next-js-authorization-bypass/)

**React2Shell — CVE-2025-55182 (React) / CVE-2025-66478 (Next.js), Dec 2025**
- CVSS 10.0 RCE in the RSC protocol "when processing attacker-controlled requests"; affects App Router apps on Next.js 15.x, 16.x and 14.3.0-canary.77+; "Next.js 13.x, Next.js 14.x stable, Pages Router applications, and the Edge Runtime are not affected"; fixed in 15.0.5/15.1.9/15.2.6/15.3.6/15.4.8/15.5.7/16.0.7; "There is no workaround—upgrading to a patched version is required"; "If your application was online and unpatched as of December 4th, 2025 at 1:00 PM PT, we strongly encourage you to rotate any secrets"; tool `npx fix-react2shell-next`. — [Next.js advisory CVE-2025-66478 (Dec 3, 2025)](https://nextjs.org/blog/CVE-2025-66478)
- Vercel bulletin lists later patched versions (e.g., 16.0.10, 15.5.7) and follow-on CVE-2025-55184 (DoS) and CVE-2025-55183 (source code disclosure); "If you're running an affected version, upgrade immediately, regardless of other protections in place." (Note: bulletin's 16.0.10 vs advisory's 16.0.7 — the later number likely includes the follow-on fixes.) — [Vercel React2Shell bulletin](https://vercel.com/kb/bulletin/react2shell)
- Exploitation: under active exploitation as of Dec 4, 2025; "affects default deployments of React 19 and any Next.js application that uses server actions"; AWS reported China-nexus groups "rapidly exploit[ing]" it; Google GTIG observed multiple threat actors. — [Datadog](https://securitylabs.datadoghq.com/articles/cve-2025-55182-react2shell-remote-code-execution-react-server-components/); [AWS Security Blog](https://aws.amazon.com/blogs/security/china-nexus-cyber-threat-groups-rapidly-exploit-react2shell-vulnerability-cve-2025-55182/); [Google Cloud GTIG](https://cloud.google.com/blog/topics/threat-intelligence/threat-actors-exploit-react2shell-cve-2025-55182)

**2026 releases**
- May 7, 2026: 13 advisories — 5 middleware/proxy bypass, 3 DoS, 1 SSRF (WebSocket upgrades), 2 cache poisoning, 2 XSS (CSP nonces, `beforeInteractive` scripts); includes upstream React CVE-2026-23870 (RSC DoS); fixed in Next 15.5.18 / 16.2.6 and `react-server-dom-*` 19.0.6/19.1.7/19.2.6; Vercel: "these advisories cannot be reliably blocked at the WAF layer" — self-hosted and Vercel apps both must upgrade. — [Vercel changelog: May 2026 security release](https://vercel.com/changelog/next-js-may-2026-security-release)
- July 2026: 9 vulnerabilities (DoS, SSRF, middleware bypass) fixed in 16.2.11 / 15.5.21 (from search-result summary; page not fetched). — [Next.js July 2026 security release](https://nextjs.org/blog/july-2026-security-release)
- Aug 25, 2026 (16.3.3 Active LTS / 15.5.24 Maintenance LTS): **Critical** unauthenticated RCE in the Image Optimization API when optimizing attacker-controlled AVIF (libheif via sharp) — "patched releases disable AVIF optimization"; **Critical** CVE-2026-75604 RCE on Windows-hosted servers (Linux/macOS unaffected). The release was pulled forward after finding an extra critical upstream issue. — [Next.js August 2026 security release](https://nextjs.org/blog/august-2026-security-release)
- Sept 22, 2026 out-of-band (16.3.6 / 15.5.26): **Critical** RCE in Node.js `ImageResponse` (`next/og`) via Satori SVG escaping + other upstream deps; affects `>=16.2.0 <16.3.6`; Edge `ImageResponse` not affected; 15.x not affected (hardening only); pre-announced as GHSA-vcvr-r3jv-pc5j. — [Next.js Sept 22 2026 update](https://nextjs.org/blog/nextjs-security-update-september-22-2026); [pre-announcement](https://nextjs.org/blog/upcoming-nextjs-security-release-september-22-2026). A third-party site attributes CVE-2026-94545 to this issue; the official post lists only GHSA IDs — unverified. — [SecurityOnline](https://securityonline.info/nextjs-rce-vulnerability-cve-2026-94545/)
- Self-hosting guidance to front Next with a reverse proxy to absorb malformed requests/slow attacks. — [Next.js self-hosting guide](https://nextjs.org/docs/app/guides/self-hosting)

### Inferences
- **Cadence**: ≥5 security release events in ~10 months (Dec 2025, May, Jul, Aug, Sep 2026), at least 4 with critical RCE; React2Shell was exploited in the wild within ~24 h. Realistic SLA if any Next.js server is internet-facing: **critical RCE patched and redeployed within hours (same day), high within 7 days**, plus secret rotation after exposure windows.
- **(i) One shared engine (multi-tenant server)**: one upgrade + one deploy fixes all sites (good), but one RCE = compromise of every tenant and whatever secrets the process holds (DB credentials, SMTP/API keys). If used, the public renderer should run with **no write DB credentials and no secrets** (read-only published snapshots), separate from studio/admin and forms API; strip `x-middleware-subrequest`-style internal headers at Caddy; disable unused surfaces (`next/og` Node `ImageResponse`, image optimizer via custom loader/pre-optimized images).
- **(ii) Per-customer code copies**: every advisory must be applied N times; with this cadence and 30–300 sites, a 1–2 person team cannot meet a same-day SLA unless all copies are rebuilt automatically from one monorepo — at which point it's really (i) or (iii). Not recommended.
- **(iii) Static exports**: the Next.js runtime is only present at build time; public domains expose only static files + the forms API. React2Shell, proxy/middleware bypasses, image-optimizer AVIF RCE, `ImageResponse` RCE, RSC cache poisoning and DoS are not reachable on customer domains. Remaining exposure: (a) client-side JS bugs embedded in the built bundle (e.g., the May 2026 XSS classes — CSP-nonce XSS is per-request so mostly N/A to static) → handled by an automated rebuild of live versions; (b) the forms/cart API (own code — keep it framework-light); (c) the studio app (Next.js server, but can be restricted to agency IPs/SSO, reducing urgency); (d) Caddy/CDN.
- The "frozen design" vs "security fixes" tension is best solved by recording `engine_version` per published version and doing **explicit rebuild-and-diff** (e.g., Playwright screenshot comparison) when a patch affects client code, rather than silently re-rendering live sites.

### Gaps
- Did not fetch individual GHSA pages for May/July 2026 to determine which ones affect static exports or client bundles specifically.
- No official statement found explicitly saying "static exports are unaffected" by React2Shell; this is inferred from the vulnerability being in server-side RSC request processing and static export having no runtime server.

---

## 4. Custom domains with automatic SSL when self-hosting (Caddy on-demand TLS, Traefik, Cloudflare for SaaS, Coolify/Dokploy; apex vs www; DNS instructions; verification)

### Takeaway
For self-hosted custom domains at 30→300 sites, **Caddy on-demand TLS gated by an `ask` endpoint** is the simplest robust option (no per-domain config, clustered cert storage, LE+ZeroSSL failover). **Cloudflare for SaaS** is the best managed complement: 100 custom hostnames free on every plan (then $0.10/hostname/month), TLS terminated at Cloudflare's UAE PoPs, but apex (root-domain) support without CNAME flattening is Enterprise/add-on only. Traefik (and thus Coolify/Dokploy) has no on-demand TLS — each domain needs a router/config — fine for a few apps, awkward for hundreds of tenant domains.

### Cited Findings
**Caddy**
- On-Demand TLS "dynamically obtains a new certificate during the first TLS handshake that requires it"; first handshake delay "usually only a few seconds"; "must be both enabled and restricted to prevent abuse"; the `ask` endpoint should check whether the domain is legitimate (e.g., in your accounts DB); internal rate limit "10 attempts per ACME account per 10 seconds"; businesses use it for "tens of thousands of sites." — [Caddy Automatic HTTPS](https://caddyserver.com/docs/automatic-https)
- `ask` request has "a query string of `?domain=`"; return 2xx to allow, anything else cancels; custom permission modules possible; old `interval`/`burst` options "NOT recommended." `acme_dns` configures DNS challenge for all ACME transactions but needs a custom Caddy build with a DNS provider plugin. — [Caddy global options](https://caddyserver.com/docs/caddyfile/options)
- "Any Caddy instances that are configured to use the same storage will automatically share those resources and coordinate certificate management as a cluster"; default storage needs a writable, persistent `$HOME`; Caddy defaults to Let's Encrypt **and** ZeroSSL with automatic CA failover. — [Caddy Automatic HTTPS](https://caddyserver.com/docs/automatic-https)

**Traefik / Coolify / Dokploy**
- Traefik v3.7: certificates derived from router `Host()`/`HostSNI()` rules or `tls.domains`; **no on-demand certificate feature**; HTTP-01, TLS-ALPN-01, DNS-01 supported; stored in `acme.json`; open-source Traefik cannot run multiple instances with Let's Encrypt ("no way to ensure that the correct instance... receives the challenge request") — Traefik Enterprise recommended for distributed ACME. — [Traefik ACME reference](https://doc.traefik.io/traefik/reference/install-configuration/tls/certificate-resolvers/acme/)
- Coolify uses Traefik with HTTP challenge by default; wildcard certs need DNS challenge configuration; custom domains can be added by dropping dynamic `.yml` files that Traefik hot-reloads (HTTP challenge per domain); Coolify currently rejects wildcard application domains (open feature request). — [Coolify wildcard certs docs](https://coolify.io/docs/knowledge-base/proxy/traefik/wildcard-certs); [Coolify issue #11684](https://github.com/coollabsio/coolify/issues/11684); [Eventuallymaking: custom domains with Coolify+Traefik](https://eventuallymaking.io/p/managing-custom-domains-and-dynamic-ssl-with-coolify-and-traefik)
- Dokploy: per-domain Traefik file-provider config for Applications (hot reload, no redeploy), Let's Encrypt resolver; Docker Compose domains use labels and need redeploy; docs don't describe wildcard support or domain quotas. — [Dokploy domains docs](https://docs.dokploy.com/docs/core/domains)

**Cloudflare for SaaS**
- Free, Pro, Business and Enterprise all include **100 custom hostnames**; additional **$0.10/hostname/month**; max 50,000 on Free/Pro/Business; wildcard custom hostnames, custom certificates, mTLS: Enterprise only; **Apex proxying/BYOIP: Enterprise "paid add-on"**; custom origin: all plans. — [Cloudflare for SaaS plans](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/plans/)
- Apex problem: "most DNS providers do not allow `CNAME` records at the zone's root"; apex proxying gives static IPs so customers can use an `A` record; "Only certain customers have access"; alternative: CNAME flattening. — [Cloudflare apex proxying](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/advanced-settings/apex-proxying/)
- Setup: proxied fallback origin; optional CNAME target like `customers.saasprovider.com`; create custom hostname via dashboard/API; customer creates `CNAME` to your target; certificate validation via HTTP (after DNS cutover), TXT (pre-cutover) or Delegated DCV; hostname **pre-validation** via TXT avoids downtime; per-hostname custom origin servers; ready when `status` and `ssl.status` are `active`. — [Cloudflare for SaaS getting started](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/getting-started/)

**Let's Encrypt limits (updated Aug 5, 2026)**
- 300 new orders per account per 3 h; 50 certificates per registered domain per 7 days; 5 duplicate certs per identical identifier set per 7 days; **5 authorization failures per identifier per account per hour**; 10 accounts per IP per 3 h; ARI renewals exempt from all limits. — [Let's Encrypt rate limits](https://letsencrypt.org/docs/rate-limits/)

### Inferences
- **Recommended self-hosted flow (Caddy):**
  1. Studio: customer domain added → show DNS instructions: `www CNAME sites.agency.ae` and apex `A <static edge IP>` (+ `AAAA`), plus ownership TXT `_agency-verify.clientbusiness.ae = <token>`.
  2. Background job polls DNS; marks `verified` only when TXT matches **and** A/CNAME resolve to the edge — this avoids burning LE's 5-failures/hour/identifier limit.
  3. Caddy `on_demand_tls { ask http://localhost:9000/caddy/ask }` → endpoint returns 200 only for verified, active hostnames (live or scheduled-to-go-live), else 404.
  4. Warm the cert by hitting `https://clientbusiness.ae` once from the job; Caddy redirects the non-canonical host (apex↔www) per site setting; canonical/hreflang in HTML use the canonical host.
  5. Each customer domain is its own registered domain, so the 50-certs/registered-domain/week limit doesn't bind; 300 orders/3 h per account is ample for <300 sites.
- **Apex vs www:** with self-hosted Caddy the apex is easy (A record to a stable IP — use a floating/reserved IP so you can move servers). With Cloudflare for SaaS (non-Enterprise), apex requires the customer's DNS to support CNAME flattening/ALIAS or the customer moving DNS to Cloudflare; otherwise redirect apex→www at the registrar and make `www` canonical.
- **Hostname counting for Cloudflare for SaaS:** apex and `www` are separate custom hostnames, so 300 sites × 2 = 600 hostnames → (600−100)×$0.10 ≈ $50/month; <30 sites fits the free 100.
- **Portability design:** point customers at a CNAME target you control (`sites.agency.ae`); if you later leave Cloudflare, repoint that record to your Caddy edge (DNS-only) and Caddy on-demand TLS takes over without customers changing DNS (apex A records are the exception).
- **Coolify/Dokploy**: good for deploying the studio, API, Postgres, builder worker as containers with git-push deploys, but use Caddy (or Cloudflare for SaaS) — not the PaaS's Traefik — as the tenant-domain router.

### Gaps
- Did not verify which UAE `.ae` registrars/DNS hosts (e.g., Etisalat/du/AEserver resellers) support ALIAS/ANAME/CNAME flattening at the apex.
- Did not verify whether Coolify or Dokploy expose a stable API for programmatically adding hundreds of domains.

---

## 5. Demo links (wildcard subdomain + wildcard cert via DNS-01, noindex, expiry, password/token)

### Takeaway
Use a wildcard DNS record and a wildcard certificate (`*.demo.agency.ae`, DNS-01 via a Caddy DNS-provider plugin) so each demo needs no new cert; enforce `X-Robots-Tag: noindex, nofollow` on every demo response (don't rely on robots.txt), and enforce expiry + optional password/token at the edge by looking up the demo record on each request.

### Cited Findings
- "Let's Encrypt requires the DNS challenge to obtain wildcard certificates." — [Caddy Automatic HTTPS](https://caddyserver.com/docs/automatic-https)
- Caddy's `acme_dns` global option configures a DNS provider for ACME but requires a custom Caddy build with the provider plugin. — [Caddy global options](https://caddyserver.com/docs/caddyfile/options)
- Wildcard TLS requires ACME DNS-01; HTTP-01/TLS-ALPN-01 cannot issue wildcards (Coolify/Traefik docs). — [Coolify wildcard certs](https://coolify.io/docs/knowledge-base/proxy/traefik/wildcard-certs)
- Let's Encrypt allows 50 certificates per registered domain per 7 days (global across accounts). — [Let's Encrypt rate limits](https://letsencrypt.org/docs/rate-limits/)
- `X-Robots-Tag: noindex` as an HTTP header supports any robots meta rule and works for non-HTML (images/PDFs); "If a page is disallowed from crawling through the robots.txt file, then any information about indexing or serving rules will not be found and will therefore be ignored." — [Google Search Central: robots meta / X-Robots-Tag](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag)
- Cloudflare for SaaS wildcard custom hostnames are Enterprise-only (relevant only if demos were run as customer hostnames rather than on the agency's own zone). — [Cloudflare for SaaS plans](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/plans/)

### Inferences
- Per-demo subdomain certificates under `agency.ae` would hit the 50-certs/week limit at scale and slow first loads; a single wildcard cert avoids both. Note a wildcard covers only one label (`client.demo.agency.ae`, not `a.b.demo.agency.ae`).
- Consider a **separate registrable domain for demos** (e.g., `agency-preview.ae`) so demo content can never share cookies/reputation with the agency's main domain and rate limits are isolated.
- Edge logic (Caddy → small auth/lookup service via `forward_auth`, or a route in the studio app): look up `demo_links(slug, site_version_id, expires_at, password_hash|token, revoked)`; if expired/revoked → `410 Gone` page; if password set → signed short-lived cookie after form/token (`?t=<signed token>` sets cookie then redirects to clean URL); always add `X-Robots-Tag: noindex, nofollow, noarchive` and `<meta name="robots" content="noindex">`, don't `Disallow` in robots.txt (so the noindex is seen); omit sitemap; set canonical to the demo URL itself (never the future production domain) to avoid leaking signals.
- Demo builds should be the same immutable static artefact type as production (built from the draft snapshot) with a build-time flag that (a) sets the forms endpoint to `mode=test` so submissions go to the agency test inbox/sandbox and (b) injects the noindex meta — so "what the customer approved" is byte-for-byte promotable to production (only hostname-dependent values like canonical/hreflang absolute URLs require a re-render; design these to be relative or injected at the edge if byte-identical promotion is desired).

### Gaps
- Did not verify current availability/maintenance status of specific Caddy DNS plugins (e.g., caddy-dns/cloudflare) as of Sept 2026.

---

## 6. Hosting providers for UAE/Middle East latency and cost; recommended small-team setup; backups

### Takeaway
No budget-VPS provider (Hetzner, DigitalOcean) has a Middle East region; EU origins are ~130 ms RTT from Dubai. The pragmatic setup is **a low-cost EU (or UAE hyperscaler) origin + Cloudflare's UAE PoPs (Dubai, Fujairah) caching the static sites**, which makes origin location mostly irrelevant for page loads. UAE-resident origins exist (AWS me-central-1, Azure UAE North/Central, Oracle Dubai/Abu Dhabi) but cost several times more and — as the March 2026 drone strikes on AWS me-central-1 showed — carry regional concentration risk; keep cross-region backups. For <30 sites, a Hetzner + Cloudflare + R2 stack runs roughly €15–30/month.

### Cited Findings
**Regions & latency**
- Hetzner Cloud locations: Falkenstein, Nuremberg, Helsinki (EU), Ashburn VA, Hillsboro OR, Singapore — no Middle East (docs page shows "last updated Nov 3, 2021" [pre-2025 timestamp], but no ME location found in 2026 searches either). — [Hetzner locations](https://docs.hetzner.com/cloud/general/locations/)
- Dubai ↔ Frankfurt ping: avg ~132.8 ms (min 131.5, max 161.5) on 2026-09-29; historical ~117–196 ms. — [WonderNetwork Dubai→Frankfurt](https://wondernetwork.com/pings/Dubai/Frankfurt)
- DigitalOcean: 16 datacenters in 13 regions (as of Sept 24, 2026) across North America, Europe (AMS3, LON1, FRA1) and Asia-Pacific (SGP1, BLR1…) — no Middle East region (from search summary of DO docs). — [DigitalOcean regional availability](https://docs.digitalocean.com/platform/regional-availability/)
- AWS me-central-1 (UAE) has 3 AZs; only ~23% of EC2 instance types available there; Lightsail is not offered in me-central-1 per AWS docs/re:Post (AWS added 3 Lightsail regions in June 2026 — I could not confirm whether UAE was among them). — [CloudPrice me-central-1](https://cloudprice.net/aws/region/me-central-1); [Lightsail regions docs](https://docs.aws.amazon.com/lightsail/latest/userguide/understanding-regions-and-availability-zones-in-amazon-lightsail.html); [AWS re:Post](https://repost.aws/questions/QUKyddIC3JQ5qhoJ7ZWwejJw/is-lightsail-coming-to-uae); [AWS What's New, June 2026](https://aws.amazon.com/about-aws/whats-new/2026/06/amazon-lightsail-aws-regions/)
- Azure has UAE North (Dubai) and UAE Central (Abu Dhabi). — [Microsoft Learn: Oracle Database@Azure regions](https://learn.microsoft.com/en-us/azure/oracle/oracle-db/oracle-database-regions)
- Oracle Cloud has Dubai (opened 2020) and Abu Dhabi regions. — [Oracle Abu Dhabi region](https://www.oracle.com/middleeast/cloud/cloud-regions/abu-dhabi/); [CIO: Oracle opens Dubai region](https://www.cio.com/article/194076/oracle-opens-dubai-cloud-region-abu-dhabi-to-follow.html) [pre-2025]
- Google Cloud runs regions in Doha (Qatar) and Dammam (KSA), none in UAE (secondary source). — [Makitsol ME cloud overview (2025)](https://makitsol.com/middle-east-cloud-providers-for-ksa-uae-qatar-cios/)
- Cloudflare has 2 UAE data centers (Dubai, Fujairah) and ~17 Middle East locations; opened a Dubai office. — [GetDeploying: UAE datacenters](https://getdeploying.com/datacenters-in-united-arab-emirates); [Cloudflare network](https://www.cloudflare.com/network/); [Cloudflare ME expansion press release, 2024](https://www.cloudflare.com/press-releases/2024/cloudflare-expands-presence-and-team-in-middle-east/) [pre-2025]

**AWS UAE incident (2026)**
- Beginning ~4:30 AM PST March 1, 2026, drone strikes hit AWS UAE facilities (mec1-az2 first) amid the Iran conflict; power cut by fire services; two facilities directly struck; at peak 109 services affected in ME-CENTRAL-1 (25 disrupted, 34 degraded, 50 impacted); Careem, Alaan, Hubpay reported disruption. — [CybersecurityNews](https://cybersecuritynews.com/aws-middle-east-services-disrupted/); [Tom's Hardware](https://www.tomshardware.com/networking/drones-attack-several-aws-middle-east-region-data-centers-amid-iran-war-leading-to-outages-service-health-been-disrupted-after-power-cut-due-to-fire-risk); [Computing](https://www.computing.co.uk/news/2026/two-aws-middle-east-availability-zones-down-after-datacentre-impacted-by-objects)
- A backup vendor's analysis says 2 of 3 AZs were struck, the third became overloaded, the outage lasted ~17 h, and orgs with cross-region DR recovered in minutes; CBUAE-regulated entities "cannot simply failover to AWS in Europe or the US." (Vendor blog — treat durations cautiously.) — [N2W Software](https://n2ws.com/blog/uae-aws-outage)

**Pricing**
- Hetzner price adjustments on Apr 1 and Jun 15, 2026 (new orders/rescales; existing instances protected): CX23 €5.49, CX33 €8.49, CAX11 €5.99, CAX21 €10.49, CPX22 €19.49, CPX32 €35.49 per month (DE/FI, excl. VAT). — [Hetzner price adjustment docs](https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/); [Northflank analysis](https://northflank.com/blog/hetzner-cloud-server-price-increases)
- CX23 = 2 vCPU / 4 GB (per third-party summary). — [Hetzner price increase analysis](https://agent.mue.app/news/hetzner-cloud-price-increase-june-2026)
- Cloudflare R2: $0.015/GB-month standard ($0.01 IA); Class A $4.50/M, Class B $0.36/M; free tier 10 GB-month, 1M Class A, 10M Class B per month; **egress free**. — [R2 pricing](https://developers.cloudflare.com/r2/pricing/)
- Cloudflare for SaaS: first 100 custom hostnames free on all plans, $0.10/hostname/month after. — [Cloudflare for SaaS plans](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/plans/)
- Azure Standard_B2s (2 vCPU/4 GB) ≈ $30.37/month on-demand in East US (UAE North price not found). — [CloudPrice Standard_B2s](https://cloudprice.net/vm/Standard_B2s)
- AWS t4g.small (2 vCPU/2 GiB) on-demand ≈ $0.017/h baseline (region not specified; me-central-1 price not retrieved). — [Vantage t4g.small](https://instances.vantage.sh/aws/ec2/t4g.small)

**Data protection (UAE)**
- UAE PDPL = Federal Decree-Law No. 45 of 2021, in force Jan 2, 2022; extraterritorial; no universal data-localization requirement, but cross-border transfers need an adequacy determination or approved safeguards; hosting providers are processors requiring written agreements (law-firm/vendor secondary sources; not legal advice). — [Multilaw UAE guide](https://www.multilaw.com/Multilaw/Multilaw/Data_Protection_Laws_Guide/DataProtection_Guide_United_Arab_Emirates.aspx); [InCountry](https://incountry.com/blog/middle-eastern-data-residency-and-compliance-details/); [AEserver (hosting vendor, biased)](https://www.aeserver.com/uae-data-law/)

### Inferences
- **Latency math:** static HTML/assets cached at Cloudflare Dubai/Fujairah → UAE users get single-digit-to-low-tens ms RTT regardless of origin; only cache misses, form POSTs and the studio travel ~130 ms to an EU origin — acceptable. Without a CDN, EU-origin TLS handshake + HTML on first visit would cost several RTTs (~400–600 ms extra).
- **Cloudflare vs Caddy-only interplay:** Caddy on-demand TLS at an EU origin gives no UAE edge caching; to get Cloudflare's UAE PoPs in front of *customer* domains you need Cloudflare for SaaS (custom hostnames on the agency zone). Suggested: Cloudflare for SaaS as primary edge (free ≤100 hostnames), Caddy on-demand TLS at origin as the portable fallback path.
- **Recommended stack for <30 sites (monthly, approx.):**
  - Hetzner CX33 (€8.49) — studio (Next.js), forms/cart API, builder worker, Postgres (Docker, possibly via Coolify/Dokploy).
  - Hetzner CX23 (€5.49) — static edge (Caddy serving versions from local disk synced from object storage, or proxying to R2/MinIO); optional, can co-locate at first.
  - Cloudflare Free plan + Cloudflare for SaaS (≤100 hostnames: $0); R2 for site versions/media/backups (likely within 10 GB free tier; a few $ at most).
  - Backups: off-provider copies (R2 plus Hetzner Storage Box or Backblaze B2) — prices not verified.
  - **Total ≈ €15–30/month** (+ domain, transactional email). At ~300 sites: add Cloudflare hostnames (~$50/mo if apex+www both proxied), maybe CX33→larger for builds, R2 storage (hundreds of versions × few MB — still small) → roughly €60–120/month (estimate).
  - **UAE-resident variant** (if a customer contract requires in-country data, e.g., form submissions): run the forms API + Postgres in Azure UAE North or AWS me-central-1 (≈$30–60+/month for a small VM + managed-disk/snapshot costs, likely higher than US prices), keep static sites on Cloudflare; given March 2026, keep encrypted backups in a second jurisdiction where legally allowed.
- **Postgres backups (recommended practice, not researched in depth):** nightly `pg_dump` + continuous WAL archiving (pgBackRest or WAL-G) to S3-compatible storage (R2/MinIO) with retention (e.g., 7 daily/4 weekly/12 monthly) and monthly restore tests; object storage: write-once version folders + bucket versioning/lifecycle + a periodic `rclone sync` copy to a second provider.

### Gaps
- No verified me-central-1 or UAE North on-demand prices for small VMs (pricing pages require interactive region selection).
- Did not find UAE-local budget VPS providers with credible 2026 pricing/SLA data.
- Hetzner Object Storage and Storage Box 2026 prices not retrieved.
- PDPL executive regulations status (and any sector rules beyond CBUAE) not verified from primary UAE Data Office sources.

---

## 7. Immutable versioning & rollback mechanics (atomic pointer switch, cache purge) for each rendering option

### Takeaway
Make every publish a **write-once version** (DB row with JSON snapshot + `engine_version`, and for static options a write-once storage prefix), and make "live" just a **pointer** (`sites.live_version_id`) resolved per hostname at the edge. Rollback = flip the pointer in one transaction + purge by hostname/tag; include the version id in cache keys/paths so old versions stay warm and no stale mixing occurs. Static per-version folders give the cleanest semantics; ISR needs version-keyed routes to avoid stale-while-revalidate surprises.

### Cited Findings
- Hashed static assets are `public, max-age=31536000, immutable`; `deploymentId` adds `?dpl=` to assets and forces a hard navigation on version mismatch; `generateBuildId` must be consistent across containers (ignored when `deploymentId` set). — [Next.js self-hosting guide](https://nextjs.org/docs/app/guides/self-hosting)
- `revalidateTag(tag, 'max')` serves cached data immediately and revalidates in the background (SWR); `updateTag()` (read-your-writes) is Server-Actions-only. — [Next.js 16 blog](https://nextjs.org/blog/next-16)
- Multi-instance tag invalidation requires `refreshTags()` in the cache handler. — [Next.js self-hosting guide](https://nextjs.org/docs/app/guides/self-hosting)
- Cloudflare purge by URL, **hostname, tag, prefix** and everything is available on **all plans**; Free plan rate limit for hostname/tag/prefix/everything purges is 5 requests/minute (bucket 25), Pro 5/s; up to 100 operations per request. — [Cloudflare purge cache docs](https://developers.cloudflare.com/cache/how-to/purge-cache/)
- Cloudflare for SaaS supports per-hostname custom origin servers. — [Cloudflare for SaaS getting started](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/getting-started/)
- R2: zero egress, Class A (writes/lists) $4.50/M, Class B (reads) $0.36/M. — [R2 pricing](https://developers.cloudflare.com/r2/pricing/)
- Static export can be served by any static server using `try_files` rules. — [Next.js static exports guide](https://nextjs.org/docs/app/guides/static-exports)

### Inferences
**Data model (all options)**
- `site_versions(id ULID, site_id, created_at, created_by, kind: draft|demo|production|security_rebuild, content_json (immutable), theme_json, modules_json, engine_version, renderer_commit, build_status, storage_prefix, checksum)`; `sites(live_version_id, previous_version_id)`; `domains(hostname, site_id, status, canonical_host)`; `publish_events` audit log. Enforce immutability with DB permissions/trigger (no UPDATE on content columns).

**(a) Multi-tenant ISR**
- Proxy resolves `host → site → live_version_id` (uncached or very short TTL lookup in Postgres/Redis) and rewrites to `/_v/{versionId}/{locale}/{path}`; pages are ISR'd per version path with `revalidate = false` (versions never change) → rollback = pointer flip only, old version's cache is still warm; no `revalidateTag` race. CDN in front must either not cache the host-level HTML long or be purged by hostname on publish/rollback.
- Frozen guarantee still weak: rendering old JSON with *new* engine code. Mitigate with versioned section components (`Hero@v1`, `Hero@v2`), JSON schema migrations, and visual regression before each engine deploy.

**(b) Static export per version**
- Build → upload to `sites/{siteId}/{versionId}/…` (never overwritten; hashed assets inside the version folder so old open tabs keep working) → mark `build_status=ready` → **atomic switch**: `UPDATE sites SET live_version_id=… , previous_version_id=…` in one transaction → edge cache purge by hostname (Cloudflare) or no purge needed if edge resolves pointer per request and HTML is served with short `s-maxage` + `stale-while-revalidate`.
- Edge pointer resolution options: (1) Caddy + tiny lookup service (or Caddy `map` regenerated on publish) → `root /srv/sites/{siteId}/{versionId}`; (2) local-disk symlink `current → {versionId}` swapped atomically (`ln -s new tmp && mv -T tmp current`); (3) Cloudflare Worker reading KV/R2 manifest (more Cloudflare lock-in). Option (1)/(2) keeps it self-hosted.
- Rollback = set pointer to `previous_version_id` (or any older ready version) + purge hostname; one click, sub-second, byte-identical to what was live before.
- Security rebuilds: create `kind=security_rebuild` versions from the same content JSON with the patched engine; screenshot-diff vs current live; auto-promote below threshold; previous version remains one click away.

**(c) Hybrid**
- Same as (b) for production and demo links; studio draft preview renders dynamically from the draft JSON (no immutability needed); "Approve" promotes the exact demo version id (or rebuilds it for the production hostname if absolute URLs differ) → pointer switch.

**Cache purge budget:** at <300 sites with occasional publishes, Cloudflare Free's 5 hostname-purges/minute is sufficient; batch purges (≤100 ops/request) during mass security rebuilds, or upgrade to Pro (5/s).

### Gaps
- No primary-source reference architecture found specifically for "static per-version folders + hostname pointer" with Caddy; the design above is synthesized from component docs.
- Did not verify Hetzner Object Storage/MinIO features (object lock, versioning) for enforcing write-once version folders.
