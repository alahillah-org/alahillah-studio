import { ArrowLeft } from "lucide-react";
import type { z } from "zod";
import { resolveAction } from "../core/action.tsx";
import { Text } from "../core/bidi.tsx";
import type { Projected, SectionArgs } from "../core/define.ts";
import { Photo } from "../core/image.tsx";
import { ActionLink, Container, headingId, SectionShell } from "../core/ui.tsx";
import type { serviceDetailSchema } from "./schema.ts";

type ServiceDetailProps = Projected<z.output<typeof serviceDetailSchema>>;

export function ServiceDetail({ props, ctx }: SectionArgs<ServiceDetailProps>) {
  const service = ctx.currentService;
  if (!service) return null;
  const { id } = props;
  const action = resolveAction(props.action, ctx);
  const back = ctx.site.pageHrefs["services"];
  return (
    <SectionShell id={id} type="ServiceDetail" variant={props.variant} labelledBy={headingId(id)}>
      <Container className="grid items-start gap-10 md:grid-cols-2">
        <div className="text-start">
          {back ? (
            <a
              href={back}
              onClick={ctx.editing ? (event) => event.preventDefault() : undefined}
              className="inline-flex min-h-11 items-center gap-1 font-semibold text-(--color-primary) hover:underline"
            >
              {/* The arrow points back: towards the start of the line in both directions. */}
              <ArrowLeft aria-hidden className="size-4 rtl:-scale-x-100" />
              {ctx.labels.allServices}
            </a>
          ) : null}
          <h1 id={headingId(id)} className="font-heading mt-2 text-4xl font-bold text-balance">
            <bdi>{service.name}</bdi>
          </h1>
          {props.showPrice && service.priceLabel ? (
            <p className="mt-3 text-xl font-semibold text-(--color-primary)">
              <Text value={service.priceLabel} />
            </p>
          ) : null}
          {service.description ? (
            <p className="mt-5 text-lg text-slate-700">
              <Text value={service.description} />
            </p>
          ) : null}
          {action ? (
            <div className="mt-8">
              <ActionLink
                href={action.href}
                icon={action.icon}
                editing={ctx.editing}
                external={action.external}
              >
                <Text value={action.label} />
              </ActionLink>
            </div>
          ) : null}
        </div>
        {service.photo ? (
          <div className="aspect-[4/3] overflow-hidden rounded-(--radius) bg-slate-100">
            <Photo
              photo={service.photo}
              ctx={ctx}
              priority
              sizes="(min-width: 768px) 50vw, 100vw"
            />
          </div>
        ) : null}
      </Container>
    </SectionShell>
  );
}
