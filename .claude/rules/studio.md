---
paths:
  - "apps/studio/**"
---

# Local studio

- Runs only on `127.0.0.1`. Never add deployment config, and never expose it on a network.
- Staff sign in to Supabase with their own account (password + TOTP 2FA). No secret or service keys on laptops.
- Site designs are read from and written to `sites/` and `templates/` files in the working copy. Git operations stay with the developer.
- Writes go through `@alahillah/engine` (validation, stable formatting). Never write raw JSON directly from UI code.
- Puck integration code lives here. Section components stay in `packages/sections` and must not import Puck.
