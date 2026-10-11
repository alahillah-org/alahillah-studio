import { describe, expect, it, vi } from "vitest";
import { clientKey, unlockAllowed, type Limiter } from "../src/unlock-limit";

/** A stand-in for the Rate Limiting binding: allows `allow` calls per key, then refuses. */
function limiter(allow: number, keys: string[] = []): Limiter {
  const counts = new Map<string, number>();
  return {
    limit: async ({ key }: { key: string }) => {
      keys.push(key);
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      return { success: count <= allow };
    },
  };
}

const failing: Limiter = {
  limit: async () => {
    throw new Error("binding unavailable");
  },
};

describe("unlock rate limit keys (security review L1)", () => {
  it("counts an IPv4 client by its address and an IPv6 client by its /64", () => {
    expect(clientKey("203.0.113.7")).toBe("203.0.113.7");
    expect(clientKey("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe("2001:db8:1:2::/64");
    expect(clientKey("2001:DB8:1:2::99")).toBe("2001:db8:1:2::/64");
    expect(clientKey("2001:0db8:0001::1")).toBe("2001:db8:1:0::/64");
    expect(clientKey("::1")).toBe("0:0:0:0::/64");
    expect(clientKey(null)).toBe("unknown");
  });

  it("puts every address of one /64 on one counter", async () => {
    const client = limiter(5);
    const limits = { client, host: limiter(100) };
    for (let i = 1; i <= 5; i++) {
      expect(await unlockAllowed(limits, "demo.test", `2001:db8:1:2::${i}`)).toBe(true);
    }
    expect(await unlockAllowed(limits, "demo.test", "2001:db8:1:2::ffff")).toBe(false);
  });
});

describe("unlock rate limits per demo host", () => {
  it("refuses a host's attempts past its own limit, whatever the addresses", async () => {
    const limits = { client: limiter(5), host: limiter(3) };
    for (let i = 1; i <= 3; i++) {
      expect(await unlockAllowed(limits, "demo.test", `198.51.100.${i}`)).toBe(true);
    }
    expect(await unlockAllowed(limits, "demo.test", "198.51.100.200")).toBe(false);
    expect(await unlockAllowed(limits, "other.test", "198.51.100.200")).toBe(true);
  });

  it("never sends the address to the per-host counter", async () => {
    const hostKeys: string[] = [];
    await unlockAllowed({ client: limiter(5), host: limiter(5, hostKeys) }, "demo.test", "1.2.3.4");
    expect(hostKeys).toEqual(["demo.test"]);
  });
});

describe("a failing limiter", () => {
  it("lets the attempt through and logs the failure without the address", async () => {
    const lines: string[] = [];
    const spy = vi.spyOn(console, "error").mockImplementation((line: string) => {
      lines.push(line);
    });
    const allowed = await unlockAllowed(
      { client: failing, host: limiter(5) },
      "demo.test",
      "203.0.113.7",
    );
    spy.mockRestore();
    expect(allowed).toBe(true);
    expect(lines.map((line) => JSON.parse(line))).toEqual([
      { event: "rate_limit_failed", hostname: "demo.test", error: "Error: binding unavailable" },
    ]);
    expect(lines.join("")).not.toContain("203.0.113.7");
  });
});
