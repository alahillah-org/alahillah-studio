import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { hero } from "../hero/index.ts";
import { localize, renderSection, SECTIONS } from "../registry.ts";
import { sampleContext, sampleServices } from "../sample.ts";
import { action, resolveAction } from "./action.tsx";
import { FIELD_ROLE } from "./fields.ts";

const label = { en: "Live demo", ar: "عرض مباشر" };

describe("action kind link (P1-17)", () => {
  it("accepts an https address of a public website", () => {
    expect(action.safeParse({ label, kind: "link", url: "https://example.com" }).success).toBe(
      true,
    );
  });

  it.each([
    ["missing", undefined],
    ["empty", ""],
    ["http", "http://example.com"],
    ["javascript", "javascript:alert(1)"],
    ["data", "data:text/html,hi"],
    ["credentials", "https://user:pass@example.com"],
    ["localhost", "https://localhost"],
  ])("refuses a %s address", (_name, url) => {
    const result = action.safeParse({ label, kind: "link", ...(url === undefined ? {} : { url }) });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["url"]);
  });

  it("refuses a website address on a button that doesn't open a link", () => {
    const result = action.safeParse({ label, kind: "call", url: "javascript:alert(1)" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["url"]);
    // A cleared field is no address.
    expect(action.safeParse({ label, kind: "call", url: "" }).success).toBe(true);
  });

  it("keeps the existing kinds valid without an address (stored designs don't change)", () => {
    for (const kind of ["call", "whatsapp", "email"] as const) {
      expect(action.safeParse({ label, kind }).success).toBe(true);
    }
    expect(action.safeParse({ label, kind: "page", pageId: "contact" }).success).toBe(true);
  });

  it("resolves to the address with the new-tab note, and to nothing when unsafe", () => {
    const ctx = sampleContext("en", "/p");
    expect(
      resolveAction({ label: "Demo", kind: "link", url: "https://example.com/app" }, ctx),
    ).toMatchObject({ href: "https://example.com/app", external: ctx.labels.opensExternal });
    // The editor canvas renders unvalidated edits: a bad address shows no button.
    expect(resolveAction({ label: "Demo", kind: "link", url: "javascript:alert(1)" }, ctx)).toBe(
      null,
    );
    expect(resolveAction({ label: "Demo", kind: "link" }, ctx)).toBe(null);
  });
});

describe("a Hero link button", () => {
  const render = (locale: "en" | "ar") => {
    const section = localize(
      {
        type: "Hero",
        props: {
          id: "home-hero",
          ...hero.defaultProps,
          secondaryAction: { label, kind: "link", url: "https://example.com" },
        },
      },
      locale,
    );
    return section ? renderToStaticMarkup(renderSection(section, sampleContext(locale, "/p"))) : "";
  };

  it("opens the website in a new tab without opener or referrer, announced in English", () => {
    const html = render("en");
    const link = /<a [^>]*href="https:\/\/example\.com"[^>]*>.*?<\/a>/.exec(html)?.[0] ?? "";
    expect(link).toContain('target="_blank"');
    expect(link).toContain('rel="noopener noreferrer"');
    expect(link).toContain("Live demo");
    expect(link).toContain('<span class="sr-only"> (opens another website in a new tab)</span>');
    // The arrow points towards the reading direction: mirrored in Arabic.
    expect(link).toMatch(/<svg [^>]*class="[^"]*rtl:-scale-x-100[^"]*" aria-hidden="true"/);
  });

  it("is announced in Arabic on Arabic pages", () => {
    const link = /<a [^>]*href="https:\/\/example\.com"[^>]*>.*?<\/a>/.exec(render("ar"))?.[0];
    expect(link).toContain("عرض مباشر");
    expect(link).toContain("(يفتح موقعًا آخر في علامة تبويب جديدة)");
    expect(link).toContain('rel="noopener noreferrer"');
  });

  it("leaves the other buttons as they were (no target or rel)", () => {
    const call = /<a [^>]*href="tel:[^"]*"[^>]*>/.exec(render("en"))?.[0] ?? "";
    expect(call).not.toContain("target=");
    expect(call).not.toContain("rel=");
  });
});

describe("every section's buttons (security review P1-17 L2)", () => {
  /** Props whose Puck field is an action (it has the link address field). */
  const actionProps = SECTIONS.flatMap((section) =>
    Object.entries(section.fields)
      .filter(
        ([, field]) =>
          field.type === "object" &&
          field.objectFields["url"]?.metadata?.[FIELD_ROLE] === "linkUrl",
      )
      .map(([prop]) => [section.type, prop] as const),
  );

  it("finds the sections with buttons", () => {
    expect(actionProps.map(([type, prop]) => `${type}.${prop}`)).toEqual(
      expect.arrayContaining(["Header.action", "Hero.primaryAction", "CTABand.secondaryAction"]),
    );
  });

  it.each(actionProps)(
    "%s.%s opens a link in a new tab without opener or referrer",
    (type, prop) => {
      const section = SECTIONS.find((candidate) => candidate.type === type);
      // ServiceDetail renders on a service's own page only.
      const ctx = { ...sampleContext("en", "/p"), currentService: sampleServices("en")[0] };
      const localized = localize(
        {
          type,
          props: {
            id: "s1",
            ...section?.defaultProps,
            [prop]: { label, kind: "link", url: "https://example.com/x" },
          },
        },
        "en",
      );
      const html = localized ? renderToStaticMarkup(renderSection(localized, ctx)) : "";
      const links = html.match(/<a [^>]*href="https:\/\/example\.com\/x"[^>]*>/g) ?? [];
      expect(links.length).toBeGreaterThan(0);
      for (const link of links) {
        expect(link).toContain('target="_blank"');
        expect(link).toContain('rel="noopener noreferrer"');
      }
    },
  );
});
