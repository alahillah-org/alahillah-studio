import { formatNumber } from "@alahillah/i18n";
import { Star } from "lucide-react";
import type { z } from "zod";
import { hasContent, Text } from "../core/bidi.tsx";
import type { Projected, SectionArgs } from "../core/define.ts";
import { Container, headingId, SectionShell } from "../core/ui.tsx";
import type { testimonialsSchema } from "./schema.ts";

type TestimonialsProps = Projected<z.output<typeof testimonialsSchema>>;

export function Testimonials({ props, ctx }: SectionArgs<TestimonialsProps>) {
  const { id, items } = props;
  // Every quote missing in this language was hidden: then there is nothing to show.
  if (items.length === 0) return null;
  const { labels, locale } = ctx;
  return (
    <SectionShell
      id={id}
      type="Testimonials"
      variant={props.variant}
      tone="tint"
      labelledBy={headingId(id)}
    >
      <Container>
        <h2
          id={headingId(id)}
          className="font-heading text-center text-3xl font-bold text-balance sm:text-4xl"
        >
          <Text value={props.heading} />
        </h2>
        <ul className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <li key={item.id}>
              <figure className="flex h-full flex-col rounded-(--radius) bg-white p-6 text-start shadow-sm">
                {item.rating ? (
                  <p className="flex gap-0.5 text-(--color-primary)">
                    {Array.from({ length: 5 }, (_, index) => (
                      <Star
                        key={index}
                        aria-hidden
                        className="size-5"
                        fill={index < (item.rating ?? 0) ? "currentColor" : "none"}
                      />
                    ))}
                    <span className="sr-only">
                      {labels.rating}: {formatNumber(item.rating, locale)} {labels.outOfFive}
                    </span>
                  </p>
                ) : null}
                <blockquote className="mt-4 grow text-lg text-slate-800">
                  <p>
                    <Text value={item.quote} />
                  </p>
                </blockquote>
                <figcaption className="mt-5">
                  <span className="block font-semibold">
                    <Text value={item.author} />
                  </span>
                  {hasContent(item.detail) ? (
                    <span className="block text-sm text-slate-600">
                      <Text value={item.detail} />
                    </span>
                  ) : null}
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </Container>
    </SectionShell>
  );
}
