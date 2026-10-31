import { assertPublicEnv } from "@alahillah/config/vite/public-env";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

// Every VITE_* value is compiled into public JavaScript: only the public Supabase URL and the
// publishable key are allowed (CLAUDE.md rule 5; README.md).
const ALLOWED = new Set(["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY"]);

export default defineConfig(({ mode }) => {
  assertPublicEnv("apps/partners", loadEnv(mode, ".", "VITE_"), ALLOWED);
  return { plugins: [react(), tailwindcss()] };
});
