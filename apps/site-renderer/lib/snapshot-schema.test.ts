import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseSnapshot } from "./snapshot-schema";

const fixture = JSON.parse(
  readFileSync(new URL("../fixtures/sample-snapshot.json", import.meta.url), "utf8"),
) as Record<string, unknown> & { pages: Record<string, unknown>[] };

function sample() {
  return structuredClone(fixture);
}

describe("parseSnapshot", () => {
  it("accepts the sample snapshot", () => {
    const snapshot = parseSnapshot(sample());
    expect(snapshot.site.slug).toBe("sample");
    expect(snapshot.pages.map((p) => p.id)).toEqual(["home", "about"]);
  });

  it("rejects unknown keys so typos fail the build", () => {
    expect(() => parseSnapshot({ ...sample(), extra: true })).toThrow(/Invalid site snapshot/);
  });

  it.each(["../other", "Sample", "a/b", "", "-x"])("rejects site slug %j", (slug) => {
    const json = sample();
    (json.site as { slug: string }).slug = slug;
    expect(() => parseSnapshot(json)).toThrow(/slug/);
  });

  it.each(["../about", "About", "about/", "/about", "a//b", "عن"])(
    "rejects page slug %j",
    (slug) => {
      const json = sample();
      (json.pages[1] as { slug: { en: string } }).slug.en = slug;
      expect(() => parseSnapshot(json)).toThrow(/slug/);
    },
  );

  it("reserves the 404 slug for the not-found page", () => {
    const json = sample();
    (json.pages[1] as { slug: { en: string } }).slug.en = "404";
    expect(() => parseSnapshot(json)).toThrow(/reserved/);
  });

  it("rejects duplicate page slugs in one locale", () => {
    const json = sample();
    (json.pages[1] as { slug: { ar: string } }).slug.ar = "";
    expect(() => parseSnapshot(json)).toThrow(/duplicate slug/);
  });

  it("rejects duplicate page ids", () => {
    const json = sample();
    (json.pages[1] as { id: string }).id = "home";
    expect(() => parseSnapshot(json)).toThrow(/duplicate id/);
  });

  it("only accepts placeholder images shipped with the renderer", () => {
    const json = sample();
    const hero = (json.pages[0] as { puck: { content: { props: { image: { src: string } } }[] } })
      .puck.content[0];
    if (!hero) throw new Error("fixture changed");
    hero.props.image.src = "https://example.com/tracker.svg";
    expect(() => parseSnapshot(json)).toThrow(/src/);
  });

  it("rejects an unknown section type", () => {
    const json = sample();
    (json.pages[0] as { puck: { content: unknown[] } }).puck.content.push({
      type: "Script",
      props: { id: "x", _v: 1 },
    });
    expect(() => parseSnapshot(json)).toThrow(/Invalid site snapshot/);
  });
});
