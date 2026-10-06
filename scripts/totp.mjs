// RFC 6238 TOTP (SHA-1, 6 digits, 30 s), as an authenticator app computes it. For tests and the
// local staff user only (supabase/tests/e2e uses the same algorithm).
import { createHmac } from "node:crypto";

/** Milliseconds until the current 30 s window ends. */
export function msLeftInWindow(now = Date.now()) {
  return 30_000 - (now % 30_000);
}

/** Waits for a fresh window when the current one ends within `margin` ms (a code typed at the
 * very end of its window can expire before the server checks it). */
export async function freshWindow(margin = 4_000) {
  const left = msLeftInWindow();
  if (left < margin) await new Promise((resolve) => setTimeout(resolve, left + 250));
}

export function totp(base32Secret, now = Date.now()) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bytes = [];
  let bits = 0;
  let value = 0;
  for (const char of base32Secret.replace(/=+$/, "").toUpperCase()) {
    const index = alphabet.indexOf(char);
    if (index < 0) throw new Error("TOTP secret is not base32");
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
