import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@alahillah/ui/fonts/alexandria-noto-kufi.css";
import { App, MESSAGES } from "./App";
import { applyDocumentLocale, localeFromPath } from "./locale";
import "./index.css";

const root = document.getElementById("root");
if (!root) throw new Error("Root element #root not found");

const locale = localeFromPath(window.location.pathname);
applyDocumentLocale(document, locale);
document.title = MESSAGES[locale].partners.placeholder.title;

createRoot(root).render(
  <StrictMode>
    <App locale={locale} />
  </StrictMode>,
);
