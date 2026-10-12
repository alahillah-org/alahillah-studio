// One request: reply on WhatsApp or by phone in one tap, move it along its allowed statuses, add
// notes, and see its history (request_events). Status changes go through set_request_status, which
// checks the transition again and records the event; RLS decides whether this user may see it.
import {
  addRequestNote,
  getRequest,
  listRequestEvents,
  NotFoundError,
  requestReference,
  setRequestStatus,
  type DataClient,
  type RequestStatus,
} from "@alahillah/data";
import { isLocale, type Locale } from "@alahillah/i18n";
import { Badge } from "@alahillah/ui/components/badge";
import { Button } from "@alahillah/ui/components/button";
import { Field, FieldDescription, FieldLabel } from "@alahillah/ui/components/field";
import { toast } from "@alahillah/ui/components/sonner";
import { Textarea } from "@alahillah/ui/components/textarea";
import { FLIP_IN_RTL } from "@alahillah/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Mail, MessageCircle, Phone } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "use-intl";
import type { Company } from "../app/company";
import { Link } from "../app/navigation";
import { mailtoUrl, telUrl, whatsappUrl } from "./contact";
import { eventLine, filterOf, isRequestStatus, requestTypeOf, statusActions } from "./model";
import { formatWhen } from "./time";
import { useNow } from "./use-now";
import { whatsappMessage } from "./whatsapp-message";

const NOTE_MAX = 2000;

export function RequestDetail({
  client,
  userId,
  company,
  companies,
  onSwitchCompany,
  requestId,
  locale,
}: {
  client: DataClient;
  userId: string;
  company: Company;
  /** The businesses this user can open, to show a linked request under its own business. */
  companies: Company[];
  onSwitchCompany: (id: string) => void;
  requestId: string;
  locale: Locale;
}) {
  const t = useTranslations("portal.request");
  const tr = useTranslations("portal.requests");
  const common = useTranslations("common");
  const queries = useQueryClient();
  const now = useNow();
  const scope = [userId, company.id];
  const request = useQuery({
    queryKey: [...scope, "request", requestId],
    queryFn: () => getRequest(client, requestId),
    retry: (count, error) => !(error instanceof NotFoundError) && count < 2,
  });
  // An alert email links to /requests/<id> with no business in it: a request of another business
  // the user can open switches the portal to that business (names, WhatsApp text, Back), and one
  // outside their businesses is "not found". Nothing else of it loads under the wrong name.
  const owner = request.data?.company_id;
  const ours = owner === company.id;
  const elsewhere = owner !== undefined && !ours && companies.some((c) => c.id === owner);
  useEffect(() => {
    if (elsewhere && owner) onSwitchCompany(owner);
  }, [elsewhere, owner, onSwitchCompany]);
  const events = useQuery({
    enabled: ours,
    queryKey: [...scope, "request", requestId, "events"],
    queryFn: () => listRequestEvents(client, requestId),
  });
  const service = useQuery({
    queryKey: [...scope, "request", requestId, "service"],
    enabled: ours && request.data?.type === "quote",
    queryFn: async () => {
      const { data, error } = await client
        .from("quote_details")
        .select("service_name")
        .eq("request_id", requestId)
        .limit(1);
      if (error) throw error;
      return data[0]?.service_name ?? null;
    },
  });

  // Everything about this company's requests is stale after a change: lists, detail, history.
  const refresh = () => queries.invalidateQueries({ queryKey: scope });

  const changeStatus = useMutation({
    mutationFn: (to: RequestStatus) => setRequestStatus(client, requestId, to),
    onSuccess: (_id, to) => {
      toast.success(t("statusChanged", { status: tr(`status.${to}`) }));
      return refresh();
    },
    onError: () => {
      toast.error(t("statusFailed"));
      return refresh();
    },
  });

  const back = (
    <Link
      to={{
        name: "requests",
        filter:
          request.data && isRequestStatus(request.data.status)
            ? filterOf(request.data.status)
            : "new",
      }}
      className="text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center gap-1 text-sm"
    >
      <ArrowLeft aria-hidden className={`size-4 ${FLIP_IN_RTL}`} />
      {t("back")}
    </Link>
  );

  if (request.isPending) {
    return (
      <div className="space-y-4">
        {back}
        <p role="status" className="text-muted-foreground">
          {common("loading")}
        </p>
      </div>
    );
  }
  if (elsewhere) {
    return (
      <p role="status" className="text-muted-foreground">
        {common("loading")}
      </p>
    );
  }
  if (request.isError || !ours) {
    return (
      <div className="space-y-4">
        {back}
        <p role="alert">
          {!request.isError || request.error instanceof NotFoundError
            ? t("notFound")
            : tr("loadFailed")}
        </p>
      </div>
    );
  }

  const row = request.data;
  const type = requestTypeOf(row.type);
  const status = isRequestStatus(row.status) ? row.status : null;
  const reference = requestReference({ type, number: row.number, isTest: row.is_test });
  const visitorLocale: Locale = isLocale(row.locale) ? row.locale : "en";
  const when = formatWhen(new Date(row.created_at), now, locale);
  const actions = status ? statusActions(type, status) : [];

  const message = whatsappMessage(
    visitorLocale,
    { customerName: row.customer_name, reference },
    company,
  );
  const whatsapp = row.phone ? whatsappUrl(row.phone, message) : null;
  const tel = row.phone ? telUrl(row.phone) : null;
  const mailto = row.email ? mailtoUrl(row.email) : null;
  const name = row.customer_name ?? tr("noName");

  const shown = service.data;
  const serviceName =
    shown && typeof shown === "object" && !Array.isArray(shown) ? shown[visitorLocale] : undefined;

  return (
    <article aria-labelledby="request-title" className="space-y-5">
      {back}
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{tr(`type.${type}`)}</Badge>
          {row.is_test ? <Badge variant="outline">{tr("test")}</Badge> : null}
          {status ? <Badge>{tr(`status.${status}`)}</Badge> : null}
        </div>
        <h1 id="request-title" className="text-xl font-semibold">
          {t.rich("title", {
            reference,
            ref: (chunks) => (
              <bdi dir="ltr" className="font-mono">
                {chunks}
              </bdi>
            ),
          })}
        </h1>
        <p className="text-muted-foreground text-sm">
          <time dateTime={row.created_at}>
            {tr("receivedAt", { when: when.relative })} · {when.absolute}
          </time>
        </p>
        {row.is_test ? <p className="text-muted-foreground text-sm">{tr("testHint")}</p> : null}
      </header>

      <section aria-labelledby="reply-title" className="space-y-2">
        <h2 id="reply-title" className="font-semibold">
          {t("reply")}
        </h2>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {whatsapp ? (
            <ReplyLink
              href={whatsapp}
              label={t("whatsappLabel", { name })}
              icon={<MessageCircle aria-hidden className="size-5" />}
              external
            >
              {t("whatsapp")}
            </ReplyLink>
          ) : null}
          {tel ? (
            <ReplyLink
              href={tel}
              label={t("callLabel", { name })}
              icon={<Phone aria-hidden className="size-5" />}
            >
              {t("call")}
            </ReplyLink>
          ) : null}
          {mailto ? (
            <ReplyLink href={mailto} icon={<Mail aria-hidden className="size-5" />}>
              {t("sendEmail")}
            </ReplyLink>
          ) : null}
        </div>
        {!whatsapp && !tel ? (
          <p className="text-muted-foreground text-sm">{t("noContact")}</p>
        ) : null}
      </section>

      <section aria-labelledby="status-title" className="space-y-2">
        <h2 id="status-title" className="font-semibold">
          {t("statusTitle")}
        </h2>
        {actions.length === 0 ? (
          <p className="text-muted-foreground">{t("final")}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {actions.map((to) => (
              <Button
                key={to}
                type="button"
                size="lg"
                variant={to === "cancelled" ? "outline" : "default"}
                className="h-11 text-base"
                disabled={changeStatus.isPending}
                onClick={() => changeStatus.mutate(to)}
              >
                {t(`setStatus.${to}`)}
              </Button>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="customer-title" className="bg-card rounded-lg border p-4">
        <h2 id="customer-title" className="mb-3 font-semibold">
          {t("customer")}
        </h2>
        <dl className="grid gap-3 sm:grid-cols-[max-content_1fr] sm:gap-x-6">
          <Detail label={t("name")}>
            <bdi>{name}</bdi>
          </Detail>
          {row.phone ? (
            <Detail label={t("phone")}>
              <bdi dir="ltr">{row.phone}</bdi>
            </Detail>
          ) : null}
          {row.email ? (
            <Detail label={t("email")}>
              <bdi dir="ltr" className="break-all">
                {row.email}
              </bdi>
            </Detail>
          ) : null}
          {typeof serviceName === "string" && serviceName ? (
            <Detail label={t("service")}>
              <span lang={visitorLocale} dir={visitorLocale === "ar" ? "rtl" : "ltr"}>
                {serviceName}
              </span>
            </Detail>
          ) : null}
          {row.message ? (
            <Detail label={t("message")}>
              <p dir="auto" className="whitespace-pre-line">
                {row.message}
              </p>
            </Detail>
          ) : null}
          <Detail label={t("language")}>{common(`language.${visitorLocale}`)}</Detail>
          <Detail label={t("marketing")}>{row.marketing_opt_in ? t("yes") : t("no")}</Detail>
        </dl>
      </section>

      <Notes
        client={client}
        request={{ id: row.id, company_id: row.company_id }}
        events={events.data ?? []}
        loading={events.isPending}
        userId={userId}
        locale={locale}
        now={now}
        onSaved={refresh}
      />
    </article>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd className="-mt-2 sm:mt-0">{children}</dd>
    </>
  );
}

function ReplyLink({
  href,
  label,
  icon,
  external = false,
  children,
}: {
  href: string;
  label?: string;
  icon: ReactNode;
  external?: boolean;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      aria-label={label}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className="bg-primary text-primary-foreground hover:bg-primary/85 focus-visible:ring-ring inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-4 text-base font-medium focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
    >
      {icon}
      {children}
    </a>
  );
}

function Notes({
  client,
  request,
  events,
  loading,
  userId,
  locale,
  now,
  onSaved,
}: {
  client: DataClient;
  request: { id: string; company_id: string };
  events: Parameters<typeof eventLine>[0][];
  loading: boolean;
  userId: string;
  locale: Locale;
  now: Date;
  onSaved: () => Promise<void>;
}) {
  const t = useTranslations("portal.request");
  const tr = useTranslations("portal.requests");
  const common = useTranslations("common");
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<"noteEmpty" | null>(null);
  const save = useMutation({
    mutationFn: (text: string) => addRequestNote(client, request, text),
    onSuccess: () => {
      setNote("");
      toast.success(t("noteSaved"));
      return onSaved();
    },
    onError: () => {
      toast.error(t("noteFailed"));
    },
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!note.trim()) {
      setProblem("noteEmpty");
      return;
    }
    setProblem(null);
    save.mutate(note);
  }

  const lines = events
    .map((event) => ({ event, line: eventLine(event, userId) }))
    .filter((item) => item.line !== null)
    .reverse(); // Newest first.

  return (
    <section aria-labelledby="notes-title" className="space-y-4">
      <h2 id="notes-title" className="font-semibold">
        {t("notesTitle")}
      </h2>
      <form onSubmit={onSubmit} className="space-y-2" noValidate>
        <Field>
          <FieldLabel htmlFor="note">{t("noteLabel")}</FieldLabel>
          <Textarea
            id="note"
            dir="auto"
            rows={3}
            maxLength={NOTE_MAX}
            value={note}
            aria-describedby="note-hint"
            aria-invalid={problem ? true : undefined}
            className="text-base"
            onChange={(event) => setNote(event.target.value)}
          />
          <FieldDescription id="note-hint">{t("noteHint")}</FieldDescription>
        </Field>
        {problem ? (
          <p role="alert" className="text-destructive text-sm">
            {t(problem)}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="h-11 text-base" disabled={save.isPending}>
          {save.isPending ? t("saving") : t("saveNote")}
        </Button>
      </form>
      {loading ? (
        <p role="status" className="text-muted-foreground">
          {common("loading")}
        </p>
      ) : lines.length === 0 ? (
        <p className="text-muted-foreground">{t("historyEmpty")}</p>
      ) : (
        <ol className="space-y-3 border-s ps-4">
          {lines.map(({ event, line }) => {
            if (!line) return null;
            const when = formatWhen(new Date(event.at), now, locale);
            return (
              <li key={event.id} className="space-y-1">
                <p className="text-sm">
                  <span className="font-medium">{t(`actor.${line.actor}`)}</span>
                  {" · "}
                  <time dateTime={event.at} title={when.absolute} className="text-muted-foreground">
                    {when.relative}
                  </time>
                </p>
                <p>
                  {line.kind === "received"
                    ? t("history.received")
                    : line.kind === "status"
                      ? t("history.status", { status: tr(`status.${line.to}`) })
                      : t("history.note")}
                </p>
                {line.kind !== "received" && line.note ? (
                  <p dir="auto" className="bg-muted rounded-md px-3 py-2 whitespace-pre-line">
                    {line.note}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
