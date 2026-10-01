// Demo gate (P0-04, plan §19.3): optional password per demo host, checked once with PBKDF2 and then
// remembered in a host-only cookie signed with HMAC-SHA-256. Pure Web Crypto, so the same code
// runs in workerd (the router) and in Node (pointer.ts, unit tests).
//
// Stored hash: `pbkdf2$<iterations>$<salt b64url>$<hash b64url>`, PBKDF2-SHA-256, 32-byte hash.
// Cookie value: `<expires epoch s>.<HMAC b64url>`, where the HMAC covers the host, the slug and
// the password salt, so a cookie works on one demo only and a new password invalidates it.

/** `__Host-`: browsers accept it only with Secure, Path=/ and no Domain (one host only). */
export const DEMO_COOKIE = "__Host-demo_auth";
export const UNLOCK_PATH = "/__demo/unlock";
/** How long one unlock lasts. */
export const COOKIE_MAX_AGE_S = 12 * 60 * 60;
/** workerd rejects higher PBKDF2 iteration counts (docs/research/2026-10-01-P0-04-domains.md §4). */
export const PBKDF2_ITERATIONS = 100_000;

const HASH_BYTES = 32;
const SALT_BYTES = 16;
const B64URL = /^[A-Za-z0-9_-]+$/;
const encoder = new TextEncoder();

export type PasswordHash = { iterations: number; salt: string; hash: string };

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Constant-time for equal lengths (workerd's timingSafeEqual is not available in Node). */
function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return difference === 0;
}

/** Parses a stored hash; null when it is not exactly the supported format. */
export function parsePasswordHash(value: unknown): PasswordHash | null {
  if (typeof value !== "string") return null;
  const [scheme, iterations, salt, hash, ...rest] = value.split("$");
  if (scheme !== "pbkdf2" || rest.length > 0 || !salt || !hash) return null;
  if (!B64URL.test(salt) || !B64URL.test(hash)) return null;
  const count = Number(iterations);
  if (!Number.isInteger(count) || count < 10_000 || count > PBKDF2_ITERATIONS) return null;
  if (fromBase64Url(hash).length !== HASH_BYTES) return null;
  return { iterations: count, salt, hash };
}

async function derive(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    HASH_BYTES * 8,
  );
  return new Uint8Array(bits);
}

/** Hashes a new demo password with a random salt (pointer.ts; never in the router). */
export async function hashPassword(
  password: string,
  iterations = PBKDF2_ITERATIONS,
): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const hash = await derive(password, salt, iterations);
  return `pbkdf2$${iterations}$${toBase64Url(salt)}$${toBase64Url(hash)}`;
}

export async function verifyPassword(password: string, stored: PasswordHash): Promise<boolean> {
  const actual = await derive(password, fromBase64Url(stored.salt), stored.iterations);
  return equalBytes(actual, fromBase64Url(stored.hash));
}

/** What a cookie is bound to: one demo host, its site, and the current password. */
export type CookieScope = { host: string; slug: string; passwordSalt: string };

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

function signedText(scope: CookieScope, expires: number): string {
  return `${scope.host}|${scope.slug}|${scope.passwordSalt}|${expires}`;
}

/** Cookie value valid until `nowMs + COOKIE_MAX_AGE_S`. */
export async function signCookie(
  secret: string,
  scope: CookieScope,
  nowMs: number,
): Promise<string> {
  const expires = Math.floor(nowMs / 1000) + COOKIE_MAX_AGE_S;
  const signature = await crypto.subtle.sign(
    "HMAC",
    await hmacKey(secret),
    encoder.encode(signedText(scope, expires)),
  );
  return `${expires}.${toBase64Url(new Uint8Array(signature))}`;
}

/** True when the value was signed with `secret` for this scope and has not expired. */
export async function verifyCookie(
  secret: string,
  value: string,
  scope: CookieScope,
  nowMs: number,
): Promise<boolean> {
  const match = /^(\d{1,12})\.([A-Za-z0-9_-]{43})$/.exec(value);
  if (!match?.[1] || !match[2]) return false;
  const expires = Number(match[1]);
  // crypto.subtle.verify compares in constant time; check the signature before the expiry.
  const valid = await crypto.subtle.verify(
    "HMAC",
    await hmacKey(secret),
    fromBase64Url(match[2]),
    encoder.encode(signedText(scope, expires)),
  );
  return valid && expires * 1000 > nowMs;
}

/** The demo cookie from a Cookie header, or null. */
export function readCookie(header: string | null): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [name, ...value] = part.trim().split("=");
    if (name === DEMO_COOKIE) return value.join("=");
  }
  return null;
}

/** Host-only (no Domain attribute), so one demo's cookie is never sent to another demo. */
export function setCookieHeader(value: string): string {
  return `${DEMO_COOKIE}=${value}; Max-Age=${COOKIE_MAX_AGE_S}; Path=/; HttpOnly; Secure; SameSite=Lax`;
}

/** Shortest acceptable cookie signing secret; a shorter one is treated as missing. */
export const MIN_SECRET_LENGTH = 32;

/** The signing secret if it is long enough to be safe, else null (fail closed). */
export function usableSecret(secret: string | undefined): string | null {
  return secret !== undefined && secret.length >= MIN_SECRET_LENGTH ? secret : null;
}

/** True from the expiry instant on (an expiry is the first moment the demo is gone). */
export function isExpired(expiresAt: number, nowMs: number): boolean {
  return nowMs >= expiresAt;
}

/** Printable ASCII only: URL paths reach the Worker percent-encoded, so nothing else is valid. */
const PRINTABLE_PATH = /^[\x21-\x7e]+$/;

/**
 * A same-site path to return to after unlocking; anything else goes to `/`. Control characters
 * are refused too: browsers strip a tab from `Location`, so `/\t/evil.example` would become
 * `//evil.example` (another site).
 */
export function safeReturnPath(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return "/";
  if (!PRINTABLE_PATH.test(value) || value.includes("\\") || value.length > 1024) return "/";
  return value;
}
