# @alahillah/market-domain

Marketplace-only logic (ADR-0021): types, Zod schemas, pricing and status rules shared by `apps/market`, `apps/partners` and later the Expo apps. It must stay platform-neutral: no DOM, no Node APIs, no React.

Saudi locale helpers (M1-02, ADR-0025), all on the `market-sa` profile of `@alahillah/i18n`:

- `formatMoneyHalalas(4550, "en" | "ar")`: money is stored as integer halalas and shown as `SAR 45.50` / `‏45.50 ر.س.‏`, always two decimals. Negative amounts (refunds, discounts) come out as `-SAR 45.50` / `‏‎-45.50 ر.س.‏`. In UI wrap prices in `<bdi>`, never `dir="ltr"`. CLDR's Arabic symbol ends with a dot, so don't put a full stop straight after a price in copy.
- `formatSlotDate()` / `formatSlotTime()`: `timestamptz` values shown in Asia/Riyadh, Gregorian, 12-hour (`Sunday, 1 November 2026` · `4:00 pm`). Timestamps without an offset are refused.
- `normaliseSaudiMobile()` / `isSaudiMobile()`: any common way of writing a Saudi mobile, to E.164 `+9665XXXXXXXX`; allocated mobile ranges only.

Next: listings and categories (M1-04), orders (M1-08).
