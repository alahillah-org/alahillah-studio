// Building blocks for section schemas (plan §13.2). Stored props are bilingual: text is `{ en, ar }`
// (ADR-0007), images are photo references, never URLs typed by people.
import { isSafeLinkUrl, localizedText, MAX_LINK_URL } from "@alahillah/engine";
import { z } from "zod";

/** Text the section needs. Missing in a locale, it hides the whole section there. */
export const text = localizedText;

/** Text the section can do without. Missing in a locale, it hides only that element there. */
export const optionalText = localizedText.optional();

/** `_v` and the Puck `id` every stored section has. */
export const base = { id: z.string().min(1), _v: z.literal(1) };

/**
 * A place on a photo to keep in view when it is cropped: 0–1 from the image's own top-left corner
 * (image pixels, so it is the same in both reading directions).
 */
export const focal = z.strictObject({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) });

/**
 * A photo in a section: a Supabase photo id or a template placeholder (`placeholder:<name>`). The
 * renderer turns it into pre-generated image variants (P1-10); the studio uses the placeholders.
 */
export const photo = z.strictObject({
  photoId: z
    .string()
    .regex(
      /^(?:placeholder:[a-z0-9-]+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/,
      "a photo id or placeholder:<name>",
    ),
  // Empty in both languages means a decorative image (alt="").
  alt: localizedText,
  focal: focal.optional(),
});

/*
 * Optional looks a card section can take (P1-19). Absent, a section keeps the look it had before
 * these props existed (a minor change, plan §13.3).
 */
export const GRID_LAYOUTS = ["fixed", "auto"] as const;
export const CARD_STYLES = ["outlined", "elevated"] as const;
export const BACKGROUNDS = ["plain", "tint", "gradient"] as const;
export const appearance = {
  /** "auto": the number of columns follows the number of cards (no lone or empty card). */
  grid: z.enum(GRID_LAYOUTS).optional(),
  cardStyle: z.enum(CARD_STYLES).optional(),
  /** From theme colours only: no free colours. */
  background: z.enum(BACKGROUNDS).optional(),
};

/** An item id inside an array prop, so translations follow the item when it moves (ADR-0010). */
export const itemId = z.string().min(1);

/** Variant field: one of a section's fixed looks. */
export function variant<const T extends readonly [string, ...string[]]>(values: T) {
  return z.enum(values);
}

export const ACTION_KINDS = ["call", "whatsapp", "email", "page", "link"] as const;

/**
 * A call to action. A section stores what the button does; the link comes from the company
 * profile (phone, WhatsApp, email) or the page list, so a changed number updates every button.
 * Kind "link" (P1-17, a minor change: `url` is optional and the other kinds are unchanged) opens
 * another website, the only free-text address a design may hold.
 */
export const action = z
  .strictObject({
    label: text,
    kind: z.enum(ACTION_KINDS),
    /** For kind "page": the page id (its URL differs per language). */
    pageId: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .optional(),
    /** For kind "link": the website to open (`isSafeLinkUrl`). */
    url: z.string().max(MAX_LINK_URL).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.kind === "link" && !isSafeLinkUrl(value.url)) {
      ctx.addIssue({
        code: "custom",
        path: ["url"],
        message: "a link needs an https:// address of a public website",
      });
    }
    // The only free-text address a design holds is a link's (P1-17): none left on other buttons.
    if (value.kind !== "link" && value.url !== undefined && value.url !== "") {
      ctx.addIssue({
        code: "custom",
        path: ["url"],
        message: "only a button that opens a link has a website address",
      });
    }
  });

/** Props a section can do without: missing text in a locale hides only that element. */
export function optionalProps(schema: z.ZodObject<z.ZodRawShape>): string[] {
  return Object.entries(schema.shape)
    .filter(([, field]) => z.safeParse(field, undefined).success)
    .map(([key]) => key);
}
