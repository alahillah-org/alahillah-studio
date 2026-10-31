/// <reference types="vite/client" />

// Public build-time settings (README.md). Never a secret: vite.config.ts refuses secret-looking
// values and any other VITE_* name.
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
