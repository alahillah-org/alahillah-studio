import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { publicEnvProblems } from "./vite.config.ts";

// The test-only harness (P1-08): the shared catalog editors with an owner session, for the
// portal's browser tests until the real portal screens arrive (P1-14). A separate entry and output
// directory, so `vite build` (the production portal) never contains it. Same public-env guard.
export default defineConfig(({ mode }) => {
  const problems = publicEnvProblems(loadEnv(mode, ".", "VITE_"));
  if (problems.length > 0) {
    throw new Error(`Refusing to build the portal harness: ${problems.join("; ")}.`);
  }
  return {
    plugins: [react(), tailwindcss()],
    build: { outDir: "dist-harness", rollupOptions: { input: "harness.html" } },
  };
});
