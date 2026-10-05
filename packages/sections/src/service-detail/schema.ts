import { z } from "zod";
import { action } from "../core/action.tsx";
import { base, variant } from "../core/schema.ts";

export const SERVICE_DETAIL_VARIANTS = ["standard"] as const;

/** The page template for one service; the service itself comes from the catalog. */
export const serviceDetailSchema = z.strictObject({
  ...base,
  variant: variant(SERVICE_DETAIL_VARIANTS),
  showPrice: z.boolean(),
  action: action.optional(),
});
