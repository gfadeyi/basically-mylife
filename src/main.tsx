import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { UpdateBanner } from "./components/UpdateBanner";
import { appliquerFermeture } from "./components/Bureau";
import { defineSchema } from "./core/db";
import { isDesktop } from "./core/platform";
import { modules } from "./modules/registry";
import { appliquerTheme, prefsEnCache } from "./core/prefs";
import "./styles.css";
import { Erreur } from "./components/Erreur";
import { capterErreursGlobales } from "./core/erreurs";
import { mettreEnCache } from "./core/paresseux";

declare const __BUILD_ID__: string; // posé par vite.config.ts (define)

capterErreursGlobales();
defineSchema(modules);
appliquerTheme(prefsEnCache()); // thème choisi appliqué avant le premier rendu

// Version web installable (PWA) : le service worker met l'appli en cache. Jamais dans le .exe ni en dev.
if (import.meta.env.PROD && !isDesktop && "serviceWorker" in navigator) {
  window.addEventListener("load", () => void navigator.serviceWorker.register(`./sw.js?v=${__BUILD_ID__}`));
  // première prise en main : ce qui a été chargé avant lui passe dans son cache (appli complète hors ligne)
  navigator.serviceWorker.addEventListener("controllerchange", mettreEnCache, { once: true });
}

// .exe : fermer la fenêtre la range dans la barre système, sauf si désactivé sur cet ordinateur (Paramètres → Notifications).
if (isDesktop) void appliquerFermeture().catch((e) => console.warn("Réglage de fermeture non appliqué", e));

// Demande au navigateur de ne pas effacer la base locale pour faire de la place (sans effet si refusé).
if (!isDesktop) void navigator.storage?.persist?.().catch(() => undefined);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Erreur zone="appli" plein><App /></Erreur>
    <UpdateBanner />
  </StrictMode>,
);
