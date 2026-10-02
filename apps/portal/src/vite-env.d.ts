/// <reference types="vite/client" />

// Public build-time settings (apps/portal/.env.example). Never a secret: vite.config.ts refuses
// secret-looking values.
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
