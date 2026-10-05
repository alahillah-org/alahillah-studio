import type { z } from "zod";
import { hasContent, Text } from "../core/bidi.tsx";
import type { Projected, SectionArgs } from "../core/define.ts";
import { Photo } from "../core/image.tsx";
import { Container, Eyebrow, headingId, Paragraphs, SectionShell } from "../core/ui.tsx";
import type { aboutSchema } from "./schema.ts";

type AboutProps = Projected<z.output<typeof aboutSchema>>;

export function About({ props, ctx }: SectionArgs<AboutProps>) {
  const { id, variant } = props;
  const heading = (
    <>
      <Eyebrow value={props.eyebrow} />
      <h2
        id={headingId(id)}
        className="font-heading mt-2 text-3xl font-bold text-balance sm:text-4xl"
      >
        <Text value={props.heading} />
      </h2>
    </>
  );

  if (variant === "highlights") {
    const highlights = props.highlights ?? [];
    return (
      <SectionShell id={id} type="About" variant={variant} tone="tint" labelledBy={headingId(id)}>
        <Container>
          <div className="mx-auto max-w-3xl text-center">
            {heading}
            <Paragraphs value={props.body} className="mt-5 text-lg text-slate-700" />
          </div>
          {highlights.length > 0 ? (
            <ul className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {highlights.map((item) => (
                <li key={item.id} className="rounded-(--radius) bg-white p-6 text-start shadow-sm">
                  <span aria-hidden className="block h-1 w-10 rounded-full bg-(--color-accent)" />
                  <h3 className="font-heading mt-4 text-lg font-semibold">
                    <Text value={item.title} />
                  </h3>
                  {hasContent(item.body) ? (
                    <p className="mt-2 text-slate-700">
                      <Text value={item.body} />
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </Container>
      </SectionShell>
    );
  }

  return (
    <SectionShell id={id} type="About" variant={variant} labelledBy={headingId(id)}>
      <Container className={props.image ? "grid items-center gap-10 md:grid-cols-2" : "max-w-3xl"}>
        {props.image ? (
          <div className="aspect-[4/3] overflow-hidden rounded-(--radius)">
            <Photo photo={props.image} ctx={ctx} sizes="(min-width: 768px) 50vw, 100vw" />
          </div>
        ) : null}
        <div className="text-start">
          {heading}
          <Paragraphs value={props.body} className="mt-5 text-lg text-slate-700" />
        </div>
      </Container>
    </SectionShell>
  );
}
