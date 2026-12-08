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
        if (navigator.onLine) throw e;
        await new Promise((ok) => window.addEventListener("online", ok, { once: true }));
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
export function prechargerTout() {
  for (const c of chargeurs) void c().catch(() => {});
}
