#!/usr/bin/env node
// P0-05 spike: seeds the hosted DEV Supabase project with the test site's owner, company, site and
// services. Runs only in CI (.github/workflows/spike-dev-db.yml) with the dev project's CI secret
// key: never on a laptop (CLAUDE.md rule 5) and never against another project.
//
// Idempotent. A re-run keeps existing rows, adds services only when the company has none, and
// sets the site's live_commit_sha to LIVE_COMMIT (the spike's stand-in for publishing a design
// commit; P1-11's publish workflow owns that later).
//
// Environment: SUPABASE_URL, SUPABASE_SECRET_KEY, OWNER_EMAIL, LIVE_COMMIT. Prints ids and counts,
// never the key or the email.

const DEV_URL = "https://mrsjqgslrndoyxflrnkq.supabase.co"; // alahillah-dev
const SLUG = "p0-05-test"; // sites/p0-05-test/

const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: key, OWNER_EMAIL, LIVE_COMMIT } = process.env;
const email = (OWNER_EMAIL ?? "").trim().toLowerCase();

function fail(message) {
  console.error(`::error::${message}`);
  process.exit(1);
}

if (url !== DEV_URL) fail("SUPABASE_URL must be the dev project");
if (!key?.startsWith("sb_secret_")) fail("SUPABASE_SECRET_KEY is missing or not a secret key");
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail("OWNER_EMAIL is not an email address");
if (!/^[0-9a-f]{40}$/.test(LIVE_COMMIT ?? "")) fail("LIVE_COMMIT must be a full commit SHA");

/** One request with the secret key (apikey header only; it is not a JWT). */
async function call(method, path, body, prefer) {
  const res = await fetch(`${url}${path}`, {
    method,
    headers: {
      apikey: key,
      "Content-Type": "application/json",
      "User-Agent": "alahillah-ci/p0-05-seed",
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  return { status: res.status, json };
}

function check(result, what, ok = [200, 201]) {
  if (!ok.includes(result.status)) {
    const code = result.json?.code ?? result.json?.error_code ?? "";
    const message = String(result.json?.message ?? result.json?.msg ?? "").slice(0, 200);
    fail(`${what}: HTTP ${result.status} ${code} ${message}`);
  }
  return result.json;
}

// 1. The owner: a confirmed user, so the email code (Magic Link template) works. The built-in
//    email provider only sends to members of the Supabase organization.
const created = await call("POST", "/auth/v1/admin/users", { email, email_confirm: true });
let userId = created.json?.id;
if (created.status === 422 && created.json?.error_code === "email_exists") {
  const list = check(await call("GET", "/auth/v1/admin/users?page=1&per_page=1000"), "list users");
  userId = list.users?.find((u) => u.email?.toLowerCase() === email)?.id;
} else {
  check(created, "create owner");
}
if (!userId) fail("owner not found after create");

// 2. Company, membership, site (live commit), and services when there are none yet.
const [company] = check(
  await call(
    "POST",
    "/rest/v1/companies?on_conflict=slug",
    { slug: SLUG, name: { en: "Palm Grooming", ar: "بالم للعناية" }, default_locale: "en" },
    "resolution=merge-duplicates,return=representation",
  ),
  "upsert company",
);
check(
  await call(
    "POST",
    "/rest/v1/memberships?on_conflict=user_id,company_id",
    { user_id: userId, company_id: company.id, role: "owner" },
    "resolution=ignore-duplicates,return=minimal",
  ),
  "upsert membership",
  [200, 201, 204],
);
// The site first: inserting services below then marks it pending, so the cron publishes the
// first release on its own about two minutes later.
const [site] = check(
  await call(
    "POST",
    "/rest/v1/sites?on_conflict=slug",
    { slug: SLUG, company_id: company.id, live_commit_sha: LIVE_COMMIT },
    "resolution=merge-duplicates,return=representation",
  ),
  "upsert site",
);
const existing = check(
  await call("GET", `/rest/v1/services?company_id=eq.${company.id}&select=id`),
  "list services",
);
if (existing.length === 0) {
  check(
    await call(
      "POST",
      "/rest/v1/services",
      [
        { company_id: company.id, name: { en: "Haircut", ar: "قص الشعر" }, sort: 1 },
        { company_id: company.id, name: { en: "Beard trim", ar: "تهذيب اللحية" }, sort: 2 },
        {
          company_id: company.id,
          name: { en: "Hot towel shave", ar: "حلاقة بالمنشفة الساخنة" },
          sort: 3,
        },
      ],
      "return=minimal",
    ),
    "insert services",
    [201],
  );
}

console.log(
  JSON.stringify({
    ownerId: userId,
    companyId: company.id,
    siteId: site.id,
    liveCommit: site.live_commit_sha,
    servicesAdded: existing.length === 0 ? 3 : 0,
  }),
);
