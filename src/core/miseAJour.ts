// Mises à jour de l'appli, partagées par la bannière et Paramètres → Application.
// .exe : module de mise à jour Tauri (latest.json sur le site). Web : la page est-elle encore celle en ligne ?
import { useEffect, useState, useSyncExternalStore } from "react";
import { isDesktop } from "./platform";
import { dateDuBuild, messageMaj, scriptPrincipal } from "./versions";

declare const __BUILD_ID__: string; // posé par vite.config.ts (define) : horodatage du build en base 36

type Update = NonNullable<Awaited<ReturnType<typeof import("@tauri-apps/plugin-updater").check>>>;

export type StatutMaj = "attente" | "verification" | "a-jour" | "disponible" | "installation" | "erreur";
export interface EtatMaj {
  statut: StatutMaj;
  nouvelle?: { version: string; notes: string }; // .exe : version proposée ; web : nouvelle version en ligne (sans numéro)
  progres: number | null; // téléchargement en %, null hors installation
  erreur?: string; // installation ratée (montrée aussi dans la bannière)
  erreurVerif?: string; // dernière vérification ratée (Paramètres seulement)
  verifieLe?: number;
}

let etat: EtatMaj = { statut: "attente", progres: null };
let update: Update | null = null;
let enCours: Promise<void> | null = null;
const abonnes = new Set<() => void>();
const changer = (e: Partial<EtatMaj>) => { etat = { ...etat, ...e }; abonnes.forEach((f) => f()); };

export const useMiseAJour = () =>
  useSyncExternalStore((f) => { abonnes.add(f); return () => { abonnes.delete(f); }; }, () => etat);

/** Script de la version en ligne s'il diffère de la page affichée, sinon null. index.html est relu sans cache (clé distincte de la navigation). */
async function nouvelleVersionWeb(): Promise<string | null> {
  const res = await fetch("./index.html", { cache: "no-store" });
  if (!res.ok) throw new Error(`Site injoignable (HTTP ${res.status})`);
  const enLigne = scriptPrincipal(await res.text());
  const ici = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute("src") ?? null;
  return enLigne && ici && enLigne !== ici ? enLigne : null;
}

/** Cherche une mise à jour (un seul appel à la fois). */
export function verifierMaj(): Promise<void> {
  if (etat.statut === "installation") return Promise.resolve();
  return (enCours ??= (async () => {
    changer({ statut: "verification", erreurVerif: undefined });
    try {
      if (isDesktop) {
        const { check } = await import("@tauri-apps/plugin-updater");
        const trouve = await check();
        if (etat.statut === "installation") { void trouve?.close(); return; } // une installation a démarré entre-temps : elle a sa propre version
        void update?.close();
        update = trouve;
        changer(update
          ? { statut: "disponible", nouvelle: { version: update.version, notes: update.body ?? "" } }
          : { statut: "a-jour", nouvelle: undefined });
      } else {
        const dispo = await nouvelleVersionWeb();
        changer(dispo ? { statut: "disponible", nouvelle: { version: dispo, notes: "" } } : { statut: "a-jour", nouvelle: undefined }); // version = script en ligne : « Plus tard » ne vaut que pour ce déploiement
      }
    } catch (e) {
      // une mise à jour déjà trouvée reste proposée : seule la dernière vérification a échoué
      if (etat.statut !== "installation") changer({ statut: etat.nouvelle ? "disponible" : "erreur", erreurVerif: messageMaj(e) });
    } finally {
      changer({ verifieLe: Date.now() });
      enCours = null;
    }
  })());
}

/** .exe : télécharge, installe puis redémarre. Web : recharge la page (la nouvelle version vient du réseau). */
export async function installerMaj() {
  if (!isDesktop) { window.location.reload(); return; }
  const ancien = update;
  if (!ancien || etat.statut === "installation") return;
  changer({ statut: "installation", progres: 0, erreur: undefined });
  let total = 0, fait = 0;
  try {
    // relit latest.json : la version trouvée plus tôt a pu être remplacée (et son installeur retiré) depuis
    const { check } = await import("@tauri-apps/plugin-updater");
    const frais = await check();
    void ancien.close();
    update = frais;
    if (!frais) { changer({ statut: "a-jour", nouvelle: undefined, progres: null }); return; }
    if (frais.version !== ancien.version) { // une version plus récente est sortie : on la montre avant de l'installer
      changer({ statut: "disponible", nouvelle: { version: frais.version, notes: frais.body ?? "" }, progres: null });
      return;
    }
    await frais.downloadAndInstall((e) => {
      if (e.event === "Started") total = e.data.contentLength ?? 0;
      if (e.event === "Progress") {
        fait += e.data.chunkLength;
        changer({ progres: total ? Math.min(99, Math.round((fait / total) * 100)) : 50 });
      }
      if (e.event === "Finished") changer({ progres: 100 });
    });
    const { relaunch } = await import("@tauri-apps/plugin-process");
    await relaunch();
  } catch (e) {
    changer({ statut: "disponible", progres: null, erreur: messageMaj(e) });
  }
}

const PREMIERE_MS = 5_000;
const TOUTES_MS = 6 * 60 * 60 * 1000;
const AU_RETOUR_MS = 30 * 60 * 1000;

/**
 * Vérification automatique : au démarrage, toutes les 6 h, et au retour sur la fenêtre si la dernière date de plus de 30 min.
 * Le retour compte : l'appli reste ouverte des jours dans la barre système, et la relancer ne fait que réafficher la même instance.
 */
export function useVerificationAuto(actif: boolean) {
  useEffect(() => {
    if (!actif || import.meta.env.DEV) return;
    const siAncienne = () => { if (Date.now() - (etat.verifieLe ?? 0) > AU_RETOUR_MS) void verifierMaj(); };
    const premiere = window.setTimeout(() => void verifierMaj(), PREMIERE_MS);
    const id = window.setInterval(() => void verifierMaj(), TOUTES_MS);
    const visible = () => { if (document.visibilityState === "visible") siAncienne(); };
    window.addEventListener("focus", siAncienne);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.clearTimeout(premiere);
      window.clearInterval(id);
      window.removeEventListener("focus", siAncienne);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [actif]);
}

/** Version installée : numéro du .exe, ou date du déploiement web. */
export function useVersion(): string {
  const [v, setV] = useState(() => (isDesktop ? "…" : `Version web du ${dateDuBuild(__BUILD_ID__) ?? "développement"}`));
  useEffect(() => {
    if (!isDesktop) return;
    void import("@tauri-apps/api/app").then((a) => a.getVersion()).then((n) => setV(`Version ${n}`), () => setV("Version inconnue"));
  }, []);
  return v;
}
