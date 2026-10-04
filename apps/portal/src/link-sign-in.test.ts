import { describe, expect, it } from "vitest";
import { sameEmail, signInWithLink, type LinkCheckAuth, type PortalAuth } from "./link-sign-in";

const TOKENS = { access_token: "fake-access-token", refresh_token: "fake-refresh-token" };
const HASH = "fake_token_hash_for_tests_0123456789";

function fakes(
  linkEmail: string | undefined,
  options: { verifyFails?: boolean; adoptFails?: boolean } = {},
) {
  const calls: string[] = [];
  const check: LinkCheckAuth = {
    verifyOtp: async ({ token_hash }) => {
      calls.push(`verify ${token_hash}`);
      return options.verifyFails
        ? { data: { user: null, session: null }, error: { code: "otp_expired", status: 403 } }
        : { data: { user: { email: linkEmail }, session: TOKENS }, error: null };
    },
    signOut: async ({ scope }) => {
      calls.push(`check signOut ${scope}`);
    },
  };
  const portal: PortalAuth = {
    setSession: async (tokens) => {
      calls.push(`portal setSession ${tokens.access_token}`);
      return options.adoptFails ? { error: { status: 500 } } : { error: null };
    },
  };
  return { check, portal, calls };
}

describe("signInWithLink", () => {
  it("signs in when the link belongs to the typed email", async () => {
    const { check, portal, calls } = fakes("owner-a@example.com");
    await expect(signInWithLink(check, portal, HASH, " Owner-A@Example.com ")).resolves.toEqual({
      kind: "signed-in",
    });
    expect(calls).toEqual([`verify ${HASH}`, "portal setSession fake-access-token"]);
  });

  it("refuses a link sent to another email, and never gives the portal that session", async () => {
    const { check, portal, calls } = fakes("owner-b@example.com");
    await expect(signInWithLink(check, portal, HASH, "owner-a@example.com")).resolves.toEqual({
      kind: "other-account",
    });
    expect(calls).toEqual([`verify ${HASH}`, "check signOut local"]);
  });

  it("refuses a link whose account has no email", async () => {
    const { check, portal, calls } = fakes(undefined);
    await expect(signInWithLink(check, portal, HASH, "owner-a@example.com")).resolves.toEqual({
      kind: "other-account",
    });
    expect(calls).not.toContain("portal setSession fake-access-token");
  });

  it("passes on Supabase's error for a used or expired link", async () => {
    const { check, portal, calls } = fakes("owner-a@example.com", { verifyFails: true });
    await expect(signInWithLink(check, portal, HASH, "owner-a@example.com")).resolves.toEqual({
      kind: "failed",
      error: { code: "otp_expired", status: 403 },
    });
    expect(calls).toEqual([`verify ${HASH}`]);
  });
});

describe("signInWithLink when the portal cannot take the session", () => {
  it("revokes the new session instead of leaving it live", async () => {
    const { check, portal, calls } = fakes("owner-a@example.com", { adoptFails: true });
    await expect(signInWithLink(check, portal, HASH, "owner-a@example.com")).resolves.toEqual({
      kind: "failed",
      error: { status: 500 },
    });
    expect(calls).toEqual([
      `verify ${HASH}`,
      "portal setSession fake-access-token",
      "check signOut local",
    ]);
  });
});

describe("sameEmail", () => {
  it("ignores case and surrounding spaces", () => {
    expect(sameEmail("owner@example.com", " OWNER@example.com ")).toBe(true);
    expect(sameEmail("owner@example.com", "other@example.com")).toBe(false);
    expect(sameEmail(undefined, "owner@example.com")).toBe(false);
  });
});
