/**
 * Marketplace domain: types, Zod schemas, pricing and status logic shared by `apps/market`,
 * `apps/partners` and, later, the Expo apps (docs/plan/marketplace-plan.md §3).
 *
 * Entities arrive with their prompts: listings and categories in M1-04, orders in M1-08.
 * M1-02 added the Saudi locale helpers (ADR-0025): money in halalas, slot times in Asia/Riyadh,
 * Saudi mobile numbers.
 */
import { z } from "zod";

/** The two marketplace web apps. A first export so the package and its tests are wired up. */
export const MARKET_APPS = ["market", "partners"] as const;
export type MarketApp = (typeof MARKET_APPS)[number];

export const marketAppSchema = z.enum(MARKET_APPS);

export {
  formatMoneyHalalas,
  halalasToDecimal,
  MARKET_PROFILE,
  type MarketProfile,
} from "./money.ts";
export { formatSlotDate, formatSlotTime, toInstant, type Instant } from "./slot-time.ts";
export { isSaudiMobile, normaliseSaudiMobile, type SaudiMobile } from "./phone.ts";
