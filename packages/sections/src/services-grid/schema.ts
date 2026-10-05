import { catalogSource } from "@alahillah/engine";
import { z } from "zod";
import { action } from "../core/action.tsx";
import { base, optionalText, text, variant } from "../core/schema.ts";

export const SERVICES_GRID_VARIANTS = ["cards", "list"] as const;

export const servicesGridSchema = z.strictObject({
  ...base,
  variant: variant(SERVICES_GRID_VARIANTS),
  heading: text,
  intro: optionalText,
  /** Which services to show: a rule, never copies of catalog rows (plan §13.1). */
  source: catalogSource,
  /** Show at most this many (all when absent). */
  limit: z.number().int().min(1).max(24).optional(),
  showPrices: z.boolean(),
  /** A link to the full services page, for example. */
  action: action.optional(),
});
