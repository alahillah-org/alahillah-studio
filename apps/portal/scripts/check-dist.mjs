// Before a deploy (deploy-portal.yml): the build in dist/ is the one the CSP and the PWA expect.
//   * dist/_headers exists (the build named a Supabase project; headers.ts) and has the CSP;
//   * index.html has no inline script (the CSP allows 'self' scripts only) and links the manifest;
//   * sw.js and both manifests are there; the test-only harness is not.
// Node built-ins only. Usage: pnpm --filter @alahillah/portal check:dist
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const dist = path.resolve(import.meta.dirname, "../dist");
const problems = [];
const read = (file) => readFileSync(path.join(dist, file), "utf8");

for (const file of ["index.html", "sw.js", "manifest.webmanifest", "manifest.ar.webmanifest"]) {
  if (!existsSync(path.join(dist, file))) problems.push(`${file} is missing`);
}
if (!existsSync(path.join(dist, "_headers"))) {
  problems.push("_headers is missing: build with VITE_SUPABASE_URL set");
} else if (!/^ {2}Content-Security-Policy: default-src 'self';/m.test(read("_headers"))) {
  problems.push("_headers has no Content-Security-Policy");
}
if (existsSync(path.join(dist, "harness.html"))) problems.push("the test harness is in dist");
if (existsSync(path.join(dist, "index.html"))) {
  const html = read("index.html");
  for (const tag of html.match(/<script\b[^>]*>/g) ?? []) {
    if (!/\bsrc=/.test(tag)) problems.push(`index.html has an inline script: ${tag}`);
  }
  if (!html.includes('rel="manifest"')) problems.push("index.html does not link the manifest");
}

if (problems.length > 0) {
  console.error(`check-dist: ${problems.join("; ")}`);
  process.exit(1);
}
console.log("check-dist: dist is ready to deploy");
