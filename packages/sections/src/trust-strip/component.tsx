import type { z } from "zod";
import { hasContent, Text } from "../core/bidi.tsx";
import type { Projected, SectionArgs } from "../core/define.ts";
import { SectionIcon } from "../core/icons.tsx";
import {
  CARD_SURFACES,
  cardGrid,
  Container,
  cx,
  headingId,
  SectionShell,
  toneFor,
} from "../core/ui.tsx";
import type { trustStripSchema } from "./schema.ts";

type TrustStripProps = Projected<z.output<typeof trustStripSchema>>;

export function TrustStrip({ props, ctx }: SectionArgs<TrustStripProps>) {
  const { id, variant, items } = props;
  // Facts missing in this language were hidden; a strip of one says too little.
  if (items.length < 2) return null;
  const grid = cardGrid("auto", items.length, "");
  const hasHeading = hasContent(props.heading);
  return (
    <SectionShell
      id={id}
      type="TrustStrip"
      variant={variant}
      tone={toneFor(props.background, "plain")}
      labelledBy={headingId(id)}
    >
      <Container>
        {/* Without a visible heading, screen readers still get one. */}
        <h2
          id={headingId(id)}
          className={
            hasHeading
              ? "font-heading text-center text-3xl font-bold text-balance sm:text-4xl"
              : "sr-only"
          }
        >
          {hasHeading ? <Text value={props.heading} /> : ctx.labels.trustFacts}
        </h2>
        <ul className={cx(hasHeading && "mt-10", grid.list)}>
          {items.map((item) => (
            <li
              key={item.id}
              className={cx(
                "flex flex-col items-center gap-2 p-5 text-center",
                variant === "cards" && cx("rounded-(--radius)", CARD_SURFACES.elevated),
                grid.item,
              )}
            >
              {item.icon ? (
                <span className="text-(--color-primary)">
                  <SectionIcon name={item.icon} className="size-8" />
                </span>
              ) : null}
              <p className="font-heading text-3xl font-bold text-(--color-primary)">
                {/* Isolated: a figure such as "1,200+" keeps its sign in place in Arabic. */}
                <bdi dir="auto">
                  <Text value={item.value} />
                </bdi>
              </p>
              {hasContent(item.label) ? (
                <p className="text-slate-700">
                  <Text value={item.label} />
                </p>
              ) : null}
            </li>
          ))}
        </ul>
        {props.sample ? (
          <p data-sample-note className="mt-6 text-center text-sm text-slate-600">
            {ctx.labels.sampleFigures}
          </p>
        ) : null}
      </Container>
    </SectionShell>
  );
}
