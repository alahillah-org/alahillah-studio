import { localizedText } from "@alahillah/engine";
import { LOCALES, type Locale } from "@alahillah/i18n";
import { MODULE_KEYS, MODULES } from "@alahillah/modules";
import type { Field, Fields } from "@puckeditor/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { defineSection, type SectionModule } from "./core/define.ts";
import { daysLabel, timeLabel } from "./core/hours.tsx";
import {
  bilingualSpec,
  getSection,
  localize,
  paletteFor,
  renderSection,
  SECTIONS,
  sectionRegistry,
} from "./registry.ts";
import { sampleContext, sampleServices } from "./sample.ts";

const stored = (section: SectionModule, props: Record<string, unknown> = {}) => ({
  type: section.type,
  props: { id: `${section.type.toLowerCase()}-1`, ...section.defaultProps, ...props },
});

function ctxFor(locale: Locale) {
  return { ...sampleContext(locale, "/placeholders"), currentService: sampleServices(locale)[0] };
}

function render(section: SectionModule, locale: Locale, props: Record<string, unknown> = {}) {
  const localized = localize(stored(section, props), locale);
  return localized ? renderToStaticMarkup(renderSection(localized, ctxFor(locale))) : null;
}

describe("every section (acceptance criterion 1)", () => {
  it("has a unique type, version 1, variants and is registered with the engine", () => {
    expect(SECTIONS.map((section) => section.type)).toEqual([
      "Header",
      "Hero",
      "About",
      "ServicesGrid",
      "ServiceDetail",
      "Gallery",
      "Testimonials",
      "TrustStrip",
      "FAQ",
      "HoursContactMap",
      "ContactForm",
      "QuoteForm",
      "CTABand",
      "Footer",
    ]);
    for (const section of SECTIONS) {
      expect(section.version, section.type).toBe(1);
      expect(section.variants.length, section.type).toBeGreaterThan(0);
      expect(sectionRegistry.current(section.type), section.type).toBe(1);
    }
  });

  it.each(SECTIONS.map((section) => [section.type, section] as const))(
    "%s: valid defaults, a Puck field for every prop, invalid props refused",
    (_type, section) => {
      const props = stored(section).props;
      expect(section.schema.safeParse(props).error).toBeUndefined();
      expect(sectionRegistry.validate(section.type, props)).toEqual([]);
      expect(Object.keys(section.fields).sort()).toEqual(
        Object.keys(section.schema.shape)
          .filter((key) => key !== "id" && key !== "_v")
          .sort(),
      );
      // Readable errors: unknown props, a wrong version, an unknown variant.
      expect(sectionRegistry.validate(section.type, { ...props, colour: "red" })).toEqual([
        '(props): Unrecognized key: "colour"',
      ]);
      expect(section.schema.safeParse({ ...props, _v: 2 }).success).toBe(false);
      expect(section.schema.safeParse({ ...props, variant: "nope" }).success).toBe(false);
      // A required prop (anything that does not accept undefined) missing.
      const required = Object.keys(section.schema.shape).find(
        (key) => key !== "id" && key !== "_v" && !section.optionalText.includes(key),
      );
      if (required) {
        const without: Record<string, unknown> = { ...props };
        delete without[required];
        expect(section.schema.safeParse(without).success, required).toBe(false);
      }
    },
  );

  it.each(
    SECTIONS.flatMap((section) =>
      section.variants.flatMap((variant) =>
        LOCALES.map((locale) => [section.type, variant, locale] as const),
      ),
    ),
  )("%s (%s) renders in %s", (type, variant, locale) => {
    const section = getSection(type);
    if (!section) throw new Error(type);
    const html = render(section, locale, { variant }) ?? "";
    expect(html.length).toBeGreaterThan(100);
    // Landmarks: header/footer elements, or a section labelled by a heading that exists.
    const label = /<section[^>]*aria-labelledby="([^"]+)"/.exec(html)?.[1];
    if (label) expect(html).toContain(`id="${label}"`);
    else expect(html).toMatch(/^<(header|footer)/);
  });
});

/** The zod schema under optional wrappers. */
function unwrap(schema: z.ZodType): z.ZodType {
  return schema instanceof z.ZodOptional ? unwrap(schema.unwrap() as z.ZodType) : schema;
}

/** ADR-0010 condition 8: a field is translated exactly when its schema is `{ en, ar }` text. */
function checkFields(fields: Fields, shape: Record<string, z.ZodType>, path: string) {
  for (const [name, field] of Object.entries(fields) as [string, Field][]) {
    const schema = unwrap(shape[name] ?? z.never());
    const where = `${path}.${name}`;
    const spec = bilingualSpec({ [name]: field })[name];
    if (field.type === "array") {
      expect(schema, where).toBeInstanceOf(z.ZodArray);
      const element = unwrap((schema as z.ZodArray<z.ZodType>).element);
      checkFields(
        field.arrayFields as Fields,
        (element as z.ZodObject).shape as Record<string, z.ZodType>,
        where,
      );
    } else if (field.type === "object") {
      checkFields(
        field.objectFields as Fields,
        (schema as z.ZodObject).shape as Record<string, z.ZodType>,
        where,
      );
    } else if (spec?.kind === "text") {
      expect(schema === localizedText, `${where} is translated, so it must be { en, ar }`).toBe(
        true,
      );
    } else {
      expect(schema === localizedText, `${where} is shared, so it must not be { en, ar }`).toBe(
        false,
      );
    }
  }
}

describe("bilingual spec (ADR-0010 conditions 2 and 8)", () => {
  it.each(SECTIONS.map((section) => [section.type, section] as const))(
    "%s: translated fields are exactly the { en, ar } props",
    (type, section) => {
      checkFields(section.fields, section.schema.shape as Record<string, z.ZodType>, type);
    },
  );

  it("derives arrays, objects and shared text", () => {
    const gallery = getSection("Gallery");
    expect(gallery && bilingualSpec(gallery.fields)).toEqual({
      heading: { kind: "text" },
      intro: { kind: "text" },
      items: {
        kind: "array",
        item: {
          // A changed photo starts its other-language alt empty (P1-17).
          photo: { kind: "object", fields: { alt: { kind: "text" } }, identity: "photoId" },
          caption: { kind: "text" },
        },
      },
    });
  });
});

describe("missing Arabic (acceptance criterion 4)", () => {
  const section = (type: string) => {
    const found = getSection(type);
    if (!found) throw new Error(type);
    return found;
  };

  it("hides a gallery photo whose alt text has no Arabic, on Arabic pages only", () => {
    const gallery = section("Gallery");
    const items = [
      { id: "a", photo: { photoId: "placeholder:gallery-1", alt: { en: "Kitchen", ar: "مطبخ" } } },
      { id: "b", photo: { photoId: "placeholder:gallery-2", alt: { en: "English only" } } },
    ];
    expect(render(gallery, "ar", { items })).not.toContain("gallery-2.svg");
    expect(render(gallery, "en", { items })).toContain("gallery-2.svg");
  });

  it("hides an FAQ question without an Arabic answer, and the FAQ when nothing is left", () => {
    const faq = section("FAQ");
    const items = [
      { id: "a", question: { en: "Q1", ar: "س1" }, answer: { en: "A1", ar: "ج1" } },
      { id: "b", question: { en: "Q2", ar: "س2" }, answer: { en: "English only" } },
    ];
    const html = render(faq, "ar", { items }) ?? "";
    expect(html).toContain("س1");
    expect(html).not.toContain("س2");
    expect(render(faq, "ar", { items: [items[1]] })).toBe("");
  });

  it("hides an optional intro but keeps the section", () => {
    const html = render(section("ServicesGrid"), "ar", { intro: { en: "English only" } }) ?? "";
    expect(html).toContain("خدماتنا");
    expect(html).not.toContain("English only");
  });

  it("shows no services section when nothing matches in this language", () => {
    const grid = section("ServicesGrid");
    expect(render(grid, "en", { source: { category: "no-such-category" } })).toBe("");
  });

  it("never shows a service without an Arabic name on Arabic pages", () => {
    const html = render(section("ServicesGrid"), "ar", { source: "all" }) ?? "";
    expect(html).not.toContain("pest-control");
    expect(render(section("ServicesGrid"), "en", { source: "all" })).toContain("pest-control");
  });
});

describe("palette and modules (acceptance criterion 5)", () => {
  const types = (modules: Record<string, { enabled: boolean }>) =>
    paletteFor(modules).map((section) => section.type);

  it("hides sections whose module is off", () => {
    const display = types({ display: { enabled: true } });
    expect(display).toContain("Hero");
    expect(display).not.toContain("ServicesGrid");
    expect(display).not.toContain("QuoteForm");
    const services = types({ services: { enabled: true } });
    expect(services).toContain("ServicesGrid");
    expect(services).toContain("ServiceDetail");
    expect(services).not.toContain("QuoteForm");
    expect(types({ services: { enabled: true }, quotes: { enabled: true } })).toContain(
      "QuoteForm",
    );
  });

  it("agrees with the module registry: each module lists the sections that require it", () => {
    for (const key of MODULE_KEYS) {
      const module = MODULES[key];
      for (const type of module.sections) {
        const section = getSection(type);
        // Later phases' sections (booking, catalog, orders) are not built yet.
        if (module.availableFrom > 1) continue;
        expect(section, `${key} lists ${type}`).toBeDefined();
        expect(section?.requiresModules, type).toEqual(module.alwaysOn ? [] : [key]);
      }
    }
    for (const section of SECTIONS) {
      const listedBy = MODULE_KEYS.filter((key) => MODULES[key].sections.includes(section.type));
      expect(listedBy, section.type).toHaveLength(1);
    }
  });
});

describe("hours", () => {
  it("formats days and times per language with Western digits", () => {
    expect(daysLabel(["sat", "sun", "mon", "tue", "wed", "thu"], "en")).toBe("Saturday – Thursday");
    expect(daysLabel(["fri"], "ar")).toBe("الجمعة");
    expect(timeLabel("08:00", "en")).toBe("8:00 AM");
    expect(timeLabel("20:00", "ar")).toMatch(/^8:00\s?م$/);
  });
});

describe("superseded sections (plan §13.3 major visual)", () => {
  it("are hidden from the palette and say which section replaces them", () => {
    const convert = (props: Record<string, unknown>) => ({ ...props, layout: "new" });
    const old = defineSection({
      type: "NoteV1Test",
      version: 1,
      label: "Note",
      category: "content",
      schema: z.object({ id: z.string(), _v: z.number() }),
      defaultProps: { _v: 1 },
      fields: {},
      supersededBy: { type: "NoteV2Test", convert },
      Component: () => null,
    });
    expect(old.hidden).toBe(true);
    expect(old.supersededBy?.type).toBe("NoteV2Test");
    expect(old.supersededBy?.convert({ id: "a" })).toEqual({ id: "a", layout: "new" });
    // Nothing in the Phase 1 library is superseded yet.
    expect(SECTIONS.filter((section) => section.supersededBy !== null)).toEqual([]);
  });
});
