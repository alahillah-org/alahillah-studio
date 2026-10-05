import { ChevronDown } from "lucide-react";
import type { z } from "zod";
import { hasContent, Text } from "../core/bidi.tsx";
import type { Projected, SectionArgs } from "../core/define.ts";
import { Container, headingId, Paragraphs, SectionShell } from "../core/ui.tsx";
import type { faqSchema } from "./schema.ts";

type FaqProps = Projected<z.output<typeof faqSchema>>;

/** Native <details>/<summary>: keyboard and screen-reader support with no JavaScript. */
export function Faq({ props }: SectionArgs<FaqProps>) {
  const { id, items } = props;
  if (items.length === 0) return null;
  return (
    <SectionShell id={id} type="FAQ" variant={props.variant} labelledBy={headingId(id)}>
      <Container className="max-w-3xl">
        <h2 id={headingId(id)} className="font-heading text-3xl font-bold text-balance sm:text-4xl">
          <Text value={props.heading} />
        </h2>
        {hasContent(props.intro) ? (
          <Paragraphs value={props.intro} className="mt-4 text-lg text-slate-700" />
        ) : null}
        <div className="mt-8 divide-y divide-slate-200 border-y border-slate-200">
          {items.map((item) => (
            <details
              key={item.id}
              name={props.exclusive ? `faq-${id}` : undefined}
              className="group"
            >
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-4 text-start text-lg font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-primary) [&::-webkit-details-marker]:hidden">
                <Text value={item.question} />
                <ChevronDown
                  aria-hidden
                  className="size-5 shrink-0 text-(--color-primary) transition-transform group-open:rotate-180 motion-reduce:transition-none"
                />
              </summary>
              <Paragraphs value={item.answer} className="pb-5 text-slate-700" />
            </details>
          ))}
        </div>
      </Container>
    </SectionShell>
  );
}
