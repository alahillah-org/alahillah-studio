import type { ReactNode } from "react";
import type { z } from "zod";
import { hasContent, Text } from "../core/bidi.tsx";
import type { Projected, SectionArgs } from "../core/define.ts";
import { Container, headingId, Paragraphs, SectionShell } from "../core/ui.tsx";
import type { contactFormSchema } from "./schema.ts";

type FormProps = Projected<z.output<typeof contactFormSchema>>;

const INPUT =
  "mt-1 block min-h-11 w-full rounded-(--radius) border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus-visible:border-(--color-primary) focus-visible:outline-2 focus-visible:outline-(--color-primary) disabled:bg-slate-100";

function Field({
  id,
  label,
  required,
  requiredLabel,
  children,
}: {
  id: string;
  label: string;
  required: boolean;
  requiredLabel: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="font-medium">
        {label}
        {required ? (
          <>
            <span aria-hidden className="text-(--color-primary)">
              {" "}
              *
            </span>
            <span className="sr-only"> ({requiredLabel})</span>
          </>
        ) : null}
      </label>
      {children}
    </div>
  );
}

/**
 * The enquiry form shell (contact or quote). It posts to the api Worker (ctx.formAction); spam
 * checks, Turnstile and the submit handling arrive with P1-10. Without an action it is disabled.
 */
export function RequestForm({
  props,
  ctx,
  kind,
}: SectionArgs<FormProps> & { kind: "contact" | "quote" }) {
  const { id } = props;
  const { labels, services } = ctx;
  const disabled = ctx.formAction === undefined || ctx.editing === true;
  const field = (name: string) => `${id}-${name}`;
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
        <form
          action={ctx.formAction}
          method="post"
          aria-labelledby={headingId(id)}
          className="mt-8 rounded-(--radius) border border-slate-200 bg-white p-6 text-start shadow-sm"
        >
          <input type="hidden" name="form" value={kind} />
          <fieldset disabled={disabled} className="space-y-5">
            <Field
              id={field("name")}
              label={labels.formName}
              required
              requiredLabel={labels.requiredField}
            >
              <input
                id={field("name")}
                name="name"
                required
                autoComplete="name"
                className={INPUT}
              />
            </Field>
            <Field
              id={field("phone")}
              label={labels.formPhone}
              required
              requiredLabel={labels.requiredField}
            >
              <input
                id={field("phone")}
                name="phone"
                type="tel"
                dir="ltr"
                inputMode="tel"
                required
                autoComplete="tel"
                className={`${INPUT} text-start`}
              />
            </Field>
            <Field
              id={field("email")}
              label={labels.formEmail}
              required={false}
              requiredLabel={labels.requiredField}
            >
              <input
                id={field("email")}
                name="email"
                type="email"
                dir="ltr"
                autoComplete="email"
                className={`${INPUT} text-start`}
              />
            </Field>
            {kind === "quote" && services.length > 0 ? (
              <Field
                id={field("service")}
                label={labels.formService}
                required
                requiredLabel={labels.requiredField}
              >
                <select
                  id={field("service")}
                  name="service"
                  required
                  defaultValue=""
                  className={INPUT}
                >
                  <option value="" disabled>
                    {labels.formChooseService}
                  </option>
                  {services.map((service) => (
                    <option key={service.id} value={service.id}>
                      {service.name}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            <Field
              id={field("message")}
              label={labels.formMessage}
              required
              requiredLabel={labels.requiredField}
            >
              <textarea id={field("message")} name="message" required rows={4} className={INPUT} />
            </Field>
            <p className="text-sm text-slate-600">{labels.formPrivacy}</p>
            <button
              type="submit"
              className="inline-flex min-h-11 items-center justify-center rounded-(--radius) bg-(--color-primary) px-6 font-semibold text-(--color-on-primary) hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-primary) disabled:opacity-60"
            >
              {labels.formSubmit}
            </button>
          </fieldset>
          {ctx.formAction === undefined ? (
            <p role="note" className="mt-4 text-sm text-slate-600">
              {labels.formUnavailable}
            </p>
          ) : null}
        </form>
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
