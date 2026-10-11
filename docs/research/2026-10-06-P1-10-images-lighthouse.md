# Image variants (sharp) and Lighthouse in CI for the site renderer (P1-10)

Date: 2026-10-06 · Installed versions (repo): next 16.3.7, react and react-dom 19.3.0, @types/react 19.3.0, @playwright/test 1.63.0, pnpm 12.6.0, Node 24.21.0. Researched but **not installed in the repo**: sharp 0.35.5, lighthouse 13.5.0; also examined @lhci/cli 0.15.1 and unlighthouse 0.19.1. `pnpm-lock.yaml` already contains sharp **0.35.4** (through miniflare, so wrangler) and sharp **0.35.5** (through `next@16.3.7`, which declares `optionalDependencies: sharp ^0.35.4`), so the sharp binaries are already installed in every checkout.

Source tags: **[NPM]** `npm view` and tarballs unpacked in the researcher's scratch area (outside the repo). **[SD]** sharp docs at tag v0.35.5 (`docs/src/content/docs/*.md` on GitHub, the source of sharp.pixelplumbing.com). **[GH]** GitHub API. **[CIU]** caniuse-lite 1.0.30001814 (published 2026-09-30) through browserslist 4.29.3. **[LAB]** experiments by the researcher in scratch projects (Intel i7-1068NG7, 4 cores / 8 threads, macOS, Node 24.21.0, `darwin-x64` binaries, Chromium 153.0.8010.12 from `playwright install` for Playwright 1.63.0). **[REPO]** files in this worktree. Numbers marked [LAB] are from one laptop and three sample photos; treat them as relative, not absolute. Full URLs are under Sources.

## Summary (what to do)

- **sharp: pin `0.35.5` exactly in the catalog, add no `allowBuilds` entry, and use it only from a Node script that runs before `next build`.** sharp removed its `install` script in 0.35.0 (binaries come as optional `@img/sharp-*` packages), so pnpm 12 needs no allowance. Do not pin lower: 0.34.x fails `pnpm install` with `ERR_PNPM_IGNORED_BUILDS`, and everything below 0.35.5 has a published high-severity advisory (librsvg, libheif, libvips). Never import sharp from a component or page. The libvips binaries are LGPL-3.0-or-later and are already in the tree (via Next); record that as accepted.
- **Variant spec `v1`: AVIF (quality 60, effort 3, default 4:4:4) plus mozjpeg JPEG (quality 80) as the `<img>` fallback, at widths 480 / 768 / 1080 / 1440 / 1920, never upscaled (the source's own width is the top rung when smaller).** Effort 3 is the knee: effort 4 costs about 3.4x the time and effort 6 about 10-16x, for no size gain and about 1 point of SSIMULACRA2. In a three-photo test AVIF q60 was 13-19% smaller than mozjpeg and 26-29% smaller than WebP at matched SSIMULACRA2, and **mozjpeg was no larger than WebP at matched quality**, so WebP adds files, not savings. Plan §18.2 and §24 say "WebP/AVIF"; dropping WebP is a plan change for the user to approve (D1). A JPEG fallback is needed: 2.9% of UAE visitors lack AVIF and 1.8% lack WebP [CIU]. Images with real transparency (logos) need an alpha-capable fallback (WebP or PNG); JPEG turns transparency black.
- **Every `sharp()` call: `.autoOrient()` first, strip all metadata (the default), allow-list the format from `metadata()` (never the extension), `limitInputPixels` about 100 MP, keep `failOn: "warning"`, reject `pages > 1`, add `.timeout()`, and call `sharp.block`/`unblock` so only JPEG, PNG, WebP and AVIF decoders are reachable.** Without `autoOrient`, sharp strips the orientation tag and leaves phone photos sideways. Do not trust `photos.width`/`height` (client-supplied, nullable); measure with `metadata().autoOrient`. Pin `sharp.concurrency(2)`: AVIF bytes change with the thread count, and the glibc default (1 on CI, all cores on a laptop) differs.
- **Cache: key = sha256 of the original bytes (the pipeline hashes them itself) + spec version; write-once directory; focal point is not in the key.** Layout and the P1-11 hand-off are under Recommended approach. Output files go under a content-hashed path; the router today marks only `_next/static/` immutable, so either add `_img/` to `browserCacheControl` in `apps/router/src/headers.ts` (its comment already expects P1-10 to do this) or accept `max-age=3600`.
- **Open Graph image: crop manually with `extract` using the CSS `object-position` formula (offset = focal × (source − crop)), resize to 1200×630, output JPEG at quality 75-80 and keep it under about 300 KB.** Do not use AVIF or WebP for og:image (Facebook, LinkedIn and WhatsApp do not document them; X lists WebP from a secondary source). sharp's `position` option takes only named positions and the `entropy`/`attention` strategies, not percentages.
- **`<picture>`: wrap the existing `<img>` as is. No CSS fix is needed.** In Chromium 153 an `<img class="size-full object-cover">` inside a default (`inline`) `<picture>` laid out identically to the bare `<img>` in five layouts, and the accessibility tree was identical; `display: contents` also works but is unnecessary. Extend `ResolvedImage` with `sources: { type; srcSet }[]`. Priority image: `fetchPriority="high"`, no `loading="lazy"`. React 19.3 does **not** auto-preload an eager `<img>` that sits inside `<picture>` (it does for a bare `<img>`).
- **Lighthouse: use plain `lighthouse@13.5.0` in a small script (~80 lines), not `@lhci/cli` and not unlighthouse.** Reasons: current (released 2026-09-18, monthly cadence), `npm audit` clean, runs the repo's own static server and Playwright's Chromium; LHCI 0.15.1 is 16 months old, pins Lighthouse 12.6.1 and has 17 audit advisories (11 high) in its dev tree; unlighthouse is 563 MB with 21 advisories and a 1.0 beta in flight. **Serve the export brotli-compressed** (the repo's `static-server.ts` sends no `Content-Encoding`; the current fixture scored 81 / 72 uncompressed against 94 / 86 compressed for `/en/` / `/ar/`), run **5 runs and take the median per category**, and run the job alone on its runner. The Performance ≥ 90 target is not met by the current fixture's `/ar/` (median 86; the CLS of 0.16 is the main cost, with about 450 KB of JavaScript and an Arabic font download on top), so P1-10 must fix those.

## Verified facts

### A1. sharp: version, licence, maintenance, install

- Fact: `sharp` `latest` is **0.35.5**, licence Apache-2.0, `engines.node >=20.9.0`, published 2026-09-27. Releases: 0.35.0 (2026-06-10), 0.35.1 (06-11), 0.35.2 (06-19), 0.35.3 (07-01), 0.35.4 (08-26), 0.35.5 (09-27). The repo was last pushed 2026-10-04, is not archived, has 117 open issues and about 32.7 k stars; `package.json` author is Lovell Fuller (one main maintainer, funded through Open Collective: a bus-factor risk, mitigated by Next.js depending on sharp). Source: [NPM] `npm view sharp time`, [GH] `gh api repos/lovell/sharp`.
- Fact: **0.35.0 removed the `install` script** ("Breaking: Remove `install` script. If prebuilt platform-specific binaries are unavailable, use WebAssembly or build from source manually"). `scripts` of 0.35.0 and 0.35.5 contain no `install`, `preinstall` or `postinstall` (only `build`, which is run by hand to compile from source). 0.34.5 had `install: node install/check.js || npm run build`; 0.33.5 had `install: node install/check`. Source: [SD] `changelog/v0.35.0.md`, [NPM] `npm view sharp@<v> scripts`.
- Fact: binaries are **optional dependencies**, chosen by `os`/`cpu`/`libc`: `@img/sharp-<platform>` (Apache-2.0, 0.3-0.5 MB, no scripts) and `@img/sharp-libvips-<platform>` (**LGPL-3.0-or-later**, 18-19 MB unpacked, no scripts). Linux x64 needs glibc ≥ 2.28 (or musl ≥ 1.2.5) and a CPU with SSE4.2; Node-API v9 (Node ≥ 20.9). Source: [NPM] `npm view @img/sharp-linux-x64 @img/sharp-libvips-linux-x64`, [SD] `install.md` ("Please ensure your package manager is configured to install optional dependencies"). `pnpm-lock.yaml` already lists every platform package with its `os`/`cpu`/`libc`, so `pnpm install --frozen-lockfile` on `ubuntu-24.04` (x64, glibc) fetches `@img/sharp-linux-x64@0.35.5` and `@img/sharp-libvips-linux-x64@1.3.4` [REPO] `pnpm-lock.yaml` lines 1425-1545.
- Fact: with pnpm 12.6.0 and a workspace whose `allowBuilds` lists only `esbuild`, `pnpm install` of `sharp@0.35.5` finishes without an ignored-builds error, installs only `@img/sharp-darwin-x64` and `@img/sharp-libvips-darwin-x64`, and sharp loads (libvips 8.18.7) and encodes AVIF. The same project with `sharp@0.34.5` fails with `ERR_PNPM_IGNORED_BUILDS: Ignored build scripts: sharp@0.34.5` (sharp still loads, because the binaries come from optional dependencies, so the denied script only skipped a check). **If the script is denied, 0.34 errors at install; 0.35 has nothing to deny.** Source: [LAB] (`pnpm-workspace.yaml` copied from the repo policy).
- Fact: **Node 24.21.0 works** (all experiments below). Linux was not run (no Docker, no Linux host); the Linux x64 binaries are the same sharp release.
- Fact: `lighthouse@13.5.0` installs with pnpm 12.6.0 under the same deny-by-default policy (112 packages, no ignored builds), `pnpm audit` reports "No known vulnerabilities found", and its licence mix is MIT 66, Apache-2.0 21, ISC 5, BSD-3-Clause 5, BSD-2-Clause 1, 0BSD 1, MIT-or-CC0 1 and **MPL-2.0 1 (`axe-core`)**. Source: [LAB] `pnpm install`, `pnpm audit`, `pnpm licenses list --json`.
- Fact: **licences of the bundled libraries** (from the installed `@img/sharp-libvips-darwin-x64/README.md`): libvips, libheif, librsvg, glib, pango, fribidi, libexif LGPLv3; cairo MPL-1.1; aom BSD-2-Clause plus the AOMedia Patent License 1.0; libwebp BSD; mozjpeg zlib/IJG/BSD-3-Clause; the README states LGPLv3 is used "via the 'any later version' clause of the LGPLv2 or LGPLv2.1". The sharp-libvips README adds that the shared libraries' licences "are compatible with the Apache 2.0 Licence". Source: [NPM] tarball README, `https://github.com/lovell/sharp-libvips`.
- Fact: **what LGPL asks of us.** The copyleft duties attach to distributing the library. Here the binaries exist only on CI runners and laptops, fetched from npm into `node_modules` as separate shared libraries; only the generated images are shipped (to R2 and customers), and they are not derived from the library's code. `@img/sharp-libvips-darwin-x64` (LGPL-3.0-or-later) is already installed through Next's image optimiser, as the P1-03 note records. Making sharp a direct dependency changes nothing that is installed. Not legal advice; the user records the exception (D3). Source: [REPO] `docs/research/2026-10-04-P1-03-a11y-testing.md` ("MPL-2.0 is already in the tree" paragraph), [NPM] README above.
- Fact: **security advisories** for sharp (all `high`): GHSA-wq5f-xc86-pv6w (librsvg, use after free, fixed in **0.35.5**, published 2026-09-30, CVSS v4 8.9; the text says it can lead to "possible remote code execution (RCE) on glibc-based Linux" under runtime conditions; workaround `sharp.block({ operation: ["VipsForeignLoadSvg"] })`); GHSA-rgj7-g3m4-5g8c (libheif, heap overflow, fixed in **0.35.4**, 2026-08-27, CVSS v4 8.9; affects AVIF decoding; workaround block `VipsForeignLoadHeif`); GHSA-f88m-g3jw-g9cj (libvips GIF/TIFF/VIPS loaders, fixed in 0.35.0, 2026-07-17, CVSS v4 8.4). Both newer texts say to run a `node` binary compiled as a PIE, and warn that the "official" Node.js binaries are not. 0.35.5 has no open advisory and `npm audit` is clean. Source: [GH] `gh api repos/lovell/sharp/security-advisories`, [LAB] `npm audit`.
- Fact: the lockfile's other copy, **sharp 0.35.4 under miniflare 5.20260926.0-alpha** (wrangler dev tooling for Workers images), is below the librsvg fix. It is dev-only Workers tooling and outside P1-10; list it as a follow-up (a pnpm override to 0.35.5). Source: [REPO] `pnpm-lock.yaml` lines 8638 and 8705.

### A2. Encoding settings and cost

- Fact: defaults. AVIF: quality 50, effort 4 (0 fastest to 9), `chromaSubsampling` 4:4:4, bitdepth 8, `tune` auto. WebP: quality 80, effort 4 (0-6), `smartSubsample` false. JPEG: quality 80, 4:2:0, mozjpeg off, progressive off (mozjpeg's `optimiseScans` forces progressive). Source: [SD] `api-output.md`.
- Fact: **0.35.0 changed AVIF tuning** ("Lossy AVIF output is now tuned using SSIMULACRA2-based `iq` quality metrics"; new `tune` option). `tune: "auto"` produced byte-identical files to `"iq"`; `ssim` and `psnr` produced files 30-40% larger at the same quality number. Quality advice written for sharp ≤ 0.34 (for example "AVIF 50") does not transfer. Source: [SD] `changelog/v0.35.0.md`, [LAB].
- Fact: **quality and effort measurements** (average of 3 photos, 4000×3000 originals from picsum.photos, resized to the width shown, `autoOrient`, SSIMULACRA2 against a lossless resize of the same photo through a 2022 WebAssembly port, `calc-s2-rust` 1.0.3, a second metric (`ssim.js` MS-SSIM) agreed on the ordering; higher score is better, about 70 is "high quality"). Source: [LAB].

  | Width | Format and settings        | Size (KB)           | SSIMULACRA2               | Encode time (ms, 8 threads) |
  | ----- | -------------------------- | ------------------- | ------------------------- | --------------------------- |
  | 480   | AVIF q60 effort 3          | 27.1                | 75.9                      | 386                         |
  | 480   | WebP q80 effort 4          | 39.0                | 77.6                      | 265                         |
  | 480   | mozjpeg q80 (4:2:0)        | 35.9                | 77.4                      | 323                         |
  | 1080  | AVIF q50 / q55 / q60 / q65 | 79 / 96 / 119 / 137 | 64.1 / 69.1 / 74.3 / 77.3 | about 300                   |
  | 1080  | WebP q75 / q80 / q85       | 141 / 171 / 209     | 70.1 / 75.6 / 80.4        | about 230                   |
  | 1080  | mozjpeg q75 / q80 / q85    | 134 / 158 / 188     | 72.5 / 76.1 / 79.4        | about 250                   |
  | 1080  | libjpeg q80 (no mozjpeg)   | 195                 | 78.4                      | 125                         |
  | 1920  | AVIF q60 effort 3          | 361                 | 72.4                      | 1496                        |
  | 1920  | WebP q80 effort 4          | 538                 | 74.2                      | 727                         |
  | 1920  | mozjpeg q80 (4:2:0)        | 471                 | 75.0                      | 774                         |

  Read at matched score (interpolated): AVIF q60 is 13-19% smaller than mozjpeg and 26-29% smaller than WebP across the three widths; **mozjpeg is about 13% smaller than WebP** at 1080 px (mozjpeg q75: 134 KB at 72.5; WebP at 72.5 is about 154 KB). `smartSubsample` plus WebP effort 6 saved about 2%. 4:2:0 AVIF saved 3.5% bytes for 1.2 points of score (no gain on the curve). mozjpeg 4:4:4 grew 35% (213 KB at 1080).

- Fact: **AVIF effort**, quality 60, 1080 px (1920 px in brackets): effort 0: 126 KB, 175 ms (373 KB, 343 ms); effort 2: 124 KB, 226 ms (374 KB, 690 ms); **effort 3: 119 KB, 312 ms (361 KB, 1.5 s)**; effort 4: 122 KB, 1.07 s (365 KB, 5.0 s); effort 6: 122 KB, 3.1 s (366 KB, 23.6 s). Scores moved by 2.1 points at most from effort 0 to 6 (1.4-1.5 points from effort 3 to 6); effort 4 took 3.4x and effort 6 took 9.8x (1080 px) or 15.8x (1920 px) the time of effort 3. Source: [LAB].
- Fact: **cost per photo**, one 12 MP (4000×3000) original, 5-rung ladder (5.8 megapixels of output), AVIF effort 3 plus mozjpeg, ladder encoded one file after another: AVIF 4.6 s at `sharp.concurrency(1)`, 2.8 s at 2, 1.9 s at 4, 1.8 s at 8 (0.79, 0.48, 0.33, 0.30 s per output megapixel); mozjpeg ladder 1.2 s regardless (single-threaded, dominated by decoding the progressive original). Two photos processed in parallel at concurrency 2: 5.4 s total, peak RSS 659 MB. Output per photo: about 0.78 MB AVIF plus 1.0 MB JPEG (10 files). No published AVIF-per-megapixel figure was found in sharp's docs (its benchmark page covers JPEG/PNG/WebP-style tasks only). Source: [LAB], [SD] `performance.md`.
- Fact: GitHub standard runners (`ubuntu-latest`, `ubuntu-24.04`): **4 vCPU / 16 GB for public repositories, 2 vCPU / 8 GB for private**. Source: GitHub docs "GitHub-hosted runners" (reference page). Expect the concurrency-2 row on a private repository: about 4 s per 12 MP photo, so a 40-photo first build is under 3 minutes; later builds hit the R2 cache.
- Fact: **browser support**, [CIU] (caniuse-lite 1.0.30001814, data current to 2026-09-30), share of users on browsers that support the feature: AVIF **95.36% global, 97.10% UAE**; WebP 96.83% global, 98.23% UAE; `<picture>` 97.02% / 98.35%; `srcset` 97.02% / 98.35%; `loading=lazy` 96.22% / 98.05%. So 2.9% of UAE traffic cannot decode AVIF and 1.8% cannot decode WebP; the largest single entries lacking AVIF are Edge 120 (0.38%) and Edge 119 (0.37%), then Chrome 69 and iOS Safari 15.6 (about 0.14% each), followed by a long tail of old iOS Safari versions. A `<source type="image/avif">` plus an `<img>` JPEG covers 100%; AVIF plus WebP-as-`<img>` leaves about 1.8% with no image.
- Fact: **alpha.** `stats().isOpaque` is false for a PNG with transparent pixels and true for an RGBA PNG that is fully opaque. JPEG output of a transparent pixel is black unless `.flatten({ background })` is used; AVIF and WebP keep the alpha channel. Source: [LAB], [SD] `api-input.md` (`stats`).

### A3. Widths, `sizes`, LCP attributes

- Fact: web.dev: "It's common to serve 3-5 different sizes of an image"; `sizes` accepts `vw`/`px`/`calc()` lengths, **not percentages**; the browser combines `sizes`, the viewport and the device pixel ratio to choose a candidate. Next.js defaults (for comparison only) are `deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840]` and `imageSizes: [32, 48, 64, 96, 128, 256, 384]`. Source: web.dev "Serve responsive images"; [REPO] `apps/studio/node_modules/next/dist/docs/01-app/03-api-reference/02-components/image.md` lines 668-690.
- Fact: Lighthouse's default mobile profile is 412×823 CSS px at DPR 1.75, so a `sizes="100vw"` image needs about 721 device pixels and picks the **768** rung. Source: [LAB] `configSettings` of an LHR.
- Fact: web.dev: "Never lazy-load your LCP image", use `fetchpriority="high"` on it, and make sure it is discoverable in the initial HTML. `fetchpriority` support: Chrome 102, Edge 102, Firefox 132, Safari 17.2 (older browsers ignore it). MDN: `loading` defaults to eager; `decoding="async"` decodes after presenting other content; `auto` is the default; `width` and `height` let the browser reserve the box from the aspect ratio. Source: web.dev "Optimize LCP", "Fetch Priority API", MDN `<img>`.
- Fact: `@types/react` 19.3.0 types `fetchPriority`, `decoding`, `<source srcSet sizes type>` and `<picture>`. **React serialises `srcSet` and `fetchPriority` in camelCase in the HTML** (`<img srcSet=… fetchPriority="high">`); browsers parse attribute names case-insensitively. Source: [REPO] `@types/react` lines 3262-3263, 3581-3589; [LAB] `react-dom/static` `prerender` with react-dom 19.3.0.
- Fact: **React's automatic image preload.** `prerender` of an eager `<img srcSet sizes>` emits `<link rel="preload" as="image" imageSrcSet=… imageSizes=…>` in `<head>` (the current fixture's built HTML does so for its hero). The same `<img>` inside `<picture>` (eager, `fetchPriority="high"` or lazy) emits **no** preload. The `<img>` is still in the initial HTML, so the browser's preload scanner finds the `<source>` and `<img>` itself. Source: [LAB]; [REPO] built fixture `en/index.html`.

### A4. Input safety, metadata, colour

- Fact: default sharp output **strips all metadata and converts to sRGB**: "The default behaviour, when `keepMetadata` is not used, is to convert to the device-independent sRGB colour space and strip all metadata, including the removal of any ICC profile." In a test input with EXIF (copyright, artist, GPS block), a Display P3 ICC profile and orientation 6, the AVIF, WebP and JPEG outputs had no `exif`, no `icc`, no `xmp`, and the copyright string was absent from the bytes. A P3-tagged green stored as (117, 251, 76) came out as sRGB (3, 255, 0); a CMYK JPEG came out as 3-channel sRGB. Source: [SD] `api-output.md` (`keepMetadata`), [LAB].
- Fact: **orientation is dropped, not applied, unless asked.** Input 800×600 pixels tagged orientation 6: the default pipeline output 400×300 with no tag (a portrait photo would show sideways); `.autoOrient()` output 400×533. `metadata().width`/`height` ignore orientation; use `metadata().autoOrient.width/height`. `.rotate()` with no angle calls `autoOrient()`. Order: `.autoOrient().resize(...)` resizes the oriented image. Source: [SD] `api-operation.md`, `api-input.md`, [LAB].
- Fact: **format by content.** `metadata()` read the header of real bytes and returned `format` `svg`, `gif`, `tiff`, `jpeg`, `png`, `webp`, and for AVIF `format: "heif"` with `mediaType: "image/avif"` and `compression: "av1"`; random bytes throw "Input buffer contains unsupported image format". An animated WebP reports `pages: 3`; by default (`pages: 1`) only the first frame is decoded. Source: [LAB], [SD] `api-constructor.md`.
- Fact: **limits.** `limitInputPixels` defaults to 268,402,689 (16383²); `failOn` defaults to `"warning"` and the docs say to keep it "with untrusted input"; a JPEG cut at 60% decodes with an error at the default and succeeds with `failOn: "none"` (a broken image). A hand-built PNG header claiming 30000×30000 is refused at `metadata()` time ("Input image exceeds pixel limit") without allocating pixels; a 12000×12000 (144 MP) header is refused with `limitInputPixels: 100_000_000`. `.timeout({ seconds })` stops processing after the given time (the clock starts when libvips opens the input). Source: [SD] `api-constructor.md`, `api-output.md` (`timeout`), [LAB].
- Fact: **`sharp.block` / `unblock`** work as documented: after `block({ operation: ["VipsForeignLoad"] })` and `unblock({ operation: ["VipsForeignLoadJpegBuffer", "VipsForeignLoadPngBuffer", "VipsForeignLoadWebpBuffer", "VipsForeignLoadHeifBuffer"] })`, JPEG, PNG, WebP and AVIF buffers decode and SVG, GIF, TIFF buffers fail with "unsupported image format". The names for file input are `…File` instead of `…Buffer`. Source: [LAB], [SD] `api-utility.md`.
- Fact: the storage bucket allows `image/jpeg`, `image/png`, `image/webp`, `image/avif` only and 10 MiB, but its own comment says "The MIME check trusts the declared Content-Type, so the build pipeline still re-encodes every image"; `photos.width`/`height` are integers between 1 and 20000, nullable and insert-time values from the uploader; `sha256` is optional ("the build hashes the bytes itself"); `focal_x`/`focal_y` are `numeric(4,3)` between 0 and 1. Source: [REPO] `supabase/migrations/20260930192628_storage_photos.sql`, `20261005073655_p1_04_catalog.sql`.

### A5. Focal-point crop and Open Graph

- Fact: `resize` `position` accepts only `sharp.position` names (`top`, `right top`, …), `sharp.gravity` names and the `entropy`/`attention` strategies; `"50% 15%"` throws "Expected valid position/gravity/strategy". `attention` and `entropy` are content-based (they ignore the owner's focal point) and gave identical bytes on repeats. So a focal-point crop needs `extract` (before `resize`). Source: [SD] `api-resize.md`, [LAB].
- Fact: CSS `object-fit: cover` with `object-position: X% Y%` places the window at offset `X × (image − box)` along each axis (the same percentage point of the image aligns with the same point of the box). `packages/sections/src/core/image.tsx` renders `object-position: round(100·x)% round(100·y)%`. A crop that centres the focal point (offset = `f × image − box / 2`, clamped) differs, for example focal y = 0.1 on a 4000×3000 photo cropped to 1200×630: CSS formula `top = 90`, centred formula `top = 0`. Source: [REPO] `packages/sections/src/core/image.tsx`; MDN `object-position` (initial value `50% 50%`; the page excerpt did not quote the alignment rule, which is the CSS Images definition and the same as `background-position`: **unverified quote**, the arithmetic above is from the spec rule).
- Fact: a manual `extract` of the CSS-formula window followed by `resize(1200, 630)` and mozjpeg JPEG took 283 ms on a 4000×3000 source and produced 144 KB at quality 70, 164 KB at 75, 192 KB at 80, 227 KB at 85 (a detailed photo; flat photos are smaller). Source: [LAB].
- Fact: Open Graph image rules. Facebook: use at least 1200×630, minimum 200×200, keep close to 1.91:1, file under 8 MB; the page lists no formats. LinkedIn: minimum 1200×627, ratio 1.91:1, 5 MB; no formats listed on the sharing page (post-ad specs list JPG, PNG, GIF). X (`summary_large_image`): 2:1 card, 300×157 to 4096×4096, under 5 MB, JPG/PNG/WEBP/GIF: **from a secondary summary only**, because X's developer page returned HTTP 402 to the fetch tool. WhatsApp: no official page; community sources quote about 300-600 KB and JPEG/PNG. Source: Facebook sharing docs, LinkedIn help article 46687, search summaries (see Sources).

### A6. Determinism

- Fact: for the same input, sharp 0.35.5 and options, **JPEG (mozjpeg) and WebP bytes were identical** across repeated runs, separate processes, `sharp.concurrency` 1/2/3/8, and `sharp.simd(false)`. **AVIF bytes were identical across runs and processes at a fixed thread count, but differ by thread count**: concurrency 1, 2-3, 4-7 and 8 gave four different files for the same input (identical within a group; checked at effort 3 for 1-6 and 8 threads, and at effort 6 for 1, 2, 3 and 8). Six simultaneous encodes in one process produced six identical files. Source: [LAB].
- Fact: sharp's glibc default is concurrency **1** ("except when using glibc-based Linux without jemalloc or without `MALLOC_ARENA_MAX`, where the default is `1`"), and the default elsewhere is the number of cores. So an unpinned build gives different AVIF bytes on a GitHub runner (1) and a laptop (8). Source: [SD] `api-utility.md`, `performance.md`, [LAB].
- Not verified: identical bytes across operating systems (`darwin-x64` against `linux-x64`) and CPU architectures (x64 against arm64): Docker was not running and no Linux host was available.

### B. Lighthouse in CI

- Fact: **candidates.**

  |                   | `lighthouse` 13.5.0 (own script)                             | `@lhci/cli` 0.15.1                                                              | `unlighthouse` 0.19.1                                   |
  | ----------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------- | ------------------------------------------------------- |
  | Licence           | Apache-2.0                                                   | Apache-2.0                                                                      | MIT                                                     |
  | Last release      | 2026-09-18 (v13.4.1 2026-07-20, v13.4.0 2026-06-09: monthly) | **2025-06-25** (16 months; older than 12)                                       | 2026-10-03; `1.0.0-beta.1` published 2026-10-04         |
  | Lighthouse inside | 13.5.0                                                       | **12.6.1, pinned**                                                              | 13.5.0 and, through `@lhci/utils`, 12.6.1               |
  | Node              | `>=22.19`                                                    | not declared (ran on 24.21)                                                     | `>=22.18`                                               |
  | `npm audit`       | **0**                                                        | **17 (11 high)** (tmp, uuid, inquirer, js-yaml, old puppeteer-core chain)       | **21 (17 high)** (puppeteer chain, node-forge, listhen) |
  | Install size      | 166 MB (112 packages)                                        | 158 MB                                                                          | 563 MB                                                  |
  | Static directory  | via the repo's own server                                    | built in: `collect.staticDistDir` (express; scores matched the compressed runs) | needs a running site (`--site`)                         |
  | Category minimums | own code                                                     | `assert.assertions` `"categories:performance": ["error", { "minScore": 0.9 }]`  | `--budget <n>` or a per-category object                 |
  | Scores in the log | `console.table`                                              | only failures, unless `includePassedAssertions: true`                           | its own report                                          |
  | Repo activity     | pushed 2026-10-06, 472 open issues                           | pushed 2026-03-27, 235 open issues                                              | pushed 2026-10-04, 24 open issues                       |

  Source: [NPM], [GH], [LAB] (`npm audit`, `pnpm audit`), LHCI configuration docs, unlighthouse `index.d.mts` (`budget: number | Partial<Record<LighthouseCategories, number>>`).

- Fact: **LHCI works on this stack.** `@lhci/cli@0.15.1` with `CHROME_PATH` set to Playwright's Chromium 153 on Node 24.21.0 ran `collect.staticDistDir` with `url: ["/en/", "/ar/"]`, `numberOfRuns: 3`, `upload.target: "filesystem"` and produced `/en/` 0.95 performance and `/ar/` 0.83, with the four category assertions printed ("✘ … failure for minScore assertion expected: >=0.9 found: 0.83 all values: 0.83, 0.83, 0.83"). Its default `aggregationMethod` is `optimistic` (the best run passes). `upload.target: "temporary-public-storage"` publishes reports to a public URL, so it must not be used. Source: [LAB], LHCI docs.
- Fact: **programmatic Lighthouse works with Playwright's browser.** `chromium.launch({ channel: "chromium", args: ["--remote-debugging-port=<port>"] })` (Chromium 153.0.8010.12) plus `await lighthouse(url, { port, output: "json", logLevel: "error", onlyCategories: [...] })` returned `{ lhr }` with scores and metrics. A browser spawned directly from the Playwright download with `--headless=new --remote-debugging-port` also worked. Source: [LAB]. Playwright `run-server`, which the repo's e2e uses in Docker, speaks Playwright's protocol, not CDP, so it cannot be a Lighthouse target (design knowledge; **not tested**, Docker was not running). Lighthouse therefore runs on its own CI job with `playwright install chromium` at the lockfile's version (Playwright 1.63.0 installs Chromium 153.0.8010.12, revision v1243; the pinned image carries the browsers of the same Playwright version, so it should be the same revision: not checked inside the image).
- Fact: **defaults of 13.5.0** (from an LHR): `formFactor: "mobile"`, screen 412×823 at DPR 1.75, emulated Moto G Power UA, `throttlingMethod: "simulate"` with RTT 150 ms, 1638.4 kbps, CPU slowdown 4. Lighthouse 13.5.0 has **five** categories (it adds `agentic-browsing`), so pass `onlyCategories` for the four we assert; since 13.0.0 an unknown id in `onlyCategories` is an error. 13.0.0 removed many audits in favour of "insights" and changed accessibility weights, so scores differ between majors. Source: [LAB], Lighthouse release notes v13.0.0 and v13.5.0.
- Fact: **variance.** Lighthouse: "The median Lighthouse score of 5 runs is twice as stable as 1 run"; it asks for at least 2 dedicated cores (4 recommended), no burstable instances, localhost where possible, and no concurrent runs on the machine. Measured on the current fixture (compressed, quiet machine, 5 runs each): `/en/` performance 94, 93, 94, 95, 94 (median 94); `/ar/` 86, 87, 86, 86, 83 (median 86). With another job loading the laptop the same page ranged 80-96. A run reported `benchmarkIndex` 1433 against 2630-2816 in quiet runs and a score of 49 once. Source: Lighthouse `docs/variability.md`, [LAB].
- Fact: **compression changes the score a lot.** `static-server.ts` sends no `Content-Encoding`, and the router/Cloudflare would send brotli. Same fixture, 5 runs, median performance: uncompressed `/en/` 81 and `/ar/` 72; brotli quality 5 `/en/` 94 and `/ar/` 86-88. Cloudflare compresses text types (`text/html`, `text/css`, `application/javascript`, `application/json`, `image/svg+xml`, `application/xml`) but not AVIF or JPEG. Source: [LAB], Cloudflare compression docs.
- Fact: **baseline of the current P0-03 fixture** (`next build` with `fixtures/sample-snapshot.json`, 15 s, then copied to scratch; no repo files changed), Lighthouse 13.5.0 mobile: accessibility 100, SEO 100, best practices 96-100, performance 72-94 depending on page and compression. Findings the new renderer must handle: (1) **`/ar/` has CLS 0.16 in 5 of 5 quiet runs** (0 in some runs under load): a layout shift is worth 25% of the performance score; the cause was not isolated (suspect font swap); (2) about **450 KB of JavaScript, uncompressed**, on a page with almost no interactivity (seven chunks, the two largest 224 KB and 162 KB; `unused-javascript` flags 161 KiB); (3) the **English page downloads `noto-kufi-arabic-arabic-wght-normal.woff2` (121 KB)**, presumably because the language-switch link contains Arabic text (the font's `unicode-range` matches); (4) `/favicon.ico` returns 404, which logs a console error and costs Best Practices 4 points (96); (5) `bf-cache` and render-blocking CSS findings are not scored. Source: [LAB] LHR audits `network-requests`, `errors-in-console`, `layout-shifts`.
- Fact: **SEO audits and the production host.** A page served from `127.0.0.1` whose `<link rel="canonical">` and `hreflang` alternates (`en`, `ar`, `x-default`) all use `https://www.example.ae/…` scores `canonical` 1, `hreflang` 1 and SEO 100. The canonical audit fails only on a conflict, an invalid or relative URL, a canonical that points to another hreflang URL **while the tested URL is itself an alternate**, or a canonical pointing to the origin's root from a deeper page. `structured-data` is `manual` with weight 0, so JSON-LD is not scored. A `noindex` (meta or header) would zero `is-crawlable` (weight about 4 of 12), which is why demo `noindex` must stay a router header, not HTML. Source: [LAB], installed `lighthouse@13.5.0` source, `core/audits/seo/canonical.js` lines 160-195 and `core/config/default-config.js` lines 632-642.
- Fact: **network.** Every request in the fixture runs was to `127.0.0.1`; nothing from Lighthouse's own code needs the internet in programmatic mode (not tested offline). Browser download happens at install time only. Source: [LAB] `network-requests` audit.

### C. `<picture>` markup

- Fact: in Chromium 153 (Playwright headless shell), with Tailwind's preflight (`img { display: block; max-width: 100%; height: auto }`) and the section classes (`width: 100%; height: 100%; object-fit: cover`), the `<img>` had **identical boxes with and without a `<picture>` wrapper** in five layouts: an `aspect-ratio: 4/3` box (300×225), an absolutely positioned fill (300×200), a logo `h-full w-auto` in a 40 px span (53×40), a flex column child with `flex: 1; min-height: 0` (300×216), and a decorative `alt=""` image. `picture` computes to `display: inline` by default; `picture { display: contents }` and `picture { display: block; width: 100%; height: 100% }` gave the same sizes. At a 300 px slot and DPR 1 the browser picked `p-480.avif` from the AVIF `<source>` (and `p-480.jpg` for the bare image); a browser without AVIF support was not simulated. Source: [LAB] (`picture-test.mjs` against a local page; Firefox and Safari not tested).
- Fact: **accessibility** is unchanged: Playwright's `ariaSnapshot` returned `- img "plain"` for the bare image and `- img "pic"` / `"dc"` / `"blk"` for every wrapper variant; an `alt=""` image inside `<picture>` has no entry. Alt text lives on the `<img>` only. MDN: put `object-fit` and `object-position` on the `<img>`, not the `<picture>`. Source: [LAB], MDN `<picture>`.
- Fact: no CSS in `packages/sections`, `apps/site-renderer` or `apps/studio` selects `> img` or `[&>img]`; the studio test uses `querySelectorAll("img")`, which still works through `<picture>`. Source: [REPO] grep.
- Fact: `<source>` needs its own `sizes` (and `type`) for width-descriptor `srcset`; browsers skip a `<source>` whose `type` they cannot decode and use the first match in order. Source: MDN `<picture>` (first match), web.dev.

## Recommended approach

**1. Pipeline shape.** A Node script (`apps/site-renderer/scripts/build-images.ts`, run before `next build`, with `sharp` in the renderer's `devDependencies`). It reads the snapshot, finds each referenced photo, reads the original from the folder P1-11 provides, and writes variants plus `images-manifest.json`; the renderer reads the manifest at build time like the snapshot and returns `ResolvedImage`s from it. Next never bundles sharp (also listed in Next's `serverExternalPackages` defaults, `serverExternalPackages.md` line 89). Catalog entry:

```yaml
# Build-time image variants (P1-10; docs/research/2026-10-06-P1-10-images-lighthouse.md)
sharp: 0.35.5 # Apache-2.0; LGPL-3.0-or-later libvips binaries as optional deps; no install script since 0.35.0, so no allowBuilds entry
lighthouse: 13.5.0 # Apache-2.0; CI/dev only; Node >=22.19; bundles axe-core (MPL-2.0, test-only, already accepted for @axe-core/playwright)
```

**2. Local cache interface for P1-11.**

```
IMAGE_CACHE_DIR/                      default <repo>/.cache/images (gitignored)
  v1/                                 SPEC_VERSION: bump on any change to widths, formats, quality, sharp minor
    <sha256 hex of the original>/
      <width>.avif  <width>.jpg  [<width>.webp or .png for alpha]
      og-<fx>-<fy>.jpg                only when this photo is a page's og:image
      meta.json                       written LAST: { sha256, format, width, height (oriented), hasAlpha,
                                      variants: [{ file, type, width, height, bytes, sha256 }] }
```

- A directory is **write-once and immutable**; `meta.json` is the commit marker, so a half-uploaded directory is ignored and rebuilt. A hit means `meta.json` exists and every listed file exists with the listed size.
- Before the build, P1-11 downloads the originals, computes their sha256 (or the pipeline does), and syncs `v1/<sha>/` for the hashes the snapshot needs from R2 into `IMAGE_CACHE_DIR`; after the build it uploads only new directories. The key excludes the thread count, the focal point and the alt text, so editing a focal point or alt text never invalidates a variant; only the OG file depends on the focal point (it carries `fx`/`fy` in its name).
- Do not rely on byte-identical re-encodes for correctness (A6): the cache stores the bytes, and `meta.json` records each file's sha256 so P1-11 can check integrity.
- The R2 cost is negligible: about 1.8 MB and 10 PUTs per photo, inside R2's free tier (10 GB-month, 1 M Class A operations; $0.015 per GB-month beyond) per the P0-00 Cloudflare note.
- Public output goes to `public/_img/<sha256 first 20 hex>/<width>.<ext>` (copied by Next into `out/_img/…`). Add `_img/` to the immutable branch of `browserCacheControl` (and its test), or keep `max-age=3600`.

**3. Spec and encode (sketch; each call was exercised in the lab).**

```ts
export const SPEC_VERSION = "v1";
const LADDER = [480, 768, 1080, 1440, 1920] as const;

/** Widths to emit: the ladder below the top rung, then the top rung. Never upscales. */
export function planWidths(sourceWidth: number): number[] {
  const top = Math.min(sourceWidth, LADDER[LADDER.length - 1]);
  return [...LADDER.filter((width) => width < top), top];
}

sharp.concurrency(2); // AVIF bytes depend on the thread count
sharp.block({ operation: ["VipsForeignLoad"] });
sharp.unblock({
  operation: [
    "VipsForeignLoadJpegBuffer",
    "VipsForeignLoadPngBuffer",
    "VipsForeignLoadWebpBuffer",
    "VipsForeignLoadHeifBuffer",
  ],
});

const LIMITS = { limitInputPixels: 100_000_000 }; // keeps failOn: "warning"
export async function inspect(bytes: Buffer) {
  const meta = await sharp(bytes, LIMITS).metadata(); // header only; never trust the extension or the DB
  const avif = meta.format === "heif" && meta.mediaType === "image/avif";
  if (!(["jpeg", "png", "webp"].includes(meta.format ?? "") || avif))
    throw new Error(`unsupported format ${meta.format}`);
  if ((meta.pages ?? 1) > 1) throw new Error("animated images are not supported");
  const { width, height } = meta.autoOrient ?? meta; // after EXIF orientation
  const opaque = meta.hasAlpha ? (await sharp(bytes, LIMITS).stats()).isOpaque : true;
  return { width, height, hasAlpha: !opaque };
}

const pipeline = (bytes: Buffer, width: number) =>
  sharp(bytes, LIMITS)
    .autoOrient()
    .resize({ width, withoutEnlargement: true })
    .timeout({ seconds: 120 });
// pipeline(bytes, w).avif({ quality: 60, effort: 3 })
// pipeline(bytes, w).jpeg({ quality: 80, mozjpeg: true })            (opaque images)
// pipeline(bytes, w).webp({ quality: 80, effort: 4 })               (alpha images; or PNG)
```

Process the original once per photo and run the AVIF and JPEG encodes of the whole ladder with up to two photos in parallel. Run this step in a CI step or job **without secrets** (the download step holds the Supabase key; the image step gets only the files): it decodes untrusted bytes, and the sharp advisories above are of the memory-corruption kind.

**4. Markup.** Extend `ResolvedImage` and `Photo` (packages/sections) without changing the CSS:

```tsx
// ResolvedImage gains: sources?: { type: string; srcSet: string }[]   (AVIF first); srcSet/src stay the fallback
<picture>
  {image.sources?.map((s) => <source key={s.type} type={s.type} srcSet={s.srcSet} sizes={sizes} />)}
  <img
    src={image.src} srcSet={image.srcSet} sizes={sizes}
    width={image.width} height={image.height} alt={image.alt}
    loading={priority ? undefined : "lazy"}            // eager is the default; never lazy for the LCP image
    fetchPriority={priority ? "high" : undefined}
    decoding={priority ? undefined : "async"}
    style={{ objectPosition: image.position }}
    className={...unchanged...}
  />
</picture>
```

`width`/`height` on the `<img>` are the intrinsic oriented size of the fallback (they only convey the aspect ratio; the sections' `size-full` CSS overrides them). Only the first LCP-candidate image per page gets `priority` (the sections already pass it for the hero and the header logo; the logo should not compete: consider dropping `priority` from the logo). No manual `<link rel=preload>` is needed because the `<img>` is in the initial HTML; add `ReactDOM.preload(src, { as: "image", type: "image/avif", imageSrcSet, imageSizes, fetchPriority: "high" })` only if Lighthouse's LCP-discovery insight complains. Keep each section's `sizes` honest: for a capped container, `100vw` over-fetches on wide screens (a 1920 px screen with a 1152 px container asks for the 1920 rung when 1152 is enough).

**5. Focal crop for the Open Graph image.**

```ts
/** Crop window with the same placement as CSS object-fit: cover + object-position: fx fy. */
export function coverWindow(
  srcW: number,
  srcH: number,
  outW: number,
  outH: number,
  fx: number,
  fy: number,
) {
  const ratio = outW / outH;
  const width = srcW / srcH > ratio ? Math.round(srcH * ratio) : srcW;
  const height = srcW / srcH > ratio ? srcH : Math.round(srcW / ratio);
  const clamp = (v: number, max: number) => Math.min(Math.max(Math.round(v), 0), max);
  return {
    left: clamp(fx * (srcW - width), srcW - width),
    top: clamp(fy * (srcH - height), srcH - height),
    width,
    height,
  };
}
// sharp(bytes, LIMITS).autoOrient().extract(coverWindow(w, h, 1200, 630, fx, fy)).resize(1200, 630).jpeg({ quality: 78, mozjpeg: true })
```

Lower the JPEG quality in steps of 5 until the file is under 300 KB. If the oriented source is narrower than 600 px, skip og:image (Facebook's large-card minimum is 600×315) and fall back to the logo or none. Use an absolute URL on the production host in `og:image`; the renderer already knows it.

**6. Lighthouse script (sketch; the pieces ran in a scratch project).**

```ts
// apps/site-renderer/scripts/lighthouse.ts  -> `pnpm --filter @alahillah/site-renderer lighthouse` (CI job "lighthouse")
import { chromium } from "@playwright/test";
import lighthouse from "lighthouse";
import { resolveFile } from "../../../packages/config/playwright/static-server.ts"; // exported today
// own tiny server: resolveFile() + brotliCompressSync for html/js/css/json/txt/svg when the client sends `br`
const MIN = { performance: 90, accessibility: 95, "best-practices": 95, seo: 95 } as const;
const URLS = ["/en/", "/ar/", "/en/services/<slug>/", "/ar/services/<slug>/"];
const RUNS = 5;
const browser = await chromium.launch({
  channel: "chromium",
  args: [`--remote-debugging-port=${port}`],
});
for (const path of URLS) {
  for (let run = 0; run < RUNS; run += 1) {
    const { lhr } = await lighthouse(origin + path, {
      port,
      output: "json",
      logLevel: "error",
      onlyCategories: Object.keys(MIN),
    });
    // collect lhr.categories[id].score * 100, LCP, TBT, CLS, lhr.environment.benchmarkIndex
  }
  // print one row per URL: median per category, min..max, benchmarkIndex; fail when a median < MIN[id]
}
```

- One run is 6-7 s on the laptop; 4 URLs × 5 runs is about 2.5 minutes. Write the per-run JSON to `lighthouse-report/` and upload it as an artifact on failure (the e2e workflow keeps reports 7 days). Print the table in the log (acceptance criterion 4 asks for the scores "recorded in CI output").
- Pin `lighthouse` to an exact version and re-baseline on every Dependabot bump: it ships monthly and changes audits and weights.
- Run the job alone on its runner, not in parallel with e2e. On a private repository the standard runner has 2 vCPU, the documented minimum.
- Add a favicon (a `<link rel="icon">`) so Best Practices does not lose 4 points to a 404.

## Pitfalls / gotchas

- **Forgetting `.autoOrient()`** is silent: the tag is stripped and phone portraits render sideways. Add a unit test with an orientation-6 fixture asserting the output is taller than wide.
- **`photos.width`/`height` are not facts.** They are uploader-supplied and may be pre-rotation; the manifest must carry the measured oriented size.
- **`metadata().format` is `"heif"` for AVIF**, not `"avif"`. Check `mediaType`/`compression`.
- **A transparent PNG becomes black in JPEG.** Choose the fallback by `isOpaque`, not by `hasAlpha` (an RGBA PNG can be fully opaque).
- **AVIF quality numbers from before 0.35 do not apply**, and `tune: "ssim"`/`"psnr"` make files 30-40% larger at the same number. Leave `tune` unset.
- **Thread count changes AVIF bytes** and the glibc default differs from macOS. Pin `sharp.concurrency(2)`. Do not baseline screenshots of photos encoded at test time until cross-OS/arch AVIF bytes are confirmed equal (unverified); use the placeholder SVGs for baselines.
- **Do not import sharp into the Next bundle graph.** Keep it in the script; `output: "export"` plus `images: { unoptimized: true }` is already set and stays.
- **Untrusted decoding in CI.** Three sharp advisories published between 2026-07-17 and 2026-09-30 were memory-corruption bugs in decoders (GIF/TIFF, AVIF/HEIF, SVG). Stay on ≥ 0.35.5, block unused loaders, keep secrets out of the image step, and watch Dependabot for sharp bumps. The advisories also say official Node.js binaries are not PIE; whether `actions/setup-node` binaries are is **unverified**.
- **Dropping `failOn`** (`"none"`) turns a truncated upload into a half-grey image that builds fine. Keep the default and fail the build with the photo id.
- **React emits camelCase attributes** (`srcSet`, `fetchPriority`). Tests that grep the HTML for `fetchpriority="high"` fail; parse the DOM or match case-insensitively.
- **`<picture>` removes React's automatic preload** for eager images. The hero is still found by the preload scanner; check Lighthouse's LCP discovery rather than assuming.
- **Lighthouse on the uncompressed repo server is pessimistic by 10-15 points.** Compress in the test server. Whether Cloudflare compresses a Worker's response built from an R2 object is **unverified** (the P0-03 note lists a related item as unverified): check `curl -sI -H 'accept-encoding: br' <demo url>` for `content-encoding` once P1-11 publishes a demo.
- **Lighthouse's accessibility audits are axe-core rules.** The P1-03 a11y note found that axe's colour-contrast rule silently skips most Arabic text, so Lighthouse very likely does too (not tested here), and a 100 accessibility score on `/ar/` is weaker evidence than on `/en/`.
- **LHCI `aggregationMethod` defaults to `optimistic`** (the best run passes), and `temporary-public-storage` uploads reports publicly. Another reason not to adopt it.
- **The scored categories must be listed.** 13.5.0 adds an `agentic-browsing` category; without `onlyCategories` it appears in every report next to the four we assert.
- **CSS formula vs "centre the focal point".** The sections' CSS has `object-position` semantics; an OG image cropped with the centring formula will not match the hero. Pick one and document it (D5).

## Conflicts and unverified items

- **D1 (needs the user): image formats.** Plan §18.2, §24 and the prompt say "WebP/AVIF". The lab data (3 photos, SSIMULACRA2 and SSIM) say mozjpeg ≈ or < WebP at matched quality, and a JPEG fallback is needed anyway (1.8% of UAE users lack WebP). Recommendation: AVIF + JPEG (10 files per photo, not 15). If WebP stays, it must still have a JPEG `<img>` fallback. A plan edit and, per the repo rules, an ADR line follow from the decision. Re-run the comparison on 5-10 real-looking customer photos before freezing quality values; the sample here is picsum.photos (already lossy, Unsplash) and a 2022 SSIMULACRA2 port.
- **D2 (needs the user): top rung.** 1920 px (recommended: bytes and encode time) against adding 2560 px for heroes on Retina laptops; Next's own default goes to 3840.
- **D3 (needs the user): licences.** `@img/sharp-libvips-*` LGPL-3.0-or-later (already in the tree through Next) and MPL-2.0 `axe-core` inside `lighthouse` (already accepted 2026-10-04 for `@axe-core/playwright`, test-only). Neither is distributed.
- **D4: Lighthouse does not run in the pinned Docker browser.** The e2e image exposes only `playwright run-server`. Lighthouse runs natively in its own job with Playwright's Chromium of the same version. Screenshot baselines are unaffected.
- **D5: crop semantics.** CSS-equivalent (recommended, so og:image matches what the hero shows) against a centred focal point.
- **Acceptance criterion 4 versus the baseline.** Performance ≥ 90 on mobile is **not met** by the current fixture's `/ar/` (median 86 compressed, 72 uncompressed). The new renderer has to remove the `/ar/` layout shift and cut JavaScript and the Arabic font download on English pages; the target is reachable (`/en/` median 94 today).
- **Database limits against the pixel limit.** `photos.width/height` allow up to 20000 px per side (400 MP) while the bucket allows 10 MiB; a 100 MP `limitInputPixels` is a pipeline choice that must produce a clear build error naming the photo (or be enforced at upload in P1-08).
- **Router caching.** `browserCacheControl` treats only `_next/static/` as immutable and says "P1-10 fingerprints real images"; the path choice (`_img/` plus a router change, or a different prefix) is open. Whether Next's export keeps files placed in `public/_next/static/…` is **unverified** (not tried).
- **Unverified:** AVIF bytes across OS and CPU architecture; Linux runs of sharp and Lighthouse (all runs were `darwin-x64`); Firefox and Safari layout of `<picture>`; whether `actions/setup-node` Node binaries are PIE; Cloudflare compression of Worker responses; Lighthouse fully offline; X's own page for og:image formats (HTTP 402, secondary summary used); WhatsApp's size limit (community sources only); the MDN quote for percentage `object-position` (the fetched excerpt did not include it); the cause of the `/ar/` CLS; whether `decoding="async"` helps or harms the LCP image (no source found; leaving it unset on the priority image is the cautious choice).
- **Freshness.** sharp, Lighthouse, unlighthouse, caniuse-lite and the GitHub advisories are all under 3 months old except `@lhci/cli` (2025-06-25, flagged above) and sharp's AVIF `iq` behaviour (new in 0.35.0, June 2026). The web.dev pages quoted (LCP, fetch priority, responsive images) are undated in the fetch; treat as possibly older than 12 months.

## Sources

- sharp docs at v0.35.5 (GitHub raw, same text as https://sharp.pixelplumbing.com/): `https://raw.githubusercontent.com/lovell/sharp/v0.35.5/docs/src/content/docs/{install,performance,api-constructor,api-input,api-operation,api-output,api-resize,api-utility}.md` and `…/changelog/v0.35.{0,1,2,3,4,5}.md`; https://sharp.pixelplumbing.com/install, https://sharp.pixelplumbing.com/api-output, https://sharp.pixelplumbing.com/api-constructor
- sharp releases and advisories: https://github.com/lovell/sharp/releases, https://github.com/lovell/sharp/security/advisories/GHSA-wq5f-xc86-pv6w, https://github.com/lovell/sharp/security/advisories/GHSA-rgj7-g3m4-5g8c, https://github.com/lovell/sharp/security/advisories/GHSA-f88m-g3jw-g9cj; libvips licences: https://github.com/lovell/sharp-libvips
- npm registry (`npm view`, 2026-10-06): sharp, @img/sharp-linux-x64, @img/sharp-libvips-linux-x64, lighthouse, @lhci/cli, unlighthouse, chrome-launcher, caniuse-lite
- Browser support: caniuse-lite 1.0.30001814 and browserslist 4.29.3 (`supports avif`, `supports webp`, region `AE`), https://caniuse.com/avif, https://caniuse.com/webp
- Responsive images and LCP: https://web.dev/articles/serve-responsive-images, https://web.dev/articles/optimize-lcp, https://web.dev/articles/fetch-priority, https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/img, https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/picture, https://developer.mozilla.org/en-US/docs/Web/CSS/object-position
- Next.js 16.3.7 bundled docs: `apps/studio/node_modules/next/dist/docs/01-app/03-api-reference/02-components/image.md`, `…/05-config/01-next-config-js/serverExternalPackages.md`, `…/02-guides/static-exports.md`
- Open Graph: https://developers.facebook.com/docs/sharing/webmasters/images/, https://www.linkedin.com/help/linkedin/answer/46687, X card docs (https://developer.x.com/en/docs/x-for-websites/cards/overview/summary-card-with-large-image; HTTP 402 to the fetch tool, so a search summary was used), WhatsApp: community sources only
- Lighthouse: https://github.com/GoogleChrome/lighthouse/blob/main/docs/variability.md, https://github.com/GoogleChrome/lighthouse/blob/main/docs/readme.md, https://github.com/GoogleChrome/lighthouse/releases (v13.0.0, v13.5.0), installed `lighthouse@13.5.0` sources (`core/audits/seo/canonical.js`, `core/config/default-config.js`)
- Lighthouse CI: https://googlechrome.github.io/lighthouse-ci/docs/configuration.html, https://github.com/GoogleChrome/lighthouse-ci; unlighthouse: https://github.com/harlan-zw/unlighthouse (installed `@unlighthouse/core` typings)
- GitHub-hosted runner specs: https://docs.github.com/en/actions/reference/runners/github-hosted-runners
- Cloudflare compression: https://developers.cloudflare.com/speed/optimization/content/compression/, https://developers.cloudflare.com/workers/runtime-apis/fetch/
- Repo: `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `packages/sections/src/core/{image.tsx,context.ts}`, `packages/config/playwright/{static-server.ts,image.ts,run.ts}`, `apps/router/src/{headers.ts,content-type.ts}`, `apps/site-renderer/{next.config.ts,package.json}`, `supabase/migrations/20260930192628_storage_photos.sql`, `supabase/migrations/20261005073655_p1_04_catalog.sql`, `docs/research/2026-10-04-P1-03-a11y-testing.md`, `docs/research/2026-09-29-p0-00-cloudflare.md`, `docs/research/2026-10-01-P0-03-static-release-pipeline.md`, `docs/plan/technical-plan.md` §18.2, §23, §24, `docs/prompts/phase-1/P1-10-site-renderer.md`
