import { lazy, type ComponentType } from "react";

const chargeurs: (() => Promise<unknown>)[] = [];

/**
 * Composant chargé à la demande (React.lazy), noté pour être préchargé ensuite.
 * Hors ligne, le chargement attend le retour du réseau puis reprend seul (l'écran reste sur « Chargement… »,
 * le bandeau hors ligne explique pourquoi) ; un échec en ligne (fichier disparu après un déploiement) va à l'écran d'erreur.
 */
export function paresseux<T extends ComponentType>(charger: () => Promise<{ default: T }>) {
  let enCours: Promise<{ default: T }> | undefined;
  const charge = () => (enCours ??= (async () => {
    for (;;) {
      try { return await charger(); } catch (e) {
        if (navigator.onLine) {
          enCours = undefined; // un préchargement raté (portail captif, coupure brève) ne condamne pas la page : on réessaiera
          throw e;
        }
        // le réseau peut revenir juste avant qu'on écoute : on vérifie aussi après avoir branché l'écoute
        await new Promise<void>((ok) => { window.addEventListener("online", () => ok(), { once: true }); if (navigator.onLine) ok(); });
      }
    }
  })());
  chargeurs.push(charge);
  return lazy(charge);
}

/**
 * Charge en arrière-plan tout ce qui est à la demande : le service worker le met en cache (modules utilisables
 * hors ligne même jamais ouverts) et un onglet resté ouvert pendant un nouveau déploiement ne réclame pas un fichier disparu.
 */
export async function prechargerTout() {
  await Promise.allSettled(chargeurs.map((c) => c()));
  if (navigator.serviceWorker?.controller) mettreEnCache();
}

/**
 * Redemande au service worker les fichiers de l'appli déjà chargés : à la première visite, ceux arrivés avant qu'il
 * prenne la main ne sont pas dans son cache. Les déjà présents sont servis par le cache, sans réseau.
 */
export function mettreEnCache() {
  void fetch(new URL("./", location.href).href).catch(() => {}); // la page elle-même : même clé que les navigations dans le service worker
  for (const e of performance.getEntriesByType("resource")) if (/\/assets\/[^/]+\.(js|css)$/.test(new URL(e.name).pathname)) void fetch(e.name).catch(() => {});
}
