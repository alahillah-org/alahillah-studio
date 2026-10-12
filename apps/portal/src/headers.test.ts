import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, headersFile } from "../headers";
import { headerEnv } from "../vite.config";

const DEV = { supabaseUrl: "https://mrsjqgslrndoyxflrnkq.supabase.co" };

describe("the portal's Content-Security-Policy", () => {
  it("allows scripts from the portal only and data calls to its one Supabase project", () => {
    const csp = contentSecurityPolicy(DEV);
    expect(csp).toContain("script-src 'self';");
    expect(csp).toContain("connect-src 'self' https://mrsjqgslrndoyxflrnkq.supabase.co;");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toMatch(/unsafe-inline|unsafe-eval|wss:|\*/);
  });

  it("names no other origin, the api Worker included (the portal never calls it)", () => {
    const csp = contentSecurityPolicy(DEV);
    expect(csp.match(/https?:\/\/[^\s;]+/g)).toEqual([
      "https://mrsjqgslrndoyxflrnkq.supabase.co",
      "https://mrsjqgslrndoyxflrnkq.supabase.co",
    ]);
  });

  it("allows plain HTTP only for the local stack", () => {
    expect(contentSecurityPolicy({ supabaseUrl: "http://127.0.0.1:54321" })).toContain(
      "connect-src 'self' http://127.0.0.1:54321;",
    );
    expect(() => contentSecurityPolicy({ supabaseUrl: "http://x.supabase.co" })).toThrow();
  });

  it.each([
    "https://x.supabase.co/rest/v1",
    "https://x.supabase.co; script-src *",
    "javascript:alert(1)",
  ])("refuses %j as an origin", (supabaseUrl) => {
    expect(() => contentSecurityPolicy({ supabaseUrl })).toThrow();
  });
});

describe("dist/_headers", () => {
  const file = headersFile(DEV);

  it("makes hashed files immutable and leaves the shell revalidating", () => {
    expect(file).toContain(
      "/assets/*\n  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable",
    );
    expect(file).not.toMatch(/^\/(index\.html|sw\.js)/m);
  });

  it("sends HSTS, noindex and the CSP on every response, each on one short line", () => {
    expect(file).toContain("/*\n  Content-Security-Policy: default-src 'self';");
    expect(file).toContain("  Strict-Transport-Security: max-age=31536000\n");
    expect(file).toContain("  X-Robots-Tag: noindex, nofollow\n");
    for (const line of file.split("\n")) expect(line.length).toBeLessThan(2000);
  });

  it("is only written when the build names a Supabase project", () => {
    expect(headerEnv({})).toBeNull();
    expect(
      headerEnv({ VITE_SUPABASE_URL: DEV.supabaseUrl, VITE_API_URL: "https://api.example" }),
    ).toEqual({ supabaseUrl: DEV.supabaseUrl });
  });
});
