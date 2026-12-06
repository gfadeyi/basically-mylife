import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { UpdateBanner } from "./components/UpdateBanner";
import { defineSchema } from "./core/db";
import { modules } from "./modules/registry";
import "./styles.css";

defineSchema(modules);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
    <UpdateBanner />
  </StrictMode>,
);
