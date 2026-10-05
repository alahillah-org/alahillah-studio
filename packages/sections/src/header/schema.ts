import { z } from "zod";
import { action } from "../core/action.tsx";
import { base, photo, variant } from "../core/schema.ts";

export const HEADER_VARIANTS = ["inline", "centered", "contact-bar"] as const;

export const headerSchema = z.strictObject({
  ...base,
  variant: variant(HEADER_VARIANTS),
  /** A logo photo; without one the company name is shown. */
  logo: photo.optional(),
  action: action.optional(),
});
