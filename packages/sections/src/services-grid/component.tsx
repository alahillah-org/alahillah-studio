import { matchesCatalogSource } from "@alahillah/engine";
import { ArrowRight } from "lucide-react";
import type { z } from "zod";
import { resolveAction } from "../core/action.tsx";
import { hasContent, Text } from "../core/bidi.tsx";
import type { ServiceItem } from "../core/context.ts";
import type { Projected, SectionArgs } from "../core/define.ts";
import { Photo } from "../core/image.tsx";
import {
  ActionLink,
  CARD_SURFACES,
  cardGrid,
  Container,
  cx,
  headingId,
  Paragraphs,
  SectionShell,
  toneFor,
} from "../core/ui.tsx";
import type { servicesGridSchema } from "./schema.ts";

type ServicesGridProps = Projected<z.output<typeof servicesGridSchema>>;

export function ServicesGrid({ props, ctx }: SectionArgs<ServicesGridProps>) {
  const { id, variant } = props;
  const services = ctx.services
    .filter((service) => matchesCatalogSource(props.source, service))
    .slice(0, props.limit ?? undefined);
  // Nothing matches the rule in this language (e.g. no Arabic names yet): show nothing.
  if (services.length === 0) return null;
  const action = resolveAction(props.action, ctx);
  const prevent = ctx.editing
    ? (event: { preventDefault(): void }) => event.preventDefault()
    : undefined;

  const price = (service: ServiceItem) =>
    props.showPrices && service.priceLabel ? (
      <p className="mt-1 font-semibold text-(--color-primary)">
        <Text value={service.priceLabel} />
      </p>
    ) : null;

  const grid = cardGrid(props.grid, services.length, "sm:grid-cols-2 lg:grid-cols-3");
  const surface = CARD_SURFACES[props.cardStyle ?? "outlined"];

  return (
    <SectionShell
      id={id}
      type="ServicesGrid"
      variant={variant}
      tone={toneFor(props.background, "plain")}
      labelledBy={headingId(id)}
    >
      <Container>
        <div className="max-w-3xl text-start">
          <h2
            id={headingId(id)}
            className="font-heading text-3xl font-bold text-balance sm:text-4xl"
          >
            <Text value={props.heading} />
          </h2>
          {hasContent(props.intro) ? (
            <Paragraphs value={props.intro} className="mt-4 text-lg text-slate-700" />
          ) : null}
        </div>
        {variant === "cards" ? (
          <ul className={cx("mt-10", grid.list)}>
            {services.map((service) => (
              <li key={service.id} data-service-id={service.id} className={grid.item || undefined}>
                <article
                  className={cx(
                    "flex h-full flex-col overflow-hidden rounded-(--radius) text-start",
                    surface,
                  )}
                >
                  {service.photo ? (
                    <div className="aspect-[4/3] bg-slate-100">
                      <Photo
                        photo={service.photo}
                        ctx={ctx}
                        sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                      />
                    </div>
                  ) : null}
                  <div className="flex grow flex-col p-5">
                    <h3 className="font-heading text-lg font-semibold">
                      <bdi>{service.name}</bdi>
                    </h3>
                    {service.description ? (
                      <p className="mt-2 text-slate-700">
                        <Text value={service.description} />
                      </p>
                    ) : null}
                    {price(service)}
                    {service.href ? (
                      <a
                        href={service.href}
                        onClick={prevent}
                        className="mt-auto inline-flex min-h-11 items-center gap-1 pt-4 font-semibold text-(--color-primary) hover:underline"
                      >
                        {ctx.labels.viewService}
                        <span className="sr-only">
                          : <bdi>{service.name}</bdi>
                        </span>
                        <ArrowRight aria-hidden className="size-4 rtl:-scale-x-100" />
                      </a>
                    ) : null}
                  </div>
                </article>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="mt-8 divide-y divide-slate-200 border-y border-slate-200">
            {services.map((service) => (
              <li
                key={service.id}
                data-service-id={service.id}
                className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-4 text-start"
              >
                <div>
                  <p className="text-lg font-semibold">
                    {service.href ? (
                      <a href={service.href} onClick={prevent} className="hover:underline">
                        <bdi>{service.name}</bdi>
                      </a>
                    ) : (
                      <bdi>{service.name}</bdi>
                    )}
                  </p>
                  {service.description ? (
                    <p className="text-slate-700">
                      <Text value={service.description} />
                    </p>
                  ) : null}
                </div>
                {price(service)}
              </li>
            ))}
          </ul>
        )}
        {action ? (
          <div className={cx("mt-10", variant === "cards" && "text-center")}>
            <ActionLink
              href={action.href}
              icon={action.icon}
              style="outline"
              editing={ctx.editing}
              external={action.external}
            >
              <Text value={action.label} />
            </ActionLink>
          </div>
        ) : null}
      </Container>
    </SectionShell>
  );
}
