import type { z } from "zod";
import { resolveAction } from "../core/action.tsx";
import { hasContent, Text } from "../core/bidi.tsx";
import type { Projected, SectionArgs } from "../core/define.ts";
import { ActionLink, Container, cx, headingId, SectionShell } from "../core/ui.tsx";
import type { ctaBandSchema } from "./schema.ts";

type CtaBandProps = Projected<z.output<typeof ctaBandSchema>>;

export function CtaBand({ props, ctx }: SectionArgs<CtaBandProps>) {
  const { id, variant } = props;
  const onPrimary = variant === "primary";
  const actions = [
    {
      action: resolveAction(props.primaryAction, ctx),
      style: onPrimary ? ("light" as const) : ("primary" as const),
    },
    {
      action: resolveAction(props.secondaryAction, ctx),
      style: onPrimary ? ("accent" as const) : ("outline" as const),
    },
  ];
  return (
    <SectionShell
      id={id}
      type="CTABand"
      variant={variant}
      tone={onPrimary ? "primary" : "tint"}
      labelledBy={headingId(id)}
    >
      <Container className="flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between">
        <div className="max-w-2xl text-start">
          <h2
            id={headingId(id)}
            className="font-heading text-2xl font-bold text-balance sm:text-3xl"
          >
            <Text value={props.heading} />
          </h2>
          {hasContent(props.body) ? (
            <p className={cx("mt-3 text-lg", !onPrimary && "text-slate-700")}>
              <Text value={props.body} />
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-3">
          {actions.map(({ action, style }, index) =>
            action ? (
              <ActionLink
                key={index}
                href={action.href}
                icon={action.icon}
                style={style}
                editing={ctx.editing}
                external={action.external}
              >
                <Text value={action.label} />
              </ActionLink>
            ) : null,
          )}
        </div>
      </Container>
    </SectionShell>
  );
}
