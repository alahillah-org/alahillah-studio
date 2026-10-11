# Catalog editors and photo uploads (P1-08)

Date: 2026-10-07 · Installed versions: @supabase/supabase-js@2.117.2 (storage-js 2.117.2), sonner@2.0.8, zod@4.6.5, @dnd-kit/react@0.4.0 (transitive via Puck 0.23.0 only, not a direct dependency)

## Summary (what to do)

- Upload with standard `storage.from('photos').upload(path, file, { contentType, upsert: false, cacheControl })`. Resumable (TUS) is not needed for a 10 MiB cap if images are downscaled client-side (typically <2 MB). Add no dependency.
- Always set `contentType` from the sniffed type (never `file.type` alone), because the bucket checks only the declared type. Branch on `error.statusCode` (`InvalidMimeType` 400, `EntityTooLarge` 413, `ResourceAlreadyExists` 409, `AccessDenied` 403); verify the exact values against the local stack in a test (unverified).
- Sniff magic bytes (JPEG, PNG, WebP, AVIF/HEIC via `ftyp`) before upload. Decode with `createImageBitmap(file)` (default `imageOrientation: 'from-image'`), downscale to a max edge on a canvas, `toBlob('image/webp'|'image/jpeg', q)`, hash with `crypto.subtle.digest('SHA-256')`. Use lowercase extensions and `crypto.randomUUID()` filenames to satisfy `photoPath`.
- Previews: `createSignedUrls(paths, 3600)` (batch). Skip image transformations (Pro plan only; max 2500 px).
- Reorder with Move up / Move down buttons plus an aria-live region. No dnd-kit.
- Forms: native controlled state validated with the installed Zod. Do not add react-hook-form unless forms get large.
- Undo: `toast(msg, { duration, action: { label, onClick } })`; defer the real soft-delete write until the toast closes, or write immediately and restore on click (pick one in the plan).

## Verified facts

- Fact: `upload(path, fileBody, fileOptions?)` returns `{data:{id,path,fullPath},error:null} | {data:null,error:StorageError}`. `FileOptions` = `cacheControl?: string` (seconds, default 3600), `contentType?`, `upsert?` (default false), `duplex?`, `metadata?`, `headers?`. Blob/File bodies default their content type from the Blob; the doc says `text/plain` only for non-Blob bodies. Source: node_modules/.pnpm/@supabase+storage-js@2.117.2/node_modules/@supabase/storage-js/dist/index.d.mts (lines ~329-354, 1025).
- Fact: `StorageApiError` has `status: number`, `statusCode: string`, `code?: string` ("such as NoSuchKey, AccessDenied or ResourceAlreadyExists"). Source: same file, lines 18-55.
- Fact: documented codes: InvalidMimeType 400, EntityTooLarge 413, ResourceAlreadyExists 409, AccessDenied 403. Source: https://supabase.com/docs/guides/storage/debugging/error-codes (notes a transition between legacy and new code formats; verify locally). Whether an RLS denial on insert surfaces as 403 with message "new row violates row-level security policy" is unverified here.
- Fact: global limit is 50 MB on Free, higher on Pro; per-bucket limits (ours 10 MiB, explicit MIME list) apply below it. Source: https://supabase.com/docs/guides/storage/uploads/file-limits. The docs do not describe the enforcement errors or MIME mechanism; "trusts the declared Content-Type" comes from our own migration comment (supabase/migrations/20260930192628_storage_photos.sql), so treat the bytes as unchecked server-side.
- Fact: resumable uploads are recommended for files >6 MB, unstable networks or progress events; fixed 6 MB chunk; URLs valid 24 h. Source: https://supabase.com/docs/guides/storage/uploads/resumable-uploads. Standard `upload` has no progress events (the fetch-based client); use `XMLHttpRequest`/TUS only if progress is required (unverified in storage-js).
- Fact: `createSignedUrl(path, expiresIn, {download?, transform?, cacheNonce?, versionId?})` and `createSignedUrls(paths, expiresIn, {download?, cacheNonce?})` returning per-item `{error, path, signedUrl}`. Source: index.d.mts lines ~1348, 1408. Check each item's `error`.
- Fact: image transformations are Pro plan and above; width/height 1-2500; source <=25 MB, <=50 MP; local support only with imgproxy in the self-host stack (not confirmed for the CLI stack). Source: https://supabase.com/docs/guides/storage/serving/image-transformations.
- Fact: `createImageBitmap` options `imageOrientation: 'from-image' | 'flipY' | 'none'`, default `from-image`; widely available since Sept 2021. Source: https://developer.mozilla.org/en-US/docs/Web/API/Window/createImageBitmap. Drawing the bitmap to a canvas therefore yields an upright image and drops EXIF (canvas re-encode strips metadata, including GPS; a privacy benefit).
- Fact: Safari (macOS/iOS), when `accept` lists only types like `image/jpeg,image/png`, converts a chosen HEIC photo to JPEG; including `image/heic` or `image/*,image/heic` can instead yield HEIC (reports of Safari 17+ renaming to .heic). Sources (community, weaker, date unchecked): https://developer.apple.com/forums/thread/743049, https://bugs.webkit.org/show_bug.cgi?id=219783. So set `accept="image/jpeg,image/png,image/webp,image/avif"` (no `image/*`) and still detect HEIC for desktop/Android file pickers.
- Fact: APG rearrangeable listbox example uses Up/Down buttons and Alt+Arrow shortcuts, keeps focus on the moved item, and confirms with live regions. Source: https://www.w3.org/WAI/ARIA/apg/patterns/listbox/examples/listbox-rearrangeable/.
- Fact: npm: @dnd-kit/react 0.5.0 (MIT, modified 2026-09-12; still 0.x, pre-1.0); legacy @dnd-kit/sortable 10.0.0 (MIT, last 2024-12, stale); react-hook-form 7.89.0 (MIT, 2026-09-26, ~1.5 MB unpacked); @hookform/resolvers 5.9.1 (MIT, 2026-08-17). Source: `npm view`. Bundle sizes (gzip) unverified.
- Fact: @dnd-kit/react 0.4.0 is in the tree only as a Puck 0.23.0 dependency (pins 0.4.0); adding 0.5.0 would duplicate it. Source: @puckeditor/core package.json lines 109-111.
- Fact: sonner 2.0.8 `ToastT` supports `duration?: number`, `action?: Action | ReactNode`, `cancel?`. Source: node_modules/.pnpm/sonner@2.0.8*/node_modules/sonner/dist/index.d.ts (lines 60-63). `Action` shape is `{label, onClick}` (confirm at lines ~15-20 of that file). packages/ui already has `components/sonner.tsx`.
- Fact: pnpm cannot run in this shell (pnpm 12 corepack issue, see memory), so versions were read from node_modules/.pnpm and pnpm-workspace.yaml catalog, not `pnpm why`.
- Fact: the existing schemas already model the row: `photoCreate` (company_id, storage_path, sha256, alt, width, height, focal_x/y) and `photoPath` (lowercase extension jpg|jpeg|png|webp|avif, name <=122 chars + ext). Source: packages/data/src/schemas.ts lines 229-292.

## Recommended approach

```ts
// sniff -> decode -> downscale -> hash -> upload -> insert row
const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
const kind = sniff(head); // 'jpeg'|'png'|'webp'|'avif'|'heic'|null
const bmp = await createImageBitmap(file); // orientation applied
const scale = Math.min(1, 2560 / Math.max(bmp.width, bmp.height));
const c = new OffscreenCanvas(Math.round(bmp.width * scale), Math.round(bmp.height * scale)); // fall back to <canvas> if absent
c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
const blob = await c.convertToBlob({ type: "image/webp", quality: 0.85 });
const sha256 = hex(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));
const path = `companies/${companyId}/${crypto.randomUUID()}.webp`;
const { error } = await supabase.storage
  .from("photos")
  .upload(path, blob, { contentType: "image/webp", upsert: false, cacheControl: "31536000" });
```

Magic bytes: JPEG `FF D8 FF`; PNG `89 50 4E 47 0D 0A 1A 0A`; WebP `RIFF`(0-3) + `WEBP`(8-11); ISO-BMFF `ftyp` at bytes 4-7 with brand at 8-11: `avif`/`avis` = AVIF, `heic`/`heix`/`hevc`/`mif1`/`msf1` = HEIC/HEIF (mif1 can also be AVIF; check compatible brands if needed). Show "HEIC is not supported; choose JPEG/PNG or set the camera to Most Compatible" for HEIC.

Keep sniffing as UX only: the server does not verify bytes, and the plan's build pipeline re-encodes (plan §23). If the insert of the `photos` row fails after upload, remove the orphan object; if upload fails, do not insert. Use `cacheControl` long because keys are unique UUIDs (immutable); signed URLs add their own token.

Reordering: array state + `sort_order` swap, buttons with `aria-label` naming the item and position ("Move Logo up, position 3 of 8"), disable at ends, keep focus on the moved item's button (refocus after render), and a `role="status"` aria-live="polite" region announcing "Moved X to position N of M". In RTL, up/down is vertical, so unaffected.

Forms: use controlled state plus `schema.safeParse` (already used in packages/data) and map `issues[].path` to field errors; this keeps the portal bundle free of ~react-hook-form. Revisit if a form exceeds ~15 fields or needs array fields with dirty tracking.

Undo: `toast(t('deleted'), { duration: 8000, action: { label: t('undo'), onClick: restore } })`. Make the toast text localized; sonner's Toaster should receive `dir`.

## Pitfalls / gotchas

- `file.type` is client-supplied and empty on some platforms; the bucket would then reject (or accept `application/octet-stream`? unverified). Always pass `contentType`.
- Uppercase extensions (IMG_0001.JPG) fail `photoPath` and the SQL regex; never reuse the original filename.
- Bucket `allowed_mime_types` includes avif but the browser may not encode AVIF; output WebP/JPEG only.
- `createImageBitmap` on a huge image (>50 MP) can fail or exhaust memory on low-end phones; catch it and show a message. Use `resizeWidth/resizeHeight` options to reduce memory (resizeQuality support varies; unverified in Safari).
- `OffscreenCanvas.convertToBlob` WebP encoding: Safari historically lacks WebP encoding in `toBlob` (falls back to PNG); check `blob.type` after encoding and fall back to JPEG. Unverified for current Safari; test it.
- Signed URLs expire; refetch on expiry and do not store them in the database.
- dnd-kit 0.x API churn and a duplicate of the Puck-pinned 0.4.0; touch/keyboard drag also needs custom announcements. Not justified for <=50 items.
- Sonner `action` toasts auto-dismiss; keyboard users need time, so use a generous duration and also offer undo another way if the delete is important.

## Conflicts and unverified items

- Storage doc says the MIME check exists but not how; our migration says declared-type only. Treat as declared-only.
- Safari HEIC conversion rests on forum posts, not Apple docs; test on a real iPhone.
- Exact error `statusCode` strings for size/MIME violations and RLS denials on the local CLI stack: verify with an integration test.
- Bundle sizes of dnd-kit and react-hook-form not measured.
- Image transformations on the local stack: not confirmed.

## Decisions taken in P1-08 (approved 2026-10-07)

- **Owner tests through a portal harness.** A test-only Vite entry (`apps/portal/harness.html`, `vite.harness.config.ts`, output `dist-harness/`) mounts the shared editors with an owner session. The production portal build never includes it. The real portal screens are P1-14's.
- **Photos are resized to 2560 px at most and re-encoded as WebP** in the browser (JPEG on white where WebP encoding is missing). This also drops EXIF and GPS data. File types are checked by their bytes; HEIC and AVIF are refused with a clear message.
- **Writes save at once; removal offers Undo** (soft delete, restorable for 30 days from "Recently removed").
- **The bucket still allows AVIF**; only the editors refuse it.
- **Reorder uses Move up/down buttons** (W3C APG rearrangeable listbox), not drag and drop, so no new dependency.
- **Errors on screen are translated.** Database and Storage wording never reaches the user: RLS refusals (42501, Storage 403, or 400 naming row-level security) say "not allowed", anything else says "something went wrong", and the details go to the console. Form problems name the field and a translated reason.
- **The photo description is saved by the service form's Save**, so it can't be lost.

## Follow-ups

- A scheduled sweep for photo files with no row, and for photo rows no service uses (owners can't delete photo rows; the purge only handles soft-deleted ones).
- P1-11: the site build must re-encode every image and refuse files that don't decode (the content check in the editors runs only in the browser).
- Check HEIC conversion on a real iPhone.

## Sources

- node_modules/.pnpm/@supabase+storage-js@2.117.2/.../dist/index.d.mts
- node_modules/.pnpm/sonner@2.0.8*/node_modules/sonner/dist/index.d.ts
- supabase/migrations/20260930192628_storage_photos.sql; packages/data/src/schemas.ts; pnpm-workspace.yaml
- https://supabase.com/docs/guides/storage/uploads/file-limits
- https://supabase.com/docs/guides/storage/uploads/resumable-uploads
- https://supabase.com/docs/guides/storage/serving/image-transformations
- https://supabase.com/docs/guides/storage/debugging/error-codes
- https://developer.mozilla.org/en-US/docs/Web/API/Window/createImageBitmap
- https://www.w3.org/WAI/ARIA/apg/patterns/listbox/examples/listbox-rearrangeable/
- https://developer.apple.com/forums/thread/743049 ; https://bugs.webkit.org/show_bug.cgi?id=219783
- npm registry (`npm view`) for @dnd-kit/react, @dnd-kit/sortable, react-hook-form, @hookform/resolvers
