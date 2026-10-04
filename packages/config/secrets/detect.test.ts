// Every fake secret is assembled at run time, so this file never contains one and `pnpm
// check:secrets` (which scans it) stays clean.
import { describe, expect, it } from "vitest";
import { findSecrets, isSecretFile } from "./detect.ts";

const join = (...parts: string[]) => parts.join("");
const base64url = (value: string) => Buffer.from(value).toString("base64url");
const jwt = (claims: object) =>
  join(
    base64url('{"alg":"HS256","typ":"JWT"}'),
    ".",
    base64url(JSON.stringify(claims)),
    ".",
    "s".repeat(43),
  );
const dashes = "-----";
const body40 = "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8S9t0";
const PROSE = "The quick brown fox jumps over the lazy dog. ";

/** The fastest of three scans, in milliseconds (the minimum is the least noisy measure). */
function fastestScan(text: string): number {
  let fastest = Number.POSITIVE_INFINITY;
  for (let run = 0; run < 3; run += 1) {
    const started = performance.now();
    findSecrets(text);
    fastest = Math.min(fastest, performance.now() - started);
  }
  return fastest;
}

describe("findSecrets", () => {
  it.each([
    ["Supabase secret key", join("sb_", "secret_", "x".repeat(32))],
    ["Supabase personal access token", join("sb", "p_", "0123456789abcdef".repeat(3))],
    ["Supabase personal access token", join("sb", "p_", "fc_", "0123456789abcdef".repeat(3))],
    ["private key block", join(dashes, "BEGIN PRIVATE KEY", dashes)],
    ["private key block", join(dashes, "BEGIN ENCRYPTED PRIVATE KEY", dashes)],
    ["private key block", join(dashes, "BEGIN DSA PRIVATE KEY", dashes)],
    ["private key block", join(dashes, "BEGIN PGP PRIVATE KEY BLOCK", dashes)],
    ["AWS access key", join("AKIA", "ABCDEFGHIJKLMNOP")],
    ["AWS or R2 secret access key", join("R2_SECRET", "_ACCESS_KEY=", "ab12".repeat(16))],
    ["AWS or R2 secret access key", join("aws_secret", "_access_key = ", body40)],
    ["AWS or R2 secret access key", join("R2_SITES_SECRET", "_ACCESS_KEY: ", "ab12".repeat(16))],
    ["AWS or R2 secret access key", join("secret_access", "_key = ", body40)],
    ["AWS or R2 secret access key", join("secretAccess", 'Key: "', body40, '"')],
    ["GitHub token", join("gh", "p_", "a".repeat(36))],
    ["GitHub fine-grained token", join("github", "_pat_", "A".repeat(22), "_", "b".repeat(59))],
    ["GitHub App installation token", join("gh", "s_", "123456_", "eyJ", "x".repeat(30))],
    ["Cloudflare API token", join("cf", "at_", body40, "1a2b3c4d")],
    ["Cloudflare API token", join("cf", "ut_", body40)],
    ["Cloudflare API token", join("cf", "k_", body40)],
    ["webhook signing secret", join("v1,", "wh", "sec_", "c2VjcmV0c2VjcmV0c2VjcmV0c2VjcmV0")],
    ["DeepL API Free key", join("0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0", ":fx")],
    ["Turnstile secret key", join("TURNSTILE_SECRET", "_KEY=", "0x4AAAAAAA", "b".repeat(24))],
    ["Resend API key", join("re", "_", "abcd1234", "_", "Q".repeat(20))],
    ["Stripe-style live key", join("sk", "_live_", "z".repeat(24))],
    ["Anthropic API key", join("sk-", "ant-api03-", body40, body40)],
    ["npm token", join("np", "m_", "N".repeat(36))],
    ["SUPABASE_DB_PASSWORD value", join("SUPABASE_DB", "_PASSWORD=", "Tr0ub4dor-3-horse")],
    ["SUPABASE_DEV_DB_PASSWORD value", join("SUPABASE_DEV_DB", "_PASSWORD: ", "Tr0ub4dor-3-horse")],
    ["PGPASSWORD value", join("PGPASS", "WORD='", "Tr0ub4dor-3-horse'")],
    ["CLOUDFLARE_API_TOKEN value", join("CLOUDFLARE_API", "_TOKEN=", body40)],
    ["CF_TOKEN_DOMAINS value", join("CF_TOKEN", "_DOMAINS=", body40)],
    ["DEEPL_API_KEY value", join("DEEPL_API", "_KEY=", "0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0")],
    ["DEMO_COOKIE_SECRET value", join("DEMO_COOKIE", "_SECRET=", "c2VjcmV0c2VjcmV0c2VjcmV0")],
    ["cloudflare_api_token value", join("cloudflare_api", "_token = '", body40, "'")],
    [
      "Postgres URL with a password",
      join(
        "postgresql://postgres.ref:",
        "hunter2hunter2",
        "@aws-0-eu-central-1.pooler.supabase.com:5432/postgres",
      ),
    ],
    ["Postgres URL with a password", join("postgres://app:", "postgres", "@db.example.com/app")],
  ])("finds a %s", (label, text) => {
    expect(findSecrets(`const value = "${text}";`)).toContain(label);
  });

  it("finds a legacy service_role key at every base64 alignment", () => {
    // P0-00 found the old regex missed this realistic shape (the role at payload offset 55).
    for (const ref of ["abcdefghijklmnopqrst", "abcdefghijklmnopqrstu", "abcdefghijklmnopqrstuv"]) {
      const key = jwt({ iss: "supabase", ref, role: "service_role", iat: 1, exp: 2 });
      expect(findSecrets(key)).toEqual(["Supabase service_role JWT"]);
    }
  });

  // Inputs of 200–400 KB: big enough that each old quadratic rule took seconds, small enough that
  // six scans stay well inside the test timeout on a slow runner.
  it.each([
    // CF_\w*TOKEN\w* backtracked quadratically: 400 KB took over 20 s.
    ["a long assignment name", `CF_${"TOKEN".repeat(80_000)}`],
    // An unbounded value lookahead rescanned the rest of the run for each name: 100 KB took 3.6 s.
    ["a chain of assignments", "aa=".repeat(100_000)],
    // Every word was a JWT start that scanned to the end: 200 KB took 10 s.
    ["a chain of JWT-like words", "eyJaaaaa-".repeat(25_000)],
    // The brace-matching JWK regex took about 1 s at 80 KB and grew quadratically.
    ["one brace followed by many kty members", `{${'"kty": 1, '.repeat(20_000)}`],
  ])("scans %s in linear time", (_name, crafted) => {
    expect(findSecrets(crafted)).toEqual([]);
    // Compared with ordinary text of the same size on the same machine, not with a fixed time:
    // CI runners are about ten times slower than a laptop. Linear rules take 1–3 times as long on
    // these inputs; each quadratic rule above took hundreds to thousands of times as long.
    const prose = PROSE.repeat(Math.ceil(crafted.length / PROSE.length));
    expect(fastestScan(crafted)).toBeLessThan(20 * fastestScan(prose) + 20);
  });

  describe("JWK private keys", () => {
    const publicKey = { kty: "EC", crv: "P-256", x: "x".repeat(43), y: "y".repeat(43) };
    const privateKey = { ...publicKey, d: "d".repeat(43) };

    it("finds one in JSON and ignores a public key", () => {
      expect(findSecrets(JSON.stringify(privateKey, null, 2))).toEqual(["JWK private key"]);
      expect(findSecrets(JSON.stringify(publicKey))).toEqual([]);
    });

    it("finds one with unquoted members, as Prettier writes it in a .ts file", () => {
      expect(findSecrets(`const key = { kty: "EC", d: "${"d".repeat(43)}" };`)).toEqual([
        "JWK private key",
      ]);
    });

    it("finds one inside a JSON string (escaped quotes)", () => {
      expect(findSecrets(JSON.stringify({ jwk: JSON.stringify(privateKey) }))).toEqual([
        "JWK private key",
      ]);
    });

    it("finds an RSA key with nested other-primes members, and members in sorted order", () => {
      const rsa = {
        d: "d".repeat(683),
        e: "AQAB",
        kty: "RSA",
        n: "n".repeat(683),
        oth: [{ r: "r" }],
      };
      expect(findSecrets(JSON.stringify(rsa))).toEqual(["JWK private key"]);
    });
  });

  it.each([
    ["an anon JWT", jwt({ iss: "supabase", ref: "abc", role: "anon" })],
    [
      "a prefix named in documentation",
      "Cloudflare tokens (`cfat_…`, `cfut_…`), `sbp_…`, `v1,whsec_…`",
    ],
    ["the local stack's database URL", "postgresql://postgres:postgres@127.0.0.1:54322/postgres"],
    ["a placeholder password", "postgresql://postgres.<ref>:<password>@host:5432/postgres"],
    ["a variable password", "postgres://user:${PGPASSWORD}@db.example.com/app"],
    [
      "a URL without a password",
      "postgresql://postgres.ref@aws-0-eu-central-1.pooler.supabase.com",
    ],
    [
      "Cloudflare's test Turnstile secret",
      join("TURNSTILE_SECRET", "_KEY=1x", "0".repeat(32), "AA"),
    ],
    ["an unassigned 0x value", join("0x4AAAAAAA", "b".repeat(24))],
    ["a publishable key", join("sb_publishable_", "x".repeat(32))],
    ["an image digest", `image@sha256:${"e".repeat(64)}`],
    ["a code reference to a key header", 'if (pem.includes("BEGIN RSA PRIVATE KEY")) {'],
    ["supabase-js's own prefix check", 'if (key.startsWith("sb_secret_")) throw new Error()'],
    ["a secret from the workflow's secrets", "CF_DEV_API_TOKEN: ${{ secrets.CF_DEV_API_TOKEN }}"],
    ["a secret from the environment", "PGPASSWORD=$SUPABASE_DEV_DB_PASSWORD psql"],
    ["a secret read in code", "const token = { CLOUDFLARE_API_TOKEN: process.env.CF_TOKEN };"],
    ["an example value", "DEEPL_API_KEY=xxxxxxxxxxxxxxxxxxxxxxxx"],
    // The next line's name isn't the value (\s* used to match the line break).
    ["an empty example value", "DEMO_COOKIE_SECRET=\nGITHUB_APP_PRIVATE_KEY="],
    ["an empty YAML key", "CLOUDFLARE_API_TOKEN:\n  required_permissions_list: Workers"],
    ["a token id", join("CF_API_TOKEN", "_ID=", "0123456789abcdef".repeat(2))],
  ])("ignores %s", (_name, text) => {
    expect(findSecrets(text)).toEqual([]);
  });
});

describe("isSecretFile", () => {
  it.each([".env", "apps/portal/.env.local", ".dev.vars", "apps/api/.dev.vars.production"])(
    "blocks %s",
    (path) => expect(isSecretFile(path)).toBe(true),
  );

  it.each(["apps/api/.dev.vars.example", ".env.example", "docs/env.md", "src/environment.ts"])(
    "allows %s",
    (path) => expect(isSecretFile(path)).toBe(false),
  );
});
