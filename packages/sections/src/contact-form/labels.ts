// The UI strings a request form shows, picked from the section labels on the server, so only these
// travel to the browser. A plain module: a value exported from a "use client" file would reach
// server code as a client reference, not as the list.
import type { SectionLabels } from "../core/labels.ts";

export const FORM_LABEL_KEYS = [
  "formName",
  "formPhone",
  "formEmail",
  "formContactHint",
  "formMessage",
  "formService",
  "formServiceOther",
  "formMarketing",
  "formPrivacy",
  "formSubmit",
  "formSending",
  "formUnavailable",
  "formNoScript",
  "formHoneypot",
  "formErrorSummary",
  "formErrorPrefix",
  "formErrorName",
  "formErrorNameLength",
  "formErrorContact",
  "formErrorPhone",
  "formErrorEmail",
  "formErrorMessageLength",
  "formErrorService",
  "formErrorVerification",
  "formErrorInvalid",
  "formErrorRejected",
  "formErrorUnavailable",
  "formErrorRateLimited",
  "formErrorServer",
  "formErrorNetwork",
  "formSuccessTitle",
  "formSuccess",
  "formReference",
  "formWhatsAppFollowUp",
  "formWhatsAppMessage",
  "requiredField",
] as const satisfies readonly (keyof SectionLabels)[];

/** Only the strings the form shows travel to the browser, never the whole catalog. */
export type FormLabels = Pick<SectionLabels, (typeof FORM_LABEL_KEYS)[number]>;
