// Rate limits on the demo unlock (P1-12; security review L1). Each guess costs a PBKDF2 run, so
// attempts are counted before any body is read: per client (an IPv6 client by its /64, which
// one subscriber usually holds whole) and per demo host, so rotating addresses cannot multiply
// the guessing rate. The address is only a counter key and is never logged.
import { log } from "./log";

/** The part of the Rate Limiting binding used here (also imported by Node tests). */
export type Limiter = { limit(options: { key: string }): Promise<{ success: boolean }> };

export type UnlockLimits = { client: Limiter; host: Limiter };

/** The counter key of a client address: IPv4 as is, IPv6 by its first four groups (/64). */
export function clientKey(ip: string | null): string {
  if (ip === null || ip === "") return "unknown";
  if (!ip.includes(":")) return ip;
  const [head = "", tail = ""] = ip.toLowerCase().split("::");
  const front = head === "" ? [] : head.split(":");
  const back = ip.includes("::") ? (tail === "" ? [] : tail.split(":")) : [];
  const groups = ip.includes("::")
    ? [...front, ...Array<string>(Math.max(0, 8 - front.length - back.length)).fill("0"), ...back]
    : front;
  return `${groups
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ""))
    .join(":")}::/64`;
}

/**
 * True when this attempt may go on. If a binding fails the attempt is allowed and the failure
 * logged: an outage of the limiter must not lock every demo (the password is still checked).
 */
export async function unlockAllowed(
  limits: UnlockLimits,
  hostname: string,
  ip: string | null,
): Promise<boolean> {
  try {
    const client = await limits.client.limit({ key: `${hostname}:${clientKey(ip)}` });
    if (!client.success) {
      log("warn", "unlock_rate_limited", { hostname });
      return false;
    }
    const host = await limits.host.limit({ key: hostname });
    if (!host.success) {
      log("warn", "unlock_rate_limited", { hostname });
      return false;
    }
    return true;
  } catch (error) {
    log("error", "rate_limit_failed", { hostname, error: String(error) });
    return true;
  }
}
