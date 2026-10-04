import { describe, expect, it } from "vitest";
import { MESSAGES } from "./messages";
import {
  configProblem,
  isLinkInput,
  isUnknownEmail,
  normalizeCode,
  otpErrorKey,
  parseSignInInput,
  parseServices,
  parseSite,
  siteStatus,
  toLocalizedName,
  type SiteRow,
} from "./model";

const site: SiteRow = {
  id: "s1",
  live_release_id: "20261002T080000Z-0123456-1-1",
  changes_pending_since: null,
  catalog_version: 4,
  build_catalog_version: 4,
  last_build_status: "succeeded",
  last_build_status_at: "2026-10-02T08:03:46.000Z",
};

describe("siteStatus", () => {
  it("is up to date after a successful build with nothing pending", () => {
    expect(siteStatus(site)).toEqual({ kind: "updated", at: new Date("2026-10-02T08:03:46.000Z") });
  });

  it("shows saved changes as pending until the cron picks them up", () => {
    expect(siteStatus({ ...site, changes_pending_since: "2026-10-02T09:00:00Z" })).toEqual({
      kind: "pending",
    });
  });

  it.each(["queued", "building"])("shows %s as updating", (status) => {
    expect(siteStatus({ ...site, changes_pending_since: "x", last_build_status: status })).toEqual({
      kind: "updating",
    });
  });

  it("shows a failure, and whether a newer change will be retried", () => {
    const failed = { ...site, last_build_status: "failed", changes_pending_since: "x" };
    expect(siteStatus(failed)).toEqual({ kind: "failed", retryPending: false });
    expect(siteStatus({ ...failed, catalog_version: 5 })).toEqual({
      kind: "failed",
      retryPending: true,
    });
  });

  it("is unpublished before the first release, and unknown without a site", () => {
    expect(siteStatus({ ...site, live_release_id: null, last_build_status: "idle" })).toEqual({
      kind: "unpublished",
    });
    expect(siteStatus(null)).toEqual({ kind: "unknown" });
  });
});

describe("toLocalizedName", () => {
  it("trims both names", () => {
    expect(toLocalizedName("  Haircut ", " قص الشعر ")).toEqual({ en: "Haircut", ar: "قص الشعر" });
  });

  it("leaves out an empty Arabic name, so the service is hidden on the Arabic site", () => {
    expect(toLocalizedName("Haircut", "   ")).toEqual({ en: "Haircut" });
  });

  it("allows an Arabic-only name", () => {
    expect(toLocalizedName("", "قص الشعر")).toEqual({ ar: "قص الشعر" });
  });

  it("refuses two empty names", () => {
    expect(toLocalizedName(" ", "")).toBeNull();
  });
});

describe("OTP errors", () => {
  it("maps Supabase Auth errors to message keys", () => {
    expect(otpErrorKey({ code: "otp_expired", status: 403 }, "verify")).toBe("errorCodeInvalid");
    expect(otpErrorKey({ code: "over_email_send_rate_limit", status: 429 }, "send")).toBe(
      "errorTooManyRequests",
    );
    expect(otpErrorKey({ status: 429 }, "verify")).toBe("errorTooManyRequests");
    expect(otpErrorKey({ code: "email_address_not_authorized", status: 400 }, "send")).toBe(
      "errorSendFailed",
    );
    expect(otpErrorKey({ status: 500 }, "verify")).toBe("errorVerifyFailed");
    expect(otpErrorKey({ status: 0 }, "send")).toBe("errorNetwork");
  });

  it("treats an unknown email like a sent code (no account enumeration)", () => {
    expect(isUnknownEmail({ code: "otp_disabled" })).toBe(true);
    expect(isUnknownEmail({ code: "otp_expired" })).toBe(false);
  });

  it("accepts codes typed with Arabic-Indic digits or pasted with spaces", () => {
    expect(normalizeCode("٣٤٥٦٧٨")).toBe("345678");
    expect(normalizeCode("۰۱۲۳۴۵")).toBe("012345");
    expect(normalizeCode(" 123 456\n")).toBe("123456");
  });
});

describe("parseSignInInput", () => {
  const PROJECT = "https://mrsjqgslrndoyxflrnkq.supabase.co";
  const HASH = "fake_token_hash_for_tests_0123456789";

  it("reads a code, typed with any digits", () => {
    expect(parseSignInInput(" ١٢٣٤٥٦ ", PROJECT)).toEqual({ kind: "code", token: "123456" });
  });

  it("reads the one-time token from the default email's sign-in link", () => {
    const link = `${PROJECT}/auth/v1/verify?token=${HASH}&type=magiclink&redirect_to=http://localhost:3000`;
    expect(parseSignInInput(link, PROJECT)).toEqual({ kind: "link", tokenHash: HASH });
  });

  it.each([
    ["another site's link", `https://evil.example.com/auth/v1/verify?token=${HASH}`],
    [
      "another project's link",
      `https://abcdefghijklmnopqrst.supabase.co/auth/v1/verify?token=${HASH}`,
    ],
    ["another path", `${PROJECT}/auth/v1/other?token=${HASH}`],
    ["a link without a token", `${PROJECT}/auth/v1/verify?type=magiclink`],
    ["too few digits", "12345"],
    ["letters", "abcdef"],
  ])("refuses %s", (_label, value) => {
    expect(parseSignInInput(value, PROJECT)).toBeNull();
  });

  it("tells a pasted link from a typed code, so a refused link gets its own message", () => {
    expect(isLinkInput(` https://evil.example.com/auth/v1/verify?token=${HASH}`)).toBe(true);
    expect(isLinkInput("123456")).toBe(false);
  });
});

describe("MESSAGES", () => {
  // The type forces both locales to have every key; this catches an English string pasted into
  // the Arabic messages (or the reverse). The language switch names the OTHER language.
  const ARABIC = /[\u0600-\u06ff]/;
  const sample = (value: string | ((arg: string) => string)) =>
    typeof value === "function" ? value("1") : value;
  const keys = (Object.keys(MESSAGES.en) as (keyof typeof MESSAGES.en)[]).filter(
    (key) => key !== "switchLanguage",
  );

  it.each(keys)("%s is translated", (key) => {
    expect(sample(MESSAGES.en[key]).trim()).not.toBe("");
    expect(sample(MESSAGES.en[key])).not.toMatch(ARABIC);
    expect(sample(MESSAGES.ar[key])).toMatch(ARABIC);
  });

  it("names the other language on the switch", () => {
    expect([MESSAGES.en.switchLanguage, MESSAGES.ar.switchLanguage]).toEqual([
      "العربية",
      "English",
    ]);
  });
});

describe("configProblem", () => {
  it("accepts the dev project URL and a publishable key", () => {
    expect(
      configProblem("https://mrsjqgslrndoyxflrnkq.supabase.co", "sb_publishable_x"),
    ).toBeNull();
    expect(configProblem("http://127.0.0.1:54321", "sb_publishable_x")).toBeNull();
  });

  it("refuses a secret key (it must never reach a browser bundle)", () => {
    expect(configProblem("https://mrsjqgslrndoyxflrnkq.supabase.co", "sb_secret_x")).toBe(
      "VITE_SUPABASE_PUBLISHABLE_KEY",
    );
  });

  it("refuses a missing or foreign URL", () => {
    expect(configProblem(undefined, "sb_publishable_x")).toBe("VITE_SUPABASE_URL");
    expect(configProblem("https://evil.example.com", "sb_publishable_x")).toBe("VITE_SUPABASE_URL");
  });
});

describe("row parsers", () => {
  it("keeps well-formed services and drops the rest", () => {
    expect(
      parseServices([
        { id: "a", name: { en: "Haircut", ar: "قص الشعر" }, sort: 1 },
        { id: "b", name: { en: "Beard trim" }, sort: 2 },
        { id: "c", name: "Haircut", sort: 3 },
        { id: 4, name: { en: "x" }, sort: 4 },
        null,
      ]),
    ).toEqual([
      { id: "a", name: { en: "Haircut", ar: "قص الشعر" }, sort: 1 },
      { id: "b", name: { en: "Beard trim" }, sort: 2 },
    ]);
    expect(parseServices(null)).toEqual([]);
  });

  it("reads a site row, and refuses a malformed one", () => {
    expect(parseSite(site)).toEqual(site);
    expect(parseSite({ ...site, catalog_version: "4" })).toBeNull();
    expect(parseSite(null)).toBeNull();
  });
});
