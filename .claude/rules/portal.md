---
paths:
  - "apps/portal/**"
---

# My Business portal

- Owners edit **data, not design**: requests, services, products, categories, photos and business info. Never expose layout, sections or theme.
- Uses only the Supabase **publishable** key plus the user's session. RLS is the final guard, so never rely on hiding UI for security.
- Login is an email one-time code (not a magic link). Handle expired and invalid codes, and resends, in both languages.
- Fully bilingual with an RTL layout. Mobile-first (owners use phones). Installable PWA.
- Every write shows clear success and error states and is recorded in `activity_log`. Removing an item is a soft delete with undo.
- After catalog changes, show the "Website updating…" → "Website updated" status from the site's release state.
