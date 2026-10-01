// End-to-end security checks against the running local stack, over HTTP with real tokens
// (P0-02). The pgTAP tests simulate JWT claims; these prove the real services carry them:
//   * a password session is aal1; after TOTP verification the token says aal2, and RLS then
//     opens every company to agency staff;
//   * the Storage API enforces the photos policies and the bucket's size and MIME limits;
//   * /rpc/submit_request is refused for anon and signed-in users and allowed for the secret key;
//   * the private schema is not served by the Data API.
//
// Usage: pnpm db:test:e2e (needs `pnpm db:start`). Node built-ins only. It creates its own users
// and companies and deletes them at the end. Keys come from `supabase status` (local development
// keys) and are never printed.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import path from "node:path";
import { after, before, describe, test } from "node:test";

const root = path.resolve(import.meta.dirname, "../../..");

function localStack() {
  const output = execFileSync(
    "pnpm",
    ["exec", "supabase", "status", "-o", "json", "--agent", "no"],
    {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    },
  );
  const status = JSON.parse(output.slice(output.indexOf("{")));
  for (const name of ["API_URL", "PUBLISHABLE_KEY", "SECRET_KEY"]) {
    assert.ok(status[name], `supabase status has no ${name}; is the local stack running?`);
  }
  assert.match(
    status.API_URL,
    /^http:\/\/(127\.0\.0\.1|localhost):/,
    "e2e tests run against the local stack only",
  );
  return status;
}

const stack = localStack();

// One HTTP call. `key` is the apikey (publishable by default); `token` a user access token.
async function call(
  pathname,
  { method = "GET", key = stack.PUBLISHABLE_KEY, token, json, bytes, headers = {} } = {},
) {
  const response = await fetch(`${stack.API_URL}${pathname}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${token ?? key}`,
      ...(json === undefined ? {} : { "Content-Type": "application/json" }),
      ...headers,
    },
    body: json === undefined ? bytes : JSON.stringify(json),
  });
  const text = await response.text();
  const isJson = (response.headers.get("content-type") ?? "").includes("json") && text !== "";
  return { status: response.status, body: isJson ? JSON.parse(text) : text };
}

const asSecret = { key: stack.SECRET_KEY };

function claimsOf(accessToken) {
  return JSON.parse(Buffer.from(accessToken.split(".")[1], "base64url").toString("utf8"));
}

// RFC 6238 TOTP (SHA-1, 6 digits, 30 s), as an authenticator app computes it.
function totp(base32Secret, now = Date.now()) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bytes = [];
  let bits = 0;
  let value = 0;
  for (const char of base32Secret.replace(/=+$/, "").toUpperCase()) {
    const index = alphabet.indexOf(char);
    assert.ok(index >= 0, "TOTP secret is not base32");
    value = ((value << 5) | index) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000)));
  const hmac = createHmac("sha1", Buffer.from(bytes)).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  return String((hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

async function createUser(label) {
  const email = `e2e-${label}-${randomUUID()}@example.test`;
  const password = randomBytes(24).toString("base64url");
  const created = await call("/auth/v1/admin/users", {
    ...asSecret,
    method: "POST",
    json: { email, password, email_confirm: true },
  });
  assert.equal(created.status, 200, `create ${label}: ${JSON.stringify(created.body)}`);
  return { id: created.body.id, email, password };
}

async function signIn(user) {
  const session = await call("/auth/v1/token?grant_type=password", {
    method: "POST",
    json: { email: user.email, password: user.password },
  });
  assert.equal(session.status, 200, `sign in: ${JSON.stringify(session.body)}`);
  return session.body.access_token;
}

async function insertRows(table, rows) {
  const result = await call(`/rest/v1/${table}`, {
    ...asSecret,
    method: "POST",
    json: rows,
    headers: { Prefer: "return=representation" },
  });
  assert.equal(result.status, 201, `insert ${table}: ${JSON.stringify(result.body)}`);
  return result.body;
}

// A 1x1 PNG.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

function upload(objectPath, { token, bytes = PNG, contentType = "image/png" }) {
  return call(`/storage/v1/object/photos/${objectPath}`, {
    method: "POST",
    token,
    bytes,
    headers: { "Content-Type": contentType },
  });
}

function download(objectPath, token) {
  return call(`/storage/v1/object/authenticated/photos/${objectPath}`, { token });
}

// Storage v1.77 answers most errors with HTTP 400 and the real status in the body
// ({"statusCode": "403" | "404" | "413", ...}), so check the class and the body.
function assertDenied(result, pattern, message) {
  assert.ok(result.status >= 400 && result.status < 500, `${message}: HTTP ${result.status}`);
  assert.match(JSON.stringify(result.body), pattern, message);
}

const users = {};
const companies = {};
const tokens = {};
const photo = () => `companies/${companies.one}/e2e-${runId}.png`;
const runId = randomUUID();

before(async () => {
  users.ownerOne = await createUser("owner-one");
  users.ownerTwo = await createUser("owner-two");
  users.staff = await createUser("staff");

  const [one, two] = await insertRows("companies", [
    { slug: `e2e-one-${runId}`, name: { en: "E2E One", ar: "اختبار ١" } },
    { slug: `e2e-two-${runId}`, name: { en: "E2E Two", ar: "اختبار ٢" } },
  ]);
  companies.one = one.id;
  companies.two = two.id;
  await insertRows("memberships", [
    { user_id: users.ownerOne.id, company_id: companies.one, role: "owner" },
    { user_id: users.ownerTwo.id, company_id: companies.two, role: "owner" },
  ]);
  await insertRows("staff_profiles", [{ user_id: users.staff.id, role: "developer" }]);

  tokens.ownerOne = await signIn(users.ownerOne);
  tokens.ownerTwo = await signIn(users.ownerTwo);
  tokens.staffAal1 = await signIn(users.staff);
});

// Cleanup must not fail silently: report anything left behind.
async function cleanup(label, pathname, options) {
  const result = await call(pathname, { ...asSecret, ...options });
  if (result.status >= 300) {
    console.error(
      `cleanup failed (${label}): HTTP ${result.status} ${JSON.stringify(result.body)}`,
    );
  }
  return result;
}

after(async () => {
  // Everything through the APIs with the secret key (Storage blocks direct SQL deletes).
  const ids = [companies.one, companies.two].filter(Boolean);
  if (ids.length > 0) {
    const listed = await cleanup("list photos", "/storage/v1/object/list/photos", {
      method: "POST",
      json: { prefix: `companies/${companies.one}/`, limit: 100 },
    });
    const names = Array.isArray(listed.body)
      ? listed.body.map((o) => `companies/${companies.one}/${o.name}`)
      : [];
    if (names.length > 0) {
      await cleanup("delete photos", "/storage/v1/object/photos", {
        method: "DELETE",
        json: { prefixes: names },
      });
    }
    await cleanup("delete requests", `/rest/v1/requests?company_id=in.(${ids.join(",")})`, {
      method: "DELETE",
    });
    await cleanup("delete companies", `/rest/v1/companies?id=in.(${ids.join(",")})`, {
      method: "DELETE",
    });
  }
  // Deleting a user also removes their memberships, staff profile and MFA factors.
  for (const [label, user] of Object.entries(users)) {
    await cleanup(`delete user ${label}`, `/auth/v1/admin/users/${user.id}`, { method: "DELETE" });
  }
});

const submitArgs = () => ({
  p_company_id: companies.one,
  p_type: "enquiry",
  p_locale: "en",
  p_customer_name: "E2E Visitor",
  p_consent_text_version: "v1",
  p_phone: "+971500000000",
  p_is_test: true,
});

describe("submit_request over the Data API", () => {
  test("anon (publishable key only) is refused", async () => {
    const result = await call("/rest/v1/rpc/submit_request", {
      method: "POST",
      json: submitArgs(),
    });
    assert.equal(result.status, 401);
    assert.equal(result.body.code, "42501");
  });

  test("a signed-in owner is refused", async () => {
    const result = await call("/rest/v1/rpc/submit_request", {
      method: "POST",
      token: tokens.ownerOne,
      json: submitArgs(),
    });
    assert.equal(result.status, 403);
    assert.equal(result.body.code, "42501");
  });

  test("the secret key (api Worker) gets the next number", async () => {
    const result = await call("/rest/v1/rpc/submit_request", {
      ...asSecret,
      method: "POST",
      json: submitArgs(),
    });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal(result.body[0].request_number, 1);
  });

  test("the private schema is not served", async () => {
    const result = await call("/rest/v1/request_counters", {
      ...asSecret,
      headers: { "Accept-Profile": "private" },
    });
    assert.equal(result.status, 406);
    assert.equal(result.body.code, "PGRST106");
  });
});

describe("real sessions and RLS", () => {
  test("an owner's token reads only their own company and requests", async () => {
    const own = await call("/rest/v1/companies?select=id", { token: tokens.ownerOne });
    assert.deepEqual(own.body, [{ id: companies.one }]);
    // Company one has request 1 (from the secret-key test above): its owner sees it ...
    const mine = await call(`/rest/v1/requests?select=number&company_id=eq.${companies.one}`, {
      token: tokens.ownerOne,
    });
    assert.deepEqual(mine.body, [{ number: 1 }]);
    // ... and the other company's owner, asking for exactly that company, gets nothing.
    const theirs = await call(`/rest/v1/requests?select=number&company_id=eq.${companies.one}`, {
      token: tokens.ownerTwo,
    });
    assert.deepEqual(theirs.body, []);
  });

  test("an owner's token cannot insert into another company", async () => {
    const result = await call("/rest/v1/services", {
      method: "POST",
      token: tokens.ownerOne,
      json: { company_id: companies.two, name: { en: "Injected" } },
    });
    assert.equal(result.status, 403);
    assert.equal(result.body.code, "42501");
  });

  test("a staff password session is aal1 and sees no company", async () => {
    assert.equal(claimsOf(tokens.staffAal1).aal, "aal1");
    const result = await call("/rest/v1/companies?select=id", { token: tokens.staffAal1 });
    assert.deepEqual(result.body, []);
  });

  test("after TOTP verification the staff token is aal2 and sees every company", async () => {
    const enrolled = await call("/auth/v1/factors", {
      method: "POST",
      token: tokens.staffAal1,
      json: { factor_type: "totp", friendly_name: `e2e-${runId}` },
    });
    assert.equal(enrolled.status, 200, JSON.stringify(enrolled.body));
    const challenge = await call(`/auth/v1/factors/${enrolled.body.id}/challenge`, {
      method: "POST",
      token: tokens.staffAal1,
      json: {},
    });
    assert.equal(challenge.status, 200, JSON.stringify(challenge.body));
    const verified = await call(`/auth/v1/factors/${enrolled.body.id}/verify`, {
      method: "POST",
      token: tokens.staffAal1,
      json: { challenge_id: challenge.body.id, code: totp(enrolled.body.totp.secret) },
    });
    assert.equal(verified.status, 200, JSON.stringify(verified.body));
    tokens.staffAal2 = verified.body.access_token;

    const claims = claimsOf(tokens.staffAal2);
    assert.equal(claims.aal, "aal2");
    assert.ok(
      claims.amr.some((entry) => entry.method === "totp"),
      "amr records the TOTP step",
    );

    const result = await call(
      `/rest/v1/companies?select=id&id=in.(${companies.one},${companies.two})&order=slug`,
      {
        token: tokens.staffAal2,
      },
    );
    assert.deepEqual(
      result.body.map((row) => row.id),
      [companies.one, companies.two],
    );
  });
});

describe("photos bucket through the Storage API", () => {
  test("an owner can upload to their company folder", async () => {
    const result = await upload(photo(), { token: tokens.ownerOne });
    assert.equal(result.status, 200, JSON.stringify(result.body));
  });

  test("an owner cannot upload to another company's folder", async () => {
    const result = await upload(`companies/${companies.two}/e2e-${runId}.png`, {
      token: tokens.ownerOne,
    });
    assertDenied(result, /row-level security/, "upload to company two");
  });

  test("an owner cannot download or list another company's photos", async () => {
    const downloaded = await download(photo(), tokens.ownerTwo);
    assertDenied(downloaded, /not found/i, "download company one's photo as owner two");
    const listed = await call("/storage/v1/object/list/photos", {
      method: "POST",
      token: tokens.ownerTwo,
      json: { prefix: `companies/${companies.one}/` },
    });
    assert.deepEqual(listed.body, []);
  });

  test("files over 10 MiB are rejected", async () => {
    const result = await upload(`companies/${companies.one}/big-${runId}.png`, {
      token: tokens.ownerOne,
      bytes: Buffer.alloc(10 * 1024 * 1024 + 1),
    });
    assertDenied(result, /EntityTooLarge/, "upload over the bucket limit");
  });

  for (const contentType of ["text/html", "image/svg+xml"]) {
    test(`${contentType} is rejected`, async () => {
      const result = await upload(`companies/${companies.one}/type-${runId}.png`, {
        token: tokens.ownerOne,
        bytes: Buffer.from("<svg onload=alert(1)></svg>"),
        contentType,
      });
      assertDenied(result, /mime type/i, `upload as ${contentType}`);
    });
  }

  test("staff at aal1 cannot download; at aal2 they can, but cannot upload", async () => {
    assert.ok(tokens.staffAal2, "the TOTP test ran first");
    assertDenied(await download(photo(), tokens.staffAal1), /not found/i, "download at aal1");
    assert.equal((await download(photo(), tokens.staffAal2)).status, 200);
    const uploaded = await upload(`companies/${companies.one}/staff-${runId}.png`, {
      token: tokens.staffAal2,
    });
    assertDenied(uploaded, /row-level security/, "upload by staff at aal2");
  });
});
