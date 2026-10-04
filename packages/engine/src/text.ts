// Text and identifiers shared by every design file schema.
import { z } from "zod";

/**
 * Text in both languages (ADR-0007). Either side may be missing or empty in a design file: the
 * snapshot builder hides an item whose text is missing in a locale and never falls back to
 * the other language.
 */
export const localizedText = z.strictObject({
  en: z.string().max(5000).exactOptional(),
  ar: z.string().max(5000).exactOptional(),
});
export type LocalizedText = z.infer<typeof localizedText>;

const SEGMENT = "[a-z0-9]+(?:-[a-z0-9]+)*";

/** Site slugs, template names and page ids: lower-case ASCII words joined by hyphens. */
export const SLUG = new RegExp(`^${SEGMENT}$`);
export const slug = z.string().regex(SLUG, "lower-case letters, digits and single hyphens");

/**
 * Page slug in one locale: "" for the home page, else segments joined by "/". Letters of any
 * script are allowed (P0-03: don't bake ASCII-only slugs into the schemas); the renderer may
 * restrict them further until Arabic slugs are tested end to end. Deliberately excluded:
 * Arabic-Indic digits (URLs use 0-9, like the `nu-latn` number rule), and marks and modifiers such
 * as tashkeel (U+064B–U+0652) and tatweel (U+0640), which make look-alike URLs. Slugs must be NFC
 * so the build and the router agree on the bytes.
 */
const SLUG_CHAR = "[\\p{Ll}\\p{Lo}0-9]";
const SLUG_SEGMENT = `${SLUG_CHAR}+(?:-${SLUG_CHAR}+)*`;
export const PAGE_SLUG = new RegExp(`^(?:${SLUG_SEGMENT}(?:/${SLUG_SEGMENT})*)?$`, "u");
export const pageSlug = z
  .string()
  .regex(PAGE_SLUG, "page slug segments joined by / (letters, 0-9, single hyphens)")
  .refine((value) => value === value.normalize("NFC"), "must be Unicode NFC");

/** A DNS hostname, lower case, at least two labels. */
export const hostname = z
  .string()
  .regex(
    /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/,
    "a lower-case hostname",
  );

/** An international phone number for links (tel:, wa.me): "+" and digits, spaces allowed. */
export const phone = z.string().regex(/^\+[0-9][0-9 ]{6,19}$/, "+ and digits");
