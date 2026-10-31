/**
 * Marketplace domain: types, Zod schemas, pricing and status logic shared by `apps/market`,
 * `apps/partners` and, later, the Expo apps (docs/plan/marketplace-plan.md §3).
 *
 * M1-01 only creates the package. Entities arrive with their prompts: the Saudi locale helpers in
 * M1-02, listings and categories in M1-04, orders in M1-08.
 */
import { z } from "zod";

/** The two marketplace web apps. A first export so the package and its tests are wired up. */
export const MARKET_APPS = ["market", "partners"] as const;
export type MarketApp = (typeof MARKET_APPS)[number];

export const marketAppSchema = z.enum(MARKET_APPS);
