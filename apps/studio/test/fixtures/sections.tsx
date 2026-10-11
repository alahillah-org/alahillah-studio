// Test-only sections for the editor's "Upgrade section" flow (P1-09 acceptance criterion 5): no
// Phase 1 section has a major visual V2 yet, so the browser tests use this pair. They are only
// registered when the studio is built with NEXT_PUBLIC_STUDIO_E2E_FIXTURES=1 (playwright.config.ts).
import { localizedText } from "@alahillah/engine";
import { defineSection, type Projected } from "@alahillah/sections";
import { z } from "zod";

const noteSchema = z.strictObject({
  id: z.string().min(1),
  _v: z.literal(1),
  title: localizedText,
});
const noteFields = { title: { type: "text", label: "Title", contentEditable: true } } as const;

function Note({
  props,
  tone,
}: {
  props: Projected<z.output<typeof noteSchema>>;
  tone: "plain" | "highlight";
}) {
  return (
    <section
      data-fixture-note={tone}
      className={tone === "highlight" ? "bg-amber-100 p-6 text-xl font-bold" : "p-6"}
    >
      {props.title}
    </section>
  );
}

export const FIXTURE_SECTIONS = [
  defineSection({
    type: "FixtureNote",
    version: 1,
    label: "Fixture note (v1)",
    category: "content",
    schema: noteSchema,
    fields: noteFields,
    defaultProps: { _v: 1, title: { en: "A note", ar: "ملاحظة" } },
    supersededBy: { type: "FixtureNoteV2", convert: (props) => ({ ...props, _v: 1 }) },
    Component: ({ props }) => <Note props={props} tone="plain" />,
  }),
  defineSection({
    type: "FixtureNoteV2",
    version: 1,
    label: "Fixture note (v2)",
    category: "content",
    schema: noteSchema,
    fields: noteFields,
    defaultProps: { _v: 1, title: { en: "A note", ar: "ملاحظة" } },
    Component: ({ props }) => <Note props={props} tone="highlight" />,
  }),
];
