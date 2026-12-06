import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { defineSchema } from "./core/db";
import { modules } from "./modules/registry";
import "./styles.css";

defineSchema(modules);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
