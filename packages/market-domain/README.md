# @alahillah/market-domain

Marketplace-only logic (ADR-0021): types, Zod schemas, pricing and status rules shared by `apps/market`, `apps/partners` and later the Expo apps. It must stay platform-neutral: no DOM, no Node APIs, no React.

Empty on purpose in M1-01. M1-02 adds the Saudi locale helpers, M1-04 listings and categories, M1-08 orders.
