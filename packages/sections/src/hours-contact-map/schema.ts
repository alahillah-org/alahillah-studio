import { z } from "zod";
import { base, optionalText, text, variant } from "../core/schema.ts";

export const HOURS_CONTACT_MAP_VARIANTS = ["split", "stacked"] as const;

export const hoursContactMapSchema = z.strictObject({
  ...base,
  variant: variant(HOURS_CONTACT_MAP_VARIANTS),
  heading: text,
  intro: optionalText,
  /** The map pin. Without it only the "open in maps" links are shown. */
  location: z
    .strictObject({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
    .optional(),
});
