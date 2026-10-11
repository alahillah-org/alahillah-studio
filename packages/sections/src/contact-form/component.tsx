import type { z } from "zod";
import { hasContent, Text } from "../core/bidi.tsx";
import type { Projected, SectionArgs } from "../core/define.ts";
import { Container, headingId, Paragraphs, SectionShell } from "../core/ui.tsx";
import { RequestFormClient } from "./form-client.tsx";
import { FORM_LABEL_KEYS, type FormLabels } from "./labels.ts";
import type { RequestKind } from "./request.ts";
import type { contactFormSchema } from "./schema.ts";

type FormProps = Projected<z.output<typeof contactFormSchema>>;

/**
 * An enquiry form (contact) or a quote request (quote). The heading and intro are plain server
 * markup; the form itself is a client component that posts to the api Worker (ctx.forms). Without
 * a forms config (the studio, a build without forms) it renders disabled.
 */
export function RequestForm({ props, ctx, kind }: SectionArgs<FormProps> & { kind: RequestKind }) {
  const { id } = props;
  const labels = Object.fromEntries(
    FORM_LABEL_KEYS.map((key) => [key, ctx.labels[key]]),
  ) as FormLabels;
  return (
    <SectionShell
      id={id}
      type={kind === "quote" ? "QuoteForm" : "ContactForm"}
      variant={props.variant}
      labelledBy={headingId(id)}
    >
      <Container className="max-w-2xl">
        <h2 id={headingId(id)} className="font-heading text-3xl font-bold text-balance sm:text-4xl">
          <Text value={props.heading} />
        </h2>
        {hasContent(props.intro) ? (
          <Paragraphs value={props.intro} className="mt-4 text-lg text-slate-700" />
        ) : null}
        <RequestFormClient
          id={id}
          kind={kind}
          locale={ctx.locale}
          labelledBy={headingId(id)}
          labels={labels}
          services={
            kind === "quote"
              ? ctx.services.map((service) => ({ id: service.id, name: service.name }))
              : []
          }
          forms={ctx.forms}
          whatsapp={ctx.site.whatsapp}
          editing={ctx.editing === true}
        />
      </Container>
    </SectionShell>
  );
}

export function ContactForm(args: SectionArgs<FormProps>) {
  return <RequestForm {...args} kind="contact" />;
}

export function QuoteForm(args: SectionArgs<FormProps>) {
  return <RequestForm {...args} kind="quote" />;
}
