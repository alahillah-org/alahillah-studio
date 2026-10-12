import { describe, expect, it } from "vitest";
import { isSafeLinkUrl, MAX_LINK_URL } from "./links.ts";

describe("isSafeLinkUrl", () => {
  it.each([
    "https://example.com",
    "https://example.com/",
    "https://apps.apple.com/ae/app/id123456789",
    "https://demo.example.ae/path?x=1#top",
    "https://xn--mgbh0fb.xn--mgbaam7a8h/",
  ])("accepts %s", (url) => {
    expect(isSafeLinkUrl(url)).toBe(true);
  });

  it.each([
    ["empty", ""],
    ["http", "http://example.com"],
    ["javascript", "javascript:alert(1)"],
    ["data", "data:text/html,<p>hi</p>"],
    ["mailto", "mailto:a@example.com"],
    ["relative", "/en/contact/"],
    ["protocol-relative", "//example.com"],
    ["credentials", "https://user:pass@example.com"],
    ["user name only", "https://user@example.com"],
    ["localhost", "https://localhost/"],
    ["a .localhost name", "https://app.localhost/"],
    ["IPv4", "https://192.168.1.1/"],
    ["IPv6", "https://[::1]/"],
    ["no dot", "https://intranet/"],
    ["leading space", " https://example.com"],
    ["inner space", "https://exa mple.com"],
    ["tab", "https://example.com/\tx"],
    ["newline", "https://example.com/\nx"],
    ["upper-case scheme trick", "JAVASCRIPT:alert(1)"],
    ["no slashes", "https:evil.com"],
    ["backslashes", "https:\\\\evil.com"],
    ["empty credentials", "https://:@example.com"],
    ["zero-width space in the host", "https://evil\u200b.com"],
    ["bidi override in the path", "https://example.com/\u202efdp.exe"],
    ["escaped host", "https://ex%61mple.com"],
    ["upper-case host", "https://Example.com"],
    ["too long", `https://example.com/${"a".repeat(MAX_LINK_URL)}`],
  ])("refuses %s", (_name, url) => {
    expect(isSafeLinkUrl(url)).toBe(false);
  });

  it("refuses values that are not text", () => {
    expect(isSafeLinkUrl(undefined)).toBe(false);
    expect(isSafeLinkUrl(42)).toBe(false);
  });
});
