// The two request emails (plan §21), as pure functions: the api Worker sends what they return and
// the studio's /dev/emails page previews the same output. Plain TypeScript, not React Email: the
// Worker runs on Workers Free (10 ms of CPU per invocation), and rendering React costs about 2 ms
// per email there (ADR-0017; docs/research/2026-10-11-P1-13-react-email.md, section 3).
//
// HTML follows the research note's RTL checklist (section 4): lang and dir on <html>, <body> and
// every table and cell; direction and alignment repeated as inline CSS with physical left/right
// (Outlook ignores start/end); one-column presentation tables; no dir on <a>; left-to-right
// values (reference, phone, email, URLs) in <span dir="ltr"><bdi>; system fonts only.
import {
  directionOf,
  formatDate,
  pickLocalized,
  type Locale,
  type Localized,
} from "@alahillah/i18n";
import { MESSAGES, type MessageKey } from "./messages.ts";
import {
  autoHtml,
  autoText,
  escapeHtml,
  fill,
  ltrHtml,
  ltrText,
  mailtoHref,
  stripBidiControls,
} from "./text.ts";

export const TEMPLATES = ["request_received_owner", "request_received_visitor"] as const;
export type TemplateId = (typeof TEMPLATES)[number];

export function isTemplateId(value: string): value is TemplateId {
  return (TEMPLATES as readonly string[]).includes(value);
}

export type RequestEmailType = "enquiry" | "quote";

/** What both emails print. Everything comes from the request row and its company and site. */
export type RequestEmailData = {
  /** `QT-0042`, or `TEST-QT-0003` for a test submission (requestReference, @alahillah/data). */
  reference: string;
  type: RequestEmailType;
  receivedAt: Date;
  /** The language of the page the visitor used. */
  websiteLocale: Locale;
  businessName: Partial<Localized> | null;
  customer: { name: string; phone: string | null; email: string | null };
  message: string | null;
  /** A quote's service, as the catalog named it when the visitor sent the request. */
  serviceName: Partial<Localized> | null;
  /** The owner's email only: the request in My Business. */
  portalUrl: string | null;
  /** Whether the email has a Reply-To (none on anything sent to the test inbox): the hint follows. */
  canReply: boolean;
  isTest: boolean;
};

export type RenderedEmail = { subject: string; html: string; text: string };

const COLORS = {
  page: "#f4f5f7",
  card: "#ffffff",
  text: "#1f2933",
  muted: "#52606d",
  rule: "#e4e7eb",
  brand: "#173b57",
  bannerBg: "#fff4d6",
  bannerText: "#5c4400",
} as const;

/** System fonts only: web fonts are unreliable in email clients (research note section 4). */
const FONTS: Record<Locale, string> = {
  en: "Arial, 'Helvetica Neue', Helvetica, sans-serif",
  ar: "Tahoma, 'Segoe UI', Arial, 'Geeza Pro', 'Noto Sans Arabic', sans-serif",
};

type Row = { label: string; html: string; text: string };

type Content = {
  subject: string;
  heading: { html: string; text: string };
  intro: { html: string; text: string };
  rows: Row[];
  /** The owner's button to the portal. */
  link: { label: string; url: string; hint: string } | null;
  replyHint: string | null;
  footer: string;
};

function t(key: MessageKey, locale: Locale): string {
  return MESSAGES[key][locale];
}

/** HTML and plain text of a value whose direction is the visitor's. */
function auto(value: string, locale: Locale): { html: string; text: string } {
  return {
    html: autoHtml(value),
    text: locale === "ar" ? autoText(value) : stripBidiControls(value),
  };
}

/** HTML and plain text of a left-to-right value. */
function ltr(value: string, locale: Locale): { html: string; text: string } {
  return {
    html: ltrHtml(value),
    text: locale === "ar" ? ltrText(value) : stripBidiControls(value),
  };
}

/** A phone number as dialled: digits and a leading +. */
function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

function linkedLtr(value: string, href: string, locale: Locale): { html: string; text: string } {
  const clean = stripBidiControls(value);
  return {
    html: `<span dir="ltr"><bdi dir="ltr"><a href="${escapeHtml(href)}" style="color:${COLORS.brand};">${escapeHtml(clean)}</a></bdi></span>`,
    text: locale === "ar" ? ltrText(clean) : clean,
  };
}

/**
 * A multi-line message: one block per line, each with its own direction (a visitor may mix
 * scripts line by line) and aligned to it (`start`; clients that ignore it keep the cell's).
 */
function messageHtml(message: string): string {
  return stripBidiControls(message)
    .split("\n")
    .map((line) =>
      line.trim() === ""
        ? "<div>&nbsp;</div>"
        : `<div dir="auto" style="text-align:start;">${escapeHtml(line)}</div>`,
    )
    .join("");
}

function serviceRow(data: RequestEmailData, locale: Locale): Row | null {
  if (data.type !== "quote" || data.serviceName === null) return null;
  // Only in the email's own language (CLAUDE.md rule 3): a name missing there hides the row.
  const name = pickLocalized(data.serviceName, locale);
  if (name === null) return null;
  return { label: t("service", locale), ...auto(name, locale) };
}

function commonRows(data: RequestEmailData, locale: Locale): Row[] {
  return [
    { label: t("reference", locale), ...ltr(data.reference, locale) },
    {
      label: t("received", locale),
      ...(() => {
        const when = formatDate(data.receivedAt, locale, { dateStyle: "long", timeStyle: "short" });
        return { html: escapeHtml(when), text: when };
      })(),
    },
  ];
}

function ownerContent(data: RequestEmailData, locale: Locale): Content {
  const business = pickLocalized(data.businessName, locale);
  const type = t(data.type, locale);
  const reference = ltr(data.reference, locale);
  const subject = business
    ? fill(t("ownerSubjectNamed", locale), {
        type,
        reference: reference.text,
        business: locale === "ar" ? autoText(business) : business,
      })
    : fill(t("ownerSubject", locale), { type, reference: reference.text });
  const heading = fill(t("ownerHeading", locale), { type });
  const intro = business
    ? {
        html: fill(escapeHtml(t("ownerIntro", locale)), { business: autoHtml(business) }),
        text: fill(t("ownerIntro", locale), { business: auto(business, locale).text }),
      }
    : { html: escapeHtml(t("ownerIntroUnnamed", locale)), text: t("ownerIntroUnnamed", locale) };

  const rows: Row[] = [
    ...commonRows(data, locale),
    { label: t("name", locale), ...auto(data.customer.name, locale) },
  ];
  if (data.customer.phone !== null) {
    rows.push({
      label: t("phone", locale),
      ...linkedLtr(data.customer.phone, telHref(data.customer.phone), locale),
    });
  }
  if (data.customer.email !== null) {
    rows.push({
      label: t("email", locale),
      ...linkedLtr(data.customer.email, mailtoHref(data.customer.email), locale),
    });
  }
  const service = serviceRow(data, locale);
  if (service) rows.push(service);
  rows.push({
    label: t("language", locale),
    html: escapeHtml(t(data.websiteLocale === "ar" ? "languageAr" : "languageEn", locale)),
    text: t(data.websiteLocale === "ar" ? "languageAr" : "languageEn", locale),
  });
  if (data.message !== null) {
    const text = stripBidiControls(data.message);
    rows.push({
      label: t("message", locale),
      html: messageHtml(data.message),
      // Each line its own isolate: an isolate ends at a line break.
      text: `\n${text
        .split("\n")
        .map((line) => (locale === "ar" && line !== "" ? autoText(line) : line))
        .join("\n")}`,
    });
  }

  return {
    subject,
    heading: { html: escapeHtml(heading), text: heading },
    intro,
    rows,
    link:
      data.portalUrl === null
        ? null
        : {
            label: t("ownerButton", locale),
            url: data.portalUrl,
            hint: t("ownerLinkHint", locale),
          },
    replyHint: data.canReply && data.customer.email !== null ? t("ownerReplyHint", locale) : null,
    footer: t("ownerFooter", locale),
  };
}

function visitorContent(data: RequestEmailData, locale: Locale): Content {
  const business = pickLocalized(data.businessName, locale);
  const reference = ltr(data.reference, locale);
  const yours = t(data.type === "quote" ? "yourQuote" : "yourEnquiry", locale);
  const introKey = business ? "visitorIntro" : "visitorIntroUnnamed";
  const intro = {
    html: fill(escapeHtml(t(introKey, locale)), {
      yours: escapeHtml(yours),
      business: business ? autoHtml(business) : "",
    }),
    text: fill(t(introKey, locale), {
      yours,
      business: business ? auto(business, locale).text : "",
    }),
  };
  const rows = commonRows(data, locale);
  const service = serviceRow(data, locale);
  if (service) rows.push(service);
  return {
    subject: fill(t("visitorSubject", locale), { reference: reference.text }),
    heading: { html: escapeHtml(t("visitorHeading", locale)), text: t("visitorHeading", locale) },
    intro,
    rows,
    link: null,
    replyHint: data.canReply ? t("visitorReplyHint", locale) : null,
    footer: t("visitorFooter", locale),
  };
}

// HTML ------------------------------------------------------------------------------------------

function layoutHtml(content: Content, locale: Locale, isTest: boolean, subject: string): string {
  const dir = directionOf(locale);
  const align = dir === "rtl" ? "right" : "left";
  const font = FONTS[locale];
  const cell = `dir="${dir}" align="${align}"`;
  // Direction as an attribute on every block, not only in CSS (some clients drop styles).
  const block = `dir="${dir}" lang="${locale}"`;
  const base = `font-family:${font};direction:${dir};text-align:${align};color:${COLORS.text};`;

  const banner = isTest
    ? `<tr><td ${cell} style="${base}padding:12px 24px;background-color:${COLORS.bannerBg};color:${COLORS.bannerText};font-size:14px;line-height:1.6;font-weight:bold;border-radius:8px 8px 0 0;">${escapeHtml(t("testBanner", locale))}</td></tr>`
    : "";

  const rows = content.rows
    .map(
      (row) =>
        `<tr><td ${cell} valign="top" width="35%" style="${base}padding:10px 6px;border-top:1px solid ${COLORS.rule};font-size:14px;line-height:1.6;color:${COLORS.muted};">${escapeHtml(row.label)}</td>` +
        `<td ${cell} valign="top" style="${base}padding:10px 6px;border-top:1px solid ${COLORS.rule};font-size:16px;line-height:1.7;">${row.html}</td></tr>`,
    )
    .join("");

  const link = content.link
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" dir="${dir}" style="margin:0 0 16px;"><tr>` +
      `<td dir="${dir}" align="center" bgcolor="${COLORS.brand}" style="border-radius:6px;">` +
      `<a href="${escapeHtml(content.link.url)}" target="_blank" style="display:inline-block;padding:12px 24px;font-family:${font};font-size:16px;font-weight:bold;line-height:1.4;color:#ffffff;text-decoration:none;border-radius:6px;">${escapeHtml(content.link.label)}</a>` +
      `</td></tr></table>` +
      `<p ${block} style="${base}margin:0 0 4px;font-size:14px;line-height:1.6;color:${COLORS.muted};">${escapeHtml(content.link.hint)}</p>` +
      `<p ${block} style="${base}margin:0 0 24px;font-size:14px;line-height:1.6;word-break:break-all;">${linkedLtr(content.link.url, content.link.url, locale).html}</p>`
    : "";

  const replyHint = content.replyHint
    ? `<p ${block} style="${base}margin:0;font-size:14px;line-height:1.6;color:${COLORS.muted};">${escapeHtml(content.replyHint)}</p>`
    : "";

  return [
    "<!DOCTYPE html>",
    `<html lang="${locale}" dir="${dir}">`,
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="color-scheme" content="light">',
    '<meta name="supported-color-schemes" content="light">',
    `<title>${escapeHtml(subject)}</title>`,
    "</head>",
    `<body dir="${dir}" lang="${locale}" style="margin:0;padding:0;background-color:${COLORS.page};">`,
    // The inbox preview line: the heading, which reads on its own.
    `<div ${block} style="display:none;max-height:0;overflow:hidden;">${content.heading.html}</div>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" dir="${dir}" style="background-color:${COLORS.page};">`,
    `<tr><td dir="${dir}" align="center" style="padding:24px 12px;">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" dir="${dir}" style="max-width:600px;background-color:${COLORS.card};border-radius:8px;">`,
    banner,
    `<tr><td ${cell} style="${base}padding:28px 24px;font-size:16px;line-height:1.7;">`,
    `<h1 ${block} style="${base}margin:0 0 12px;font-size:22px;line-height:1.6;font-weight:bold;">${content.heading.html}</h1>`,
    `<p ${block} style="${base}margin:0 0 20px;">${content.intro.html}</p>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" dir="${dir}" style="border-collapse:collapse;margin:0 0 24px;">${rows}</table>`,
    link,
    replyHint,
    "</td></tr>",
    "</table>",
    `<p ${block} style="${base}max-width:600px;margin:16px auto 0;padding:0 12px;font-size:13px;line-height:1.6;color:${COLORS.muted};">${escapeHtml(content.footer)}</p>`,
    "</td></tr>",
    "</table>",
    "</body>",
    "</html>",
  ].join("\n");
}

// Plain text ------------------------------------------------------------------------------------

function layoutText(content: Content, locale: Locale, isTest: boolean): string {
  const lines: string[] = [];
  if (isTest) lines.push(t("testBanner", locale), "");
  lines.push(content.heading.text, "", content.intro.text, "");
  // A multi-line value (the message) starts on its own line.
  for (const row of content.rows) {
    lines.push(
      row.text.startsWith("\n") ? `${row.label}:${row.text}` : `${row.label}: ${row.text}`,
    );
  }
  if (content.link) {
    lines.push(
      "",
      `${content.link.label}:`,
      locale === "ar" ? ltrText(content.link.url) : content.link.url,
    );
  }
  if (content.replyHint) lines.push("", content.replyHint);
  // The standard signature separator: dash, dash, space.
  lines.push("", "-- ", content.footer);
  return `${lines.join("\n")}\n`;
}

// ------------------------------------------------------------------------------------------------

/**
 * One email in one language. Deterministic: the same row always renders the same bytes, which
 * Resend's idempotency key requires (a retry with a different body is refused).
 */
export function renderEmail(
  template: TemplateId,
  locale: Locale,
  data: RequestEmailData,
): RenderedEmail {
  const content =
    template === "request_received_owner"
      ? ownerContent(data, locale)
      : visitorContent(data, locale);
  const subject = data.isTest
    ? fill(t("testSubject", locale), { subject: content.subject })
    : content.subject;
  return {
    subject,
    html: layoutHtml(content, locale, data.isTest, subject),
    text: layoutText(content, locale, data.isTest),
  };
}
