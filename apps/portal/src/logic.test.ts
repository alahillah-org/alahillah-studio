import { describe, expect, it } from "vitest";
import { HOME, parseRoute, routeHref, tabOf, type Route } from "./app/route";
import { isUnknownEmail, normalizeCode, otpErrorKey, parseCode } from "./auth/otp";
import { configProblem } from "./env";
import {
  internationalDigits,
  isolateLtr,
  mailtoUrl,
  telUrl,
  whatsappUrl,
} from "./requests/contact";
import { eventLine, filterOf, FILTER_STATUSES, statusActions } from "./requests/model";
import { formatWhen } from "./requests/time";
import { pollInterval, siteStatus, type SiteRow } from "./site/status";

const ID = "0b7a3f8e-6a8c-4d43-9a8e-2f6d2b1c9e10";

describe("routes", () => {
  it.each<[string, string, Route]>([
    ["/", "", HOME],
    ["/requests", "", { name: "requests", filter: "new" }],
    ["/requests", "?filter=done", { name: "requests", filter: "done" }],
    ["/requests", "?filter=active", { name: "requests", filter: "active" }],
    [`/requests/${ID}`, "", { name: "request", id: ID }],
    ["/services", "", { name: "services" }],
    ["/categories", "", { name: "categories" }],
    ["/staff", "", { name: "staff" }],
  ])("reads %s%s", (path, search, route) => {
    expect(parseRoute(path, search)).toEqual(route);
  });

  it.each([
    ["/requests", "?filter=everything"],
    ["/requests/not-a-uuid", ""],
    ["/requests/1/2", ""],
    ["/settings", ""],
    ["/services/x", ""],
  ])("falls back safely for %s%s", (path, search) => {
    const route = parseRoute(path, search);
    expect(route.name).toBe("requests");
  });

  it("writes every route back to a URL it reads again", () => {
    const routes: Route[] = [
      HOME,
      { name: "requests", filter: "done" },
      { name: "request", id: ID },
      { name: "services" },
      { name: "categories" },
      { name: "staff" },
    ];
    for (const route of routes) {
      const url = new URL(routeHref(route), "https://portal.example");
      expect(parseRoute(url.pathname, url.search)).toEqual(route);
    }
  });

  it("puts a request's detail under the Requests tab", () => {
    expect(tabOf({ name: "request", id: ID })).toBe("requests");
    expect(tabOf({ name: "staff" })).toBeNull();
  });
});

describe("request status actions (module registry transitions)", () => {
  it("offers Contacted then Cancelled for a new enquiry or quote", () => {
    expect(statusActions("enquiry", "new")).toEqual(["contacted", "cancelled"]);
    expect(statusActions("quote", "new")).toEqual(["contacted", "cancelled"]);
  });

  it("offers Completed then Cancelled once contacted", () => {
    expect(statusActions("quote", "contacted")).toEqual(["completed", "cancelled"]);
  });

  it.each(["completed", "cancelled"] as const)("offers nothing for a %s request", (status) => {
    expect(statusActions("enquiry", status)).toEqual([]);
  });

  it("never offers going back to New", () => {
    for (const status of ["new", "contacted", "completed", "cancelled"] as const) {
      expect(statusActions("enquiry", status)).not.toContain("new");
    }
  });

  it("files every status under exactly one filter", () => {
    expect(filterOf("new")).toBe("new");
    expect(filterOf("contacted")).toBe("active");
    expect(filterOf("completed")).toBe("done");
    expect(filterOf("cancelled")).toBe("done");
    expect(Object.values(FILTER_STATUSES).flat().sort()).toEqual([
      "cancelled",
      "completed",
      "contacted",
      "new",
    ]);
  });
});

describe("request history lines", () => {
  const base = { id: "e", at: "2026-10-12T08:00:00Z", note: null };
  it("reads the website's first event as 'received'", () => {
    expect(
      eventLine({ ...base, actor_id: null, from_status: null, to_status: "new" }, "me"),
    ).toEqual({ kind: "received", actor: "website" });
  });

  it("tells the user's own changes from a colleague's", () => {
    expect(
      eventLine({ ...base, actor_id: "me", from_status: "new", to_status: "contacted" }, "me"),
    ).toEqual({ kind: "status", to: "contacted", actor: "you", note: null });
    expect(
      eventLine(
        { ...base, actor_id: "other", from_status: null, to_status: null, note: "Hi" },
        "me",
      ),
    ).toEqual({ kind: "note", actor: "team", note: "Hi" });
  });

  it("skips a row it can't read", () => {
    expect(
      eventLine({ ...base, actor_id: "me", from_status: null, to_status: "odd" }, "me"),
    ).toBeNull();
  });
});

describe("WhatsApp and call links", () => {
  it.each([
    ["+971 50 123 4567", "971501234567"],
    ["00971501234567", "971501234567"],
    ["050-123-4567", "971501234567"],
    ["(04) 123 4567", "97141234567"],
    ["+44 20 7946 0958", "442079460958"],
    ["50 123 4567", "971501234567"],
    ["501234567", "971501234567"],
    ["971 50 123 4567", "971501234567"],
  ])("reads %s as %s", (phone, digits) => {
    expect(internationalDigits(phone)).toBe(digits);
  });

  it.each(["", "12", "+0501234567", "abc", "+97150123456789012"])("refuses %j", (phone) => {
    expect(internationalDigits(phone)).toBeNull();
    expect(whatsappUrl(phone, "Hi")).toBeNull();
  });

  it("never guesses a country for a number it can't place", () => {
    // Without a country code and not in a UAE form: no WhatsApp (it would be a stranger)…
    expect(internationalDigits("4 123 4567")).toBeNull();
    expect(whatsappUrl("4 123 4567", "Hi")).toBeNull();
    // …and the call link dials it as typed, with no "+" in front.
    expect(telUrl("4 123 4567")).toBe("tel:41234567");
    expect(telUrl("abc")).toBeNull();
  });

  it("builds mailto: only for a plain address", () => {
    expect(mailtoUrl("sara@example.ae")).toBe("mailto:sara@example.ae");
    expect(mailtoUrl("a@b.co?bcc=x@y.z")).toBeNull();
    expect(mailtoUrl("a@b.co#x")).toBeNull();
    expect(mailtoUrl("a%40b@c.co")).toBeNull();
  });

  it("builds a wa.me link with the message encoded, Arabic included", () => {
    const message = `مرحبًا سارة، بخصوص طلبك ${isolateLtr("QT-0042")}`;
    const url = whatsappUrl("050 123 4567", message);
    expect(url).toBe(`https://wa.me/971501234567?text=${encodeURIComponent(message)}`);
    expect(new URL(url ?? "").searchParams.get("text")).toBe(message);
  });

  it("builds a tel: link with the international number", () => {
    expect(telUrl("050 123 4567")).toBe("tel:+971501234567");
  });

  it("isolates a Latin reference for Arabic text", () => {
    expect(isolateLtr("QT-0042")).toBe("\u2066QT-0042\u2069");
  });
});

describe("formatWhen (Asia/Dubai)", () => {
  const now = new Date("2026-10-12T10:00:00Z");

  it("shows the Dubai date and time, with Western digits in Arabic", () => {
    const at = new Date("2026-10-11T21:30:00Z"); // 01:30 on 12 October in Dubai (UTC+4)
    expect(formatWhen(at, now, "en").absolute).toBe("12 Oct 2026, 1:30 AM");
    const ar = formatWhen(at, now, "ar").absolute;
    expect(ar).toContain("2026");
    expect(ar).toContain("1:30");
    expect(ar).not.toMatch(/[٠-٩]/);
  });

  it("shows how long ago, in each language", () => {
    const at = new Date("2026-10-12T09:55:00Z");
    expect(formatWhen(at, now, "en").relative).toBe("5 minutes ago");
    expect(formatWhen(at, now, "ar").relative).toBe("قبل 5 دقائق");
  });
});

describe("sign-in codes", () => {
  it("maps Supabase Auth errors to message keys", () => {
    expect(otpErrorKey({ code: "otp_expired", status: 403 }, "verify")).toBe("codeInvalid");
    expect(otpErrorKey({ code: "over_email_send_rate_limit", status: 429 }, "send")).toBe(
      "sendTooSoon",
    );
    expect(otpErrorKey({ code: "over_request_rate_limit", status: 429 }, "verify")).toBe(
      "tooManyRequests",
    );
    expect(otpErrorKey({ status: 0 }, "verify")).toBe("network");
    expect(otpErrorKey({ code: "unexpected_failure", status: 500 }, "send")).toBe("sendFailed");
    expect(otpErrorKey({ code: "unexpected_failure", status: 500 }, "verify")).toBe("verifyFailed");
  });

  it("treats an unknown email like a sent code (no account enumeration)", () => {
    expect(isUnknownEmail({ code: "otp_disabled" })).toBe(true);
    expect(isUnknownEmail({ code: "otp_expired" })).toBe(false);
  });

  it("accepts codes typed with Arabic-Indic digits or pasted with spaces", () => {
    expect(normalizeCode("١٢٣ ٤٥٦")).toBe("123456");
    expect(normalizeCode("۱۲۳-۴۵۶")).toBe("123456");
    expect(parseCode(" 123 456 ")).toBe("123456");
  });

  it("accepts the lengths a project can set (6 to 10) and nothing else", () => {
    expect(parseCode("12345678")).toBe("12345678");
    expect(parseCode("12345")).toBeNull();
    expect(parseCode("12345678901")).toBeNull();
    expect(parseCode("https://x.supabase.co/auth/v1/verify?token=abc")).toBeNull();
  });
});

describe("website status", () => {
  const site: SiteRow = {
    id: "s1",
    live_release_id: "r1",
    changes_pending_since: null,
    catalog_version: 4,
    build_catalog_version: 4,
    last_build_status: "succeeded",
    last_build_status_at: "2026-10-02T08:03:46.000Z",
  };

  it("is up to date after a successful build with nothing pending", () => {
    expect(siteStatus(site)).toEqual({ kind: "updated", at: new Date(site.last_build_status_at) });
  });

  it("shows saved changes as pending until a build starts, then updating", () => {
    expect(siteStatus({ ...site, changes_pending_since: "2026-10-02T09:00:00Z" })).toEqual({
      kind: "pending",
    });
    expect(siteStatus({ ...site, last_build_status: "queued" }).kind).toBe("updating");
    expect(siteStatus({ ...site, last_build_status: "building" }).kind).toBe("updating");
  });

  it("shows a failure, and whether a newer change will be retried", () => {
    expect(siteStatus({ ...site, last_build_status: "failed" })).toEqual({
      kind: "failed",
      retryPending: false,
    });
    expect(siteStatus({ ...site, last_build_status: "failed", catalog_version: 5 })).toEqual({
      kind: "failed",
      retryPending: true,
    });
  });

  it("is unpublished before the first release, and none without a site", () => {
    expect(siteStatus({ ...site, live_release_id: null }).kind).toBe("unpublished");
    expect(siteStatus(null).kind).toBe("none");
  });

  it("polls fast only while the website is about to change", () => {
    expect(pollInterval({ kind: "updating" })).toBe(5_000);
    expect(pollInterval({ kind: "pending" })).toBe(5_000);
    expect(pollInterval({ kind: "updated", at: new Date() })).toBe(60_000);
  });
});

describe("configProblem", () => {
  it("accepts the dev project URL, the local stack and a publishable key", () => {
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
