import { describe, expect, it } from "vitest";
import { merge, project, type BilingualSchema, type ComponentData, type PageData } from "./index";

const schema: BilingualSchema = {
  root: { title: { kind: "text" } },
  components: {
    Hero: { title: { kind: "text" }, subtitle: { kind: "text" } },
    FAQ: {
      heading: { kind: "text" },
      items: { kind: "array", item: { question: { kind: "text" }, answer: { kind: "text" } } },
    },
    Columns: { left: { kind: "slot" }, right: { kind: "slot" } },
  },
};

function fixture(): PageData {
  return {
    root: { props: { title: { en: "Home", ar: "الرئيسية" } } },
    content: [
      {
        type: "Hero",
        props: {
          id: "hero-1",
          variant: "centered",
          title: { en: "Clean homes", ar: "منازل نظيفة" },
          subtitle: { en: "Call 04 123 4567", ar: "اتصل على 04 123 4567" },
        },
      },
      {
        type: "FAQ",
        props: {
          id: "faq-1",
          heading: { en: "Questions", ar: "أسئلة" },
          items: [
            {
              id: "q1",
              question: { en: "Price?", ar: "السعر؟" },
              answer: { en: "<p>From AED 150</p>", ar: "<p>من 150 درهم</p>" },
            },
            {
              id: "q2",
              question: { en: "Hours?", ar: "المواعيد؟" },
              answer: { en: "<p>9 to 5</p>", ar: "<p>من 9 إلى 5</p>" },
            },
          ],
        },
      },
      {
        type: "Columns",
        props: {
          id: "cols-1",
          left: [
            {
              type: "Hero",
              props: {
                id: "hero-nested",
                variant: "split",
                title: { en: "Nested", ar: "متداخل" },
                subtitle: { en: "Inside", ar: "بالداخل" },
              },
            },
          ],
          right: [],
        },
      },
    ],
  };
}

let counter = 0;
const createId = () => `new-${++counter}`;

describe("project", () => {
  it("returns single-locale strings for every text prop, including arrays, slots and root", () => {
    const ar = project(fixture(), "ar", schema);
    expect(ar.root.props).toEqual({ title: "الرئيسية" });
    expect(ar.content[0]?.props).toEqual({
      id: "hero-1",
      variant: "centered",
      title: "منازل نظيفة",
      subtitle: "اتصل على 04 123 4567",
    });
    expect(ar.content[1]?.props["items"]).toEqual([
      { id: "q1", question: "السعر؟", answer: "<p>من 150 درهم</p>" },
      { id: "q2", question: "المواعيد؟", answer: "<p>من 9 إلى 5</p>" },
    ]);
    const nested = ar.content[2]?.props["left"];
    expect(nested).toEqual([
      {
        type: "Hero",
        props: { id: "hero-nested", variant: "split", title: "متداخل", subtitle: "بالداخل" },
      },
    ]);
  });

  it("projects a missing locale to an empty string, never to the other language", () => {
    const doc = fixture();
    const hero = doc.content[0];
    if (!hero) throw new Error("fixture has no hero");
    hero.props["title"] = { en: "Only English" };
    expect(project(doc, "ar", schema).content[0]?.props["title"]).toBe("");
  });

  it("does not mutate its input", () => {
    const doc = fixture();
    const before = structuredClone(doc);
    project(doc, "ar", schema);
    expect(doc).toEqual(before);
  });
});

describe("merge", () => {
  it("round-trips: merging an unedited projection returns the same document", () => {
    for (const locale of ["en", "ar"] as const) {
      const doc = fixture();
      expect(merge(doc, project(doc, locale, schema), locale, schema, createId)).toEqual(doc);
    }
  });

  it("editing Arabic changes only Arabic, never English", () => {
    const doc = fixture();
    const edited = project(doc, "ar", schema);
    const hero = edited.content[0];
    if (!hero) throw new Error("no hero");
    hero.props["title"] = "عنوان جديد";
    edited.root.props = { title: "صفحة" };

    const merged = merge(doc, edited, "ar", schema, createId);
    expect(merged.content[0]?.props["title"]).toEqual({ en: "Clean homes", ar: "عنوان جديد" });
    expect(merged.root.props).toEqual({ title: { en: "Home", ar: "صفحة" } });
  });

  it("keeps each array item's other language when items are reordered", () => {
    const doc = fixture();
    const edited = project(doc, "ar", schema);
    const faq = edited.content[1];
    if (!faq) throw new Error("no faq");
    const items = faq.props["items"];
    if (!Array.isArray(items)) throw new Error("items is not an array");
    faq.props["items"] = [...items].reverse();

    const merged = merge(doc, edited, "ar", schema, createId);
    expect(merged.content[1]?.props["items"]).toEqual([
      {
        id: "q2",
        question: { en: "Hours?", ar: "المواعيد؟" },
        answer: { en: "<p>9 to 5</p>", ar: "<p>من 9 إلى 5</p>" },
      },
      {
        id: "q1",
        question: { en: "Price?", ar: "السعر؟" },
        answer: { en: "<p>From AED 150</p>", ar: "<p>من 150 درهم</p>" },
      },
    ]);
  });

  it("gives a duplicated array item a new id and copies the source's other language", () => {
    const doc = fixture();
    const edited = project(doc, "en", schema);
    const faq = edited.content[1];
    const items = faq?.props["items"];
    if (!faq || !Array.isArray(items)) throw new Error("no faq items");
    faq.props["items"] = [items[0], { ...items[0], question: "Price again?" }, items[1]];

    const merged = merge(doc, edited, "en", schema, () => "dup-id");
    const mergedItems = merged.content[1]?.props["items"];
    expect(mergedItems).toEqual([
      expect.objectContaining({ id: "q1" }),
      {
        id: "dup-id",
        question: { en: "Price again?", ar: "السعر؟" },
        answer: { en: "<p>From AED 150</p>", ar: "<p>من 150 درهم</p>" },
      },
      expect.objectContaining({ id: "q2" }),
    ]);
  });

  it("stores a new component's text in the active locale and leaves the other locale empty", () => {
    const doc = fixture();
    const edited = project(doc, "ar", schema);
    edited.content.push({
      type: "Hero",
      props: { id: "hero-new", variant: "centered", title: "جديد", subtitle: "" },
    });

    const merged = merge(doc, edited, "ar", schema, createId);
    expect(merged.content[3]?.props).toEqual({
      id: "hero-new",
      variant: "centered",
      title: { en: "", ar: "جديد" },
      subtitle: { en: "", ar: "" },
    });
  });

  it("finds a component moved into a slot by id and keeps its other language", () => {
    const doc = fixture();
    const edited = project(doc, "ar", schema);
    const [hero, faq, cols] = edited.content;
    if (!hero || !faq || !cols) throw new Error("fixture shape changed");
    edited.content = [faq, cols];
    cols.props["right"] = [hero];

    const merged = merge(doc, edited, "ar", schema, createId);
    expect(merged.content.map((c) => c.props.id)).toEqual(["faq-1", "cols-1"]);
    const right = merged.content[1]?.props["right"];
    expect(right).toEqual([
      expect.objectContaining({
        type: "Hero",
        props: expect.objectContaining({
          id: "hero-1",
          title: { en: "Clean homes", ar: "منازل نظيفة" },
        }),
      }),
    ]);
  });

  it("takes shared (non-text) props like variant from the edited data", () => {
    const doc = fixture();
    const edited = project(doc, "ar", schema);
    const hero = edited.content[0];
    if (!hero) throw new Error("no hero");
    hero.props["variant"] = "split";

    expect(merge(doc, edited, "ar", schema, createId).content[0]?.props["variant"]).toBe("split");
  });

  it("drops deleted components", () => {
    const doc = fixture();
    const edited = project(doc, "en", schema);
    edited.content = edited.content.slice(1);
    expect(merge(doc, edited, "en", schema, createId).content.map((c) => c.props.id)).toEqual([
      "faq-1",
      "cols-1",
    ]);
  });

  it("does not mutate its inputs", () => {
    const doc = fixture();
    const edited = project(doc, "ar", schema);
    const before = structuredClone({ doc, edited });
    merge(doc, edited, "ar", schema, createId);
    expect({ doc, edited }).toEqual(before);
  });
});

describe("merge: inputs the code review found lossy", () => {
  it("editing English changes only English, never Arabic", () => {
    const doc = fixture();
    const edited = project(doc, "en", schema);
    const hero = edited.content[0];
    if (!hero) throw new Error("no hero");
    hero.props["title"] = "New English";

    const merged = merge(doc, edited, "en", schema, createId);
    expect(merged.content[0]?.props["title"]).toEqual({ en: "New English", ar: "منازل نظيفة" });
  });

  it("keeps the other language of array items that have no id, and adds no ids", () => {
    const doc: PageData = {
      root: {},
      content: [
        {
          type: "FAQ",
          props: {
            id: "faq",
            heading: { en: "Q", ar: "س" },
            items: [
              { question: { en: "a", ar: "أ" }, answer: { en: "x", ar: "س" } },
              { question: { en: "b", ar: "ب" }, answer: { en: "y", ar: "ص" } },
            ],
          },
        },
      ],
    };
    expect(merge(doc, project(doc, "en", schema), "en", schema, createId)).toEqual(doc);

    const edited = project(doc, "en", schema);
    const items = edited.content[0]?.props["items"];
    if (!Array.isArray(items) || !items[1]) throw new Error("no items");
    items[1] = { ...items[1], question: "b edited" };
    const merged = merge(doc, edited, "en", schema, createId);
    expect(merged.content[0]?.props["items"]).toEqual([
      { question: { en: "a", ar: "أ" }, answer: { en: "x", ar: "س" } },
      { question: { en: "b edited", ar: "ب" }, answer: { en: "y", ar: "ص" } },
    ]);
  });

  it("does not leak text between components that share an id (hand-edited JSON)", () => {
    const doc: PageData = {
      root: {},
      content: [
        {
          type: "Hero",
          props: { id: "h", title: { en: "A", ar: "ا" }, subtitle: { en: "", ar: "" } },
        },
        {
          type: "Columns",
          props: {
            id: "c",
            left: [
              {
                type: "Hero",
                props: { id: "h", title: { en: "B", ar: "ب" }, subtitle: { en: "", ar: "" } },
              },
            ],
            right: [],
          },
        },
      ],
    };
    expect(merge(doc, project(doc, "en", schema), "en", schema, createId)).toEqual(doc);
  });

  it("keeps a stored value that is not { en, ar } when it was not edited", () => {
    const doc = fixture();
    const hero = doc.content[0];
    if (!hero) throw new Error("no hero");
    hero.props["subtitle"] = "legacy plain string";
    expect(merge(doc, project(doc, "ar", schema), "ar", schema, createId)).toEqual(doc);
  });

  it("keeps slot entries that are not valid components", () => {
    const doc = fixture();
    const cols = doc.content[2];
    if (!cols) throw new Error("no columns");
    cols.props["right"] = [{ type: "Hero", props: { title: { en: "no id", ar: "بلا معرف" } } }];
    const projected = project(doc, "en", schema);
    expect(projected.content[2]?.props["right"]).toEqual(cols.props["right"]);
    expect(merge(doc, projected, "en", schema, createId)).toEqual(doc);
  });

  it("fills in a missing locale when it is edited and keeps the existing one", () => {
    const doc = fixture();
    const hero = doc.content[0];
    if (!hero) throw new Error("no hero");
    hero.props["title"] = { en: "Only English" };
    const edited = project(doc, "ar", schema);
    const editedHero = edited.content[0];
    if (!editedHero) throw new Error("no hero");
    editedHero.props["title"] = "عربي جديد";

    const merged = merge(doc, edited, "ar", schema, createId);
    expect(merged.content[0]?.props["title"]).toEqual({ en: "Only English", ar: "عربي جديد" });
  });

  it("handles arrays inside components in slots, and arrays inside array items", () => {
    const nestedSchema: BilingualSchema = {
      components: {
        ...schema.components,
        Menu: {
          sections: {
            kind: "array",
            item: {
              title: { kind: "text" },
              dishes: { kind: "array", item: { name: { kind: "text" } } },
            },
          },
        },
      },
    };
    const doc: PageData = {
      root: {},
      content: [
        {
          type: "Columns",
          props: {
            id: "c",
            left: [
              {
                type: "Menu",
                props: {
                  id: "m",
                  sections: [
                    {
                      id: "s1",
                      title: { en: "Mains", ar: "الأطباق الرئيسية" },
                      dishes: [
                        { id: "d1", name: { en: "Rice", ar: "أرز" } },
                        { id: "d2", name: { en: "Fish", ar: "سمك" } },
                      ],
                    },
                  ],
                },
              },
            ],
            right: [],
          },
        },
      ],
    };
    const edited = project(doc, "en", nestedSchema);
    expect(JSON.stringify(edited)).not.toContain("أرز");

    const menu = (edited.content[0]?.props["left"] as ComponentData[])[0];
    const sections = menu?.props["sections"];
    if (!Array.isArray(sections) || !isDishSection(sections[0])) throw new Error("fixture shape");
    sections[0].dishes = [...sections[0].dishes].reverse();

    const merged = merge(doc, edited, "en", nestedSchema, createId);
    const mergedMenu = (merged.content[0]?.props["left"] as ComponentData[])[0];
    expect(mergedMenu?.props["sections"]).toEqual([
      {
        id: "s1",
        title: { en: "Mains", ar: "الأطباق الرئيسية" },
        dishes: [
          { id: "d2", name: { en: "Fish", ar: "سمك" } },
          { id: "d1", name: { en: "Rice", ar: "أرز" } },
        ],
      },
    ]);
  });

  it("does not copy text from a different component type that reused an id", () => {
    const doc = fixture();
    const edited = project(doc, "en", schema);
    edited.content[0] = {
      type: "FAQ",
      props: { id: "hero-1", heading: "Now a FAQ", items: [] },
    };
    const merged = merge(doc, edited, "en", schema, createId);
    expect(merged.content[0]?.props["heading"]).toEqual({ en: "Now a FAQ", ar: "" });
  });
});

function isDishSection(value: unknown): value is { dishes: unknown[] } {
  return (
    typeof value === "object" &&
    value !== null &&
    Array.isArray((value as { dishes?: unknown }).dishes)
  );
}

describe("object fields (P1-09: photos and buttons)", () => {
  const objectSchema: BilingualSchema = {
    components: {
      Hero: {
        image: { kind: "object", fields: { alt: { kind: "text" } } },
        action: { kind: "object", fields: { label: { kind: "text" } } },
      },
    },
  };
  const doc: PageData = {
    root: {},
    content: [
      {
        type: "Hero",
        props: {
          id: "h",
          image: { photoId: "placeholder:about", alt: { en: "Shop", ar: "المحل" } },
          action: { label: { en: "Call", ar: "اتصل" }, kind: "call" },
        },
      },
    ],
  };

  it("projects text inside objects and keeps their shared values", () => {
    expect(project(doc, "ar", objectSchema).content[0]?.props).toEqual({
      id: "h",
      image: { photoId: "placeholder:about", alt: "المحل" },
      action: { label: "اتصل", kind: "call" },
    });
  });

  it("merges an edit inside an object into one language only", () => {
    const edited = project(doc, "ar", objectSchema);
    const hero = edited.content[0] as ComponentData;
    hero.props["image"] = { photoId: "placeholder:hero", alt: "واجهة المحل" };
    const merged = merge(doc, edited, "ar", objectSchema, createId);
    expect(merged.content[0]?.props).toEqual({
      id: "h",
      image: { photoId: "placeholder:hero", alt: { en: "Shop", ar: "واجهة المحل" } },
      action: { label: { en: "Call", ar: "اتصل" }, kind: "call" },
    });
    expect(merge(doc, project(doc, "en", objectSchema), "en", objectSchema, createId)).toEqual(doc);
  });
});

describe("new components keep their default text in the other language", () => {
  it("takes the other language from the type's defaults", () => {
    const doc: PageData = { root: {}, content: [] };
    const edited: PageData = {
      root: {},
      content: [{ type: "Hero", props: { id: "new", title: "عنوان", subtitle: "" } }],
    };
    const defaults = (component: ComponentData) =>
      component.type === "Hero"
        ? {
            title: { en: "Default title", ar: "عنوان افتراضي" },
            subtitle: { en: "Sub", ar: "فرعي" },
          }
        : undefined;
    expect(merge(doc, edited, "ar", schema, createId, defaults).content[0]?.props).toEqual({
      id: "new",
      title: { en: "Default title", ar: "عنوان" },
      subtitle: { en: "Sub", ar: "" },
    });
  });
});
