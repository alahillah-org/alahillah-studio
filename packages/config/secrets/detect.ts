// Rules for scripts/check-no-secrets.mjs (pre-commit hook, `pnpm verify`, CI, portal bundle scan).
// Coverage and known gaps: docs/runbooks/secrets-inventory.md section 9. Formats and sources:
// docs/research/2026-10-04-P1-01-ci-and-tests.md section 5.

/** `.env` and `.dev.vars` files (any suffix) except the committed `*.example` templates. */
export function isSecretFile(path: string): boolean {
  const name = path.replaceAll("\\", "/");
  return (
    /(^|\/)(\.env(\.[\w.-]+)?|\.dev\.vars(\.[\w.-]+)?)$/.test(name) && !name.endsWith(".example")
  );
}

// Prefix formats need a long enough body, so documentation that names a prefix ("cfat_…") passes.
// Generic formats (a 64-hex R2 secret, a 0x… Turnstile secret) are matched only in an assignment.
const PATTERNS: [string, RegExp][] = [
  ["Supabase secret key", /\bsb_secret_[A-Za-z0-9_-]{20,}/],
  ["Supabase personal access token", /\bsbp_[A-Za-z0-9_]{32,}/],
  [
    "private key block",
    /-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED |PGP )?PRIVATE KEY(?: BLOCK)?-----/,
  ],
  ["AWS access key", /\bAKIA[0-9A-Z]{16}\b/],
  [
    "AWS or R2 secret access key",
    // Any spelling of the name with a 40+ character value: R2_SITES_SECRET_ACCESS_KEY (secrets
    // inventory), rclone's secret_access_key, the S3 SDK's secretAccessKey.
    /\b(?:\w{1,40}_)?secret_?access_?key["']?[ \t]*[:=][ \t]*["']?[A-Za-z0-9/+=]{40,}/i,
  ],
  ["GitHub token", /\bgh[pousr]_[A-Za-z0-9]{36,}\b/],
  // Fine-grained personal access tokens (the P0-05 spike's fallback dispatch credential).
  ["GitHub fine-grained token", /\bgithub_pat_[A-Za-z0-9_]{22,}/],
  // GitHub App installation tokens in the stateless format (ghs_<app id>_<JWT>, from 2026-04-27).
  ["GitHub App installation token", /\bghs_[0-9]+_[A-Za-z0-9._-]{20,}/],
  // Account (cfat_), user (cfut_) and global (cfk_) keys: 40 characters plus a checksum.
  ["Cloudflare API token", /\bcf(?:at|ut|k)_[A-Za-z0-9_-]{40,}/],
  ["webhook signing secret", /\bwhsec_[A-Za-z0-9+/=_-]{24,}/],
  ["DeepL API Free key", /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:fx\b/i],
  // Real widget secrets start 0x; Cloudflare's published test secrets start 1x, 2x or 3x.
  ["Turnstile secret key", /\bTURNSTILE_SECRET\w*["']?[ \t]*[:=][ \t]*["']?0x[A-Za-z0-9_-]{20,}/],
  ["Resend API key", /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,}\b/],
  ["Stripe-style live key", /\b(sk|rk)_live_[A-Za-z0-9]{16,}\b/],
  // Developer keys that could be pasted by mistake.
  ["Anthropic API key", /\bsk-ant-[a-z]+\d*-[A-Za-z0-9_-]{40,}/],
  ["npm token", /\bnpm_[A-Za-z0-9]{36}\b/],
];

// Inventory secrets whose values have no recognisable format (passwords, legacy Cloudflare tokens,
// paid DeepL keys), matched only when assigned a literal on the same line. ASSIGNMENT finds any
// short name and its `=` or `:` without consuming the value, so in `x = "PGPASSWORD=…"` the next
// match starts inside x's value. Only a name in SECRET_NAME has its value read (VALUE, from where
// the match ended), so crafted input like `aa=aa=…` costs one short match per name. The value
// class excludes `$`, `<`, `.` and `{`, so `${{ secrets.X }}`, `$VAR`, `<token>` and
// `process.env.X` never match.
const ASSIGNMENT = /\b([A-Za-z][A-Za-z0-9_]{1,80})["']?[ \t]*[:=][ \t]*/g;
const VALUE = /["']?([A-Za-z0-9_+/=:-]{16,256})/y;
const SECRET_NAME =
  /^(?:SUPABASE_(?:\w+_)?DB_PASSWORD|PGPASSWORD|CLOUDFLARE_API_TOKEN|CF_(?:\w+_)?TOKEN(?:_\w+)?|DEEPL_API_KEY|DEMO_COOKIE_SECRET)$/i;

// The lookbehind (not \b) starts a match only at the beginning of a token: with \b every word in
// `eyJa-eyJa-…` was a new start that scanned to the end.
const JWT = /(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{8,}\.(eyJ[A-Za-z0-9_-]{8,})\.[A-Za-z0-9_-]{8,}/g;
// JWK members, quoted, unquoted (Prettier strips the quotes in .ts) or JSON-escaped (\"kty\").
const JWK_KTY = /(?:\\?["'])?\bkty(?:\\?["'])?\s*:/g;
const JWK_PRIVATE = /(?:\\?["'])?\bd(?:\\?["'])?\s*:\s*\\?["'][A-Za-z0-9_-]{16,}/g;
// "kty" and the private "d" sit within a few KB of each other, even in an 8192-bit RSA key.
const JWK_REACH = 8192;
const POSTGRES_URL = /\bpostgres(?:ql)?:\/\/[^\s:/@]+:([^\s@/]+)@([^\s/:?#]+)/g;
const PLACEHOLDER =
  /^(?:\$\{?\w+\}?|<[^>]*>|\[[^\]]*\]|\{[^}]*\}|\*+|x+|\.+|…|password|your[-_]?password|secret)$/i;
const LOCAL_HOST = /^(?:127\.0\.0\.1|localhost|host\.docker\.internal|db|supabase_db_[\w-]+)$/;

/**
 * True when a private "d" member sits near a "kty" member. Both lists come from linear scans and
 * are compared in one pass, so crafted input can't make this slow (a brace-matching regex
 * backtracked quadratically).
 */
function hasPrivateJwk(text: string): boolean {
  const kty = Array.from(text.matchAll(JWK_KTY), (match) => match.index);
  if (kty.length === 0) return false;
  let next = 0;
  for (const { index } of text.matchAll(JWK_PRIVATE)) {
    while (next < kty.length && (kty[next] ?? 0) < index - JWK_REACH) next += 1;
    if (next < kty.length && Math.abs((kty[next] ?? 0) - index) <= JWK_REACH) return true;
  }
  return false;
}

/** Labels of the secret kinds found in `text` (empty when clean). */
export function findSecrets(text: string): string[] {
  const found = new Set<string>();
  for (const [label, pattern] of PATTERNS) {
    if (pattern.test(text)) found.add(label);
  }
  // Decoding catches the role at any base64 alignment (a regex on the encoded form can't).
  for (const [, payload] of text.matchAll(JWT)) {
    const claims = Buffer.from(payload ?? "", "base64url").toString("utf8");
    if (/"role"\s*:\s*"service_role"/.test(claims)) found.add("Supabase service_role JWT");
  }
  if (hasPrivateJwk(text)) found.add("JWK private key");
  for (const match of text.matchAll(ASSIGNMENT)) {
    const name = match[1] ?? "";
    // Token ids (CF_API_TOKEN_ID) aren't secret.
    if (!SECRET_NAME.test(name) || /_ID$/i.test(name)) continue;
    VALUE.lastIndex = match.index + match[0].length;
    const value = VALUE.exec(text)?.[1];
    if (value && !PLACEHOLDER.test(value) && !/^(.)\1*$/.test(value)) found.add(`${name} value`);
  }
  for (const [, password = "", host = ""] of text.matchAll(POSTGRES_URL)) {
    const localDefault = password === "postgres" && LOCAL_HOST.test(host);
    if (!localDefault && !PLACEHOLDER.test(password)) found.add("Postgres URL with a password");
  }
  return [...found];
}
