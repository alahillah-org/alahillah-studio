import type { z } from "zod";
import { resolveAction } from "../core/action.tsx";
import { hasContent, Text } from "../core/bidi.tsx";
import type { SectionArgs, Projected } from "../core/define.ts";
import { Photo } from "../core/image.tsx";
import { ActionLink, Container, cx, Eyebrow, headingId, SectionShell } from "../core/ui.tsx";
import type { heroSchema } from "./schema.ts";

type HeroProps = Projected<z.output<typeof heroSchema>>;

export function Hero({ props, ctx }: SectionArgs<HeroProps>) {
  const { id, variant } = props;
  const actions = [
    { action: resolveAction(props.primaryAction, ctx), style: "primary" as const },
    { action: resolveAction(props.secondaryAction, ctx), style: "outline" as const },
  ];
  const hasImage = variant !== "centered" && props.image !== undefined;
  // White text only over the photo: a background hero whose photo is hidden (e.g. no Arabic alt
  // text) falls back to the plain layout, with dark text.
  const onImage = variant === "background" && hasImage;

  const copy = (
    <div className={cx(variant === "centered" ? "mx-auto max-w-3xl text-center" : "text-start")}>
      <Eyebrow value={props.eyebrow} className={onImage ? "text-white" : undefined} />
      <h1
        id={headingId(id)}
        className="font-heading mt-2 text-4xl leading-tight font-bold text-balance sm:text-5xl"
      >
        <Text value={props.title} />
      </h1>
      {hasContent(props.subtitle) ? (
        <p className={cx("mt-5 text-lg sm:text-xl", onImage ? "text-white" : "text-slate-700")}>
          <Text value={props.subtitle} />
        </p>
      ) : null}
      <div className={cx("mt-8 flex flex-wrap gap-3", variant === "centered" && "justify-center")}>
        {actions.map(({ action, style }, index) =>
          action ? (
            <ActionLink
              key={index}
              href={action.href}
              icon={action.icon}
              editing={ctx.editing}
              external={action.external}
              style={onImage && style === "outline" ? "light" : style}
            >
              <Text value={action.label} />
            </ActionLink>
          ) : null,
        )}
      </div>
    </div>
  );

  if (variant === "background" && hasImage) {
    return (
      <SectionShell
        id={id}
        type="Hero"
        variant={variant}
        labelledBy={headingId(id)}
        padding="py-24 sm:py-32"
        className="relative isolate overflow-hidden text-white"
      >
        <div className="absolute inset-0 -z-10">
          <Photo photo={props.image} ctx={ctx} priority sizes="100vw" />
          {/* A dark overlay keeps white text at AA contrast over any photo (hero.test.tsx). */}
          <div className="absolute inset-0 bg-slate-950/65" />
        </div>
        <Container>
          <div className="max-w-2xl">{copy}</div>
        </Container>
      </SectionShell>
    );
  }

  return (
    <SectionShell
      id={id}
      type="Hero"
      variant={variant}
      tone={variant === "centered" ? "tint" : "plain"}
      labelledBy={headingId(id)}
    >
      <Container
        className={cx(hasImage && variant === "split" && "grid items-center gap-10 md:grid-cols-2")}
      >
        {copy}
        {hasImage && variant === "split" ? (
          <div className="aspect-[4/3] overflow-hidden rounded-(--radius)">
            <Photo photo={props.image} ctx={ctx} priority sizes="(min-width: 768px) 50vw, 100vw" />
          </div>
        ) : null}
      </Container>
    </SectionShell>
  );
}
