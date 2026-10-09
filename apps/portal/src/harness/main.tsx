// Test-only entry (harness.html, vite.harness.config.ts): never part of the production portal.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@alahillah/ui/fonts/alexandria-noto-kufi.css";
import "../index.css";
import { CatalogHarness, harnessLocale } from "./CatalogHarness";

const root = document.getElementById("root");
if (!root) throw new Error("Root element #root not found");

createRoot(root).render(
  <StrictMode>
    <CatalogHarness locale={harnessLocale()} />
  </StrictMode>,
);
