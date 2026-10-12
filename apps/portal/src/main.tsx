import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@alahillah/ui/fonts/alexandria-noto-kufi.css";
import { App } from "./app/App";
import { registerServiceWorker } from "./pwa/register";
import "./index.css";

const root = document.getElementById("root");
if (!root) throw new Error("Root element #root not found");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

registerServiceWorker();
