// Zod schemas mirroring the database checks (supabase/migrations/*_p1_04_*.sql), so the portal,
// the studio and the api Worker reject what the database would reject, with a field-level
// message, before a round trip. The database stays the authority.
import { z } from "zod";
import type { Database, TablesInsert, TablesUpdate } from "./database.types.ts";
import { hasFormatChars, isPlainText, normalizeNewlines, trimText } from "./text.ts";

/** Text in both languages (ADR-0007). A blank language is left out: it hides the item there. */
export type LocalizedText = { en?: string; ar?: string };

const LOCALES = ["en", "ar"] as const;
const id = z.guid();
const int4 = z.number().int().min(-2147483648).max(2147483647);

function cleanText(value: string, multiline: boolean): string {
  return trimText(multiline ? normalizeNewlines(value) : value);
}

/** Plain text (private.is_plain_text after trimming): 1..maxLength characters. */
export function plainText(maxLength: number, multiline = false) {
  return z
    .string()
    .overwrite((value) => cleanText(value, multiline))
    .refine((value) => isPlainText(value, maxLength, multiline), {
      message: `1 to ${maxLength} characters, without control or text-direction characters`,
    });
}

function toLocalizedText(
  value: { en?: string; ar?: string },
  maxLength: number,
  multiline: boolean,
  ctx: z.RefinementCtx,
): LocalizedText {
  const text: LocalizedText = {};
  for (const locale of LOCALES) {
    const raw = value[locale];
    if (raw === undefined) continue;
    const cleaned = cleanText(raw, multiline);
    if (cleaned === "") continue;
    if (!isPlainText(cleaned, maxLength, multiline)) {
      ctx.addIssue({
        code: "custom",
        path: [locale],
        message: `at most ${maxLength} characters, without control or text-direction characters`,
      });
      continue;
    }
    text[locale] = cleaned;
  }
  return text;
}

const localizedShape = z.strictObject({
  en: z.string().exactOptional(),
  ar: z.string().exactOptional(),
});

/** Required localized text (private.is_localized_text): English or Arabic, or both. */
export function localizedText(maxLength: number, multiline = false) {
  return localizedShape.transform((value, ctx) => {
    const text = toLocalizedText(value, maxLength, multiline, ctx);
    if (text.en === undefined && text.ar === undefined) {
      ctx.addIssue({ code: "custom", message: "English or Arabic text is required" });
    }
    return text;
  });
}

/** Optional localized text: null, or both languages blank, clears the column. */
export function optionalLocalizedText(maxLength: number, multiline = false) {
  return localizedShape.nullable().transform((value, ctx): LocalizedText | null => {
    if (value === null) return null;
    const text = toLocalizedText(value, maxLength, multiline, ctx);
    return text.en === undefined && text.ar === undefined ? null : text;
  });
}

// Catalog -------------------------------------------------------------------------------------------

const serviceFields = {
  category_id: id.nullable(),
  name: localizedText(200),
  short_desc: optionalLocalizedText(300),
  body: optionalLocalizedText(5000, true),
  photo_id: id.nullable(),
  price_label: optionalLocalizedText(100),
  featured: z.boolean(),
  visible: z.boolean(),
  sort: int4,
};

/** A new service. The columns a signed-in user may insert (the column grants). */
export const serviceCreate = z.strictObject({
  company_id: id,
  name: serviceFields.name,
  category_id: serviceFields.category_id.exactOptional(),
  short_desc: serviceFields.short_desc.exactOptional(),
  body: serviceFields.body.exactOptional(),
  photo_id: serviceFields.photo_id.exactOptional(),
  price_label: serviceFields.price_label.exactOptional(),
  featured: serviceFields.featured.exactOptional(),
  visible: serviceFields.visible.exactOptional(),
  sort: serviceFields.sort.exactOptional(),
});

/** A change to a service. company_id never changes; removal and restore have their own calls. */
export const serviceUpdate = z
  .strictObject({
    name: serviceFields.name.exactOptional(),
    category_id: serviceFields.category_id.exactOptional(),
    short_desc: serviceFields.short_desc.exactOptional(),
    body: serviceFields.body.exactOptional(),
    photo_id: serviceFields.photo_id.exactOptional(),
    price_label: serviceFields.price_label.exactOptional(),
    featured: serviceFields.featured.exactOptional(),
    visible: serviceFields.visible.exactOptional(),
    sort: serviceFields.sort.exactOptional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: "nothing to change" });

export const serviceCategoryCreate = z.strictObject({
  company_id: id,
  name: localizedText(200),
  sort: int4.exactOptional(),
});

export const serviceCategoryUpdate = z
  .strictObject({ name: localizedText(200).exactOptional(), sort: int4.exactOptional() })
  .refine((value) => Object.keys(value).length > 0, { message: "nothing to change" });

/** Ids for a reorder call (1 to 500, no repeats). */
export const reorderIds = z
  .array(id)
  .min(1)
  .max(500)
  .refine((ids) => new Set(ids).size === ids.length, { message: "an id appears twice" });

// Requests ------------------------------------------------------------------------------------------

export const REQUEST_TYPES = ["enquiry", "quote"] as const;
export type RequestType = (typeof REQUEST_TYPES)[number];

export const REQUEST_STATUSES = ["new", "contacted", "completed", "cancelled"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const requestStatus = z.enum(REQUEST_STATUSES);

/** A note on a request (request_events.note): up to 2000 characters, line breaks allowed. */
export const requestNote = plainText(2000, true);

/** A single line a website visitor typed: also no zero-width or direction marks. */
function visitorLine(maxLength: number) {
  return plainText(maxLength).refine((value) => !hasFormatChars(value), {
    message: "contains invisible characters",
  });
}

const blankToUndefined = (value: unknown) =>
  typeof value === "string" && trimText(value) === "" ? undefined : value;

const PHONE = /^\+?[0-9][0-9 ()-]{5,19}$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const CONSENT_TEXT_VERSION = /^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/;

/**
 * What a website form posts: the visitor's fields, as submit_request validates them. Strict, so a
 * body that names a site, a company or test mode is refused: the api Worker (P1-05) derives the
 * site from the request's Origin and test mode from the hostname, then calls submitRequestArgs.
 */
export const submitRequestBody = z
  .strictObject({
    type: z.enum(REQUEST_TYPES),
    locale: z.enum(LOCALES),
    customer_name: visitorLine(120),
    phone: z.preprocess(
      blankToUndefined,
      z.string().overwrite(trimText).regex(PHONE, "a phone number").optional(),
    ),
    email: z.preprocess(
      blankToUndefined,
      z
        .string()
        .overwrite((value) => trimText(value).toLowerCase())
        .refine((value) => isPlainText(value, 254, false) && !hasFormatChars(value), {
          message: "an email address",
        })
        .regex(EMAIL, "an email address")
        .optional(),
    ),
    message: z.preprocess(blankToUndefined, plainText(2000, true).optional()),
    consent_text_version: z.string().overwrite(trimText).regex(CONSENT_TEXT_VERSION),
    marketing_opt_in: z.boolean().default(false),
    /** A quote's chosen service (P1-10); submit_request checks it is the site's own and shown. */
    service_id: id.optional(),
  })
  .refine((value) => value.phone !== undefined || value.email !== undefined, {
    message: "a phone number or an email address is required",
    path: ["phone"],
  })
  .refine((value) => value.service_id === undefined || value.type === "quote", {
    message: "only a quote names a service",
    path: ["service_id"],
  });

export type SubmitRequestBody = z.output<typeof submitRequestBody>;

/** What the api Worker knows from the request itself, never from the body. */
export type SubmitRequestOrigin = {
  /** The site whose registered hostname the Origin matched. */
  siteId: string;
  /** True on a demo or preview hostname. The database also forces it for a site in demo mode. */
  isTest: boolean;
};

/** submit_request's arguments: a parsed body plus what the Worker derived from the Origin. */
export function submitRequestArgs(
  body: SubmitRequestBody,
  origin: SubmitRequestOrigin,
): Database["public"]["Functions"]["submit_request"]["Args"] {
  return {
    p_site_id: id.parse(origin.siteId),
    p_type: body.type,
    p_locale: body.locale,
    p_customer_name: body.customer_name,
    p_consent_text_version: body.consent_text_version,
    ...(body.phone === undefined ? {} : { p_phone: body.phone }),
    ...(body.email === undefined ? {} : { p_email: body.email }),
    ...(body.message === undefined ? {} : { p_message: body.message }),
    p_marketing_opt_in: body.marketing_opt_in,
    p_is_test: origin.isTest,
    ...(body.service_id === undefined ? {} : { p_service_id: body.service_id }),
  };
}

// Photos (P1-08 uploads) -------------------------------------------------------------------------

/** Storage key rules (private.is_valid_photo_path): companies/<company id>/<file>.<image ext>. */
const PHOTO_PATH =
  /^companies\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/[A-Za-z0-9_-][A-Za-z0-9._-]{0,122}\.(jpe?g|png|webp|avif)$/;

/** A photo key; the extension must be lower case (IMG_0001.JPG is refused: rename on upload). */
export const photoPath = z
  .string()
  .regex(PHOTO_PATH, "companies/<company id>/<file>.jpg|png|webp|avif");

/** A focal point coordinate: numeric(4,3) between 0 and 1, so at most three decimals. */
const focal = z
  .number()
  .min(0)
  .max(1)
  .refine(
    // The database would round 0.1234 to 0.123 without a word; refuse it instead.
    (value) => Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-9,
    {
      message: "at most three decimals",
    },
  );
const pixels = z.number().int().min(1).max(20000);

export const photoCreate = z
  .strictObject({
    company_id: id,
    storage_path: photoPath,
    sha256: z
      .string()
      .regex(/^[0-9a-f]{64}$/)
      .nullable()
      .exactOptional(),
    alt: optionalLocalizedText(300).exactOptional(),
    width: pixels.nullable().exactOptional(),
    height: pixels.nullable().exactOptional(),
    focal_x: focal.exactOptional(),
    focal_y: focal.exactOptional(),
  })
  .refine((value) => PHOTO_PATH.exec(value.storage_path)?.[1] === value.company_id, {
    message: "the key must be in the photo's company folder",
    path: ["storage_path"],
  });

/** A change to a photo: the key and the file's measured facts are fixed once the row exists. */
export const photoUpdate = z
  .strictObject({
    alt: optionalLocalizedText(300).exactOptional(),
    focal_x: focal.exactOptional(),
    focal_y: focal.exactOptional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: "nothing to change" });

// Compile-time checks against the generated types: every schema key is a real column, and every
// output is assignable to the row the database takes. (Value sets such as statuses are checked by
// the tests, because the generated types say only `string`.)
type KeysWithin<A, B> = Exclude<keyof A, keyof B> extends never ? true : false;
type Assignable<A, B> = A extends B ? true : false;
const schemaChecks: [
  KeysWithin<z.output<typeof serviceCreate>, TablesInsert<"services">>,
  KeysWithin<z.output<typeof serviceUpdate>, TablesUpdate<"services">>,
  KeysWithin<z.output<typeof serviceCategoryCreate>, TablesInsert<"service_categories">>,
  KeysWithin<z.output<typeof serviceCategoryUpdate>, TablesUpdate<"service_categories">>,
  Assignable<z.output<typeof serviceCreate>, TablesInsert<"services">>,
  Assignable<z.output<typeof serviceUpdate>, TablesUpdate<"services">>,
  Assignable<z.output<typeof serviceCategoryCreate>, TablesInsert<"service_categories">>,
  Assignable<z.output<typeof serviceCategoryUpdate>, TablesUpdate<"service_categories">>,
  KeysWithin<z.output<typeof photoCreate>, TablesInsert<"photos">>,
  KeysWithin<z.output<typeof photoUpdate>, TablesUpdate<"photos">>,
  Assignable<z.output<typeof photoCreate>, TablesInsert<"photos">>,
  Assignable<z.output<typeof photoUpdate>, TablesUpdate<"photos">>,
] = [true, true, true, true, true, true, true, true, true, true, true, true];
void schemaChecks;
