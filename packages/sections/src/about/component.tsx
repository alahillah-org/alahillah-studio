import type { z } from "zod";
import { hasContent, Text } from "../core/bidi.tsx";
import type { Projected, SectionArgs } from "../core/define.ts";
import { Photo } from "../core/image.tsx";
import { formatNumber } from "@alahillah/i18n";
import { SectionIcon } from "../core/icons.tsx";
import {
  CARD_SURFACES,
  cardGrid,
  Container,
  cx,
  Eyebrow,
  headingId,
  Paragraphs,
  SectionShell,
  toneFor,
} from "../core/ui.tsx";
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
    const grid = cardGrid(props.grid, highlights.length, "sm:grid-cols-2 lg:grid-cols-4");
    const surface = CARD_SURFACES[props.cardStyle ?? "elevated"];
    const List = props.numbered ? "ol" : "ul";
    return (
      <SectionShell
        id={id}
        type="About"
        variant={variant}
        tone={toneFor(props.background, "tint")}
        labelledBy={headingId(id)}
      >
        <Container>
          <div className="mx-auto max-w-3xl text-center">
            {heading}
            <Paragraphs value={props.body} className="mt-5 text-lg text-slate-700" />
          </div>
          {highlights.length > 0 ? (
            <List className={cx("mt-12", grid.list)}>
              {highlights.map((item, index) => (
                <li
                  key={item.id}
                  className={cx("rounded-(--radius) p-6 text-start", surface, grid.item)}
                >
                  {props.numbered ? (
                    <span
                      aria-hidden
                      className="font-heading inline-flex size-10 items-center justify-center rounded-full bg-(--color-primary) font-bold text-(--color-on-primary)"
                    >
                      {formatNumber(index + 1, ctx.locale)}
                    </span>
                  ) : item.icon ? (
                    <span className="inline-flex size-12 items-center justify-center rounded-(--radius) bg-[color-mix(in_oklab,var(--color-primary)_10%,white)] text-(--color-primary)">
                      <SectionIcon name={item.icon} />
                    </span>
                  ) : (
                    <span aria-hidden className="block h-1 w-10 rounded-full bg-(--color-accent)" />
                  )}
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
            </List>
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
