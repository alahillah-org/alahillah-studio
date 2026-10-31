// The M1-01 latency spike page (latency/README.md): its own root and output, so it is never part
// of the market app's build. It takes the project URL and publishable key at run time, from the
// form, so no VITE_* value is read here.
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  root: fileURLToPath(new URL("./latency", import.meta.url)),
  envDir: false,
  build: {
    outDir: fileURLToPath(new URL("./dist-latency", import.meta.url)),
    emptyOutDir: true,
  },
});
