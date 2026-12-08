// Journal local des erreurs : gardé sur cet appareil (localStorage), jamais envoyé nulle part.
// Sert à comprendre un plantage : la page Données l'affiche, on peut le copier pour le signaler.

const CLE = "bml:erreurs";
const MAX = 30;

export interface EntreeErreur { at: number; zone: string; message: string; pile?: string; route: string }

export function lireJournal(): EntreeErreur[] {
  try { const v = JSON.parse(localStorage.getItem(CLE) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
export function viderJournal() { try { localStorage.removeItem(CLE); } catch { /* rien */ } }

/** Ajoute une erreur (la plus récente en tête, 30 au plus). Ne lève jamais : un journal plein ne doit rien casser. */
export function journaliser(e: unknown, zone: string): void {
  try {
    const err = e instanceof Error ? e : new Error(typeof e === "string" ? e : JSON.stringify(e) ?? String(e));
    // l'adresse sans paramètres (#/module/onglet) : assez pour situer, rien de personnel
    const route = location.hash.split("?")[0].slice(0, 80) || "#/";
    const entree: EntreeErreur = { at: Date.now(), zone, message: err.message.slice(0, 300), pile: err.stack?.slice(0, 1500), route };
    const avant = lireJournal();
    if (avant[0] && avant[0].message === entree.message && entree.at - avant[0].at < 2000) return; // même erreur en rafale
    localStorage.setItem(CLE, JSON.stringify([entree, ...avant].slice(0, MAX)));
    window.dispatchEvent(new Event("bml:erreur"));
  } catch { /* stockage indisponible */ }
}

/** Erreurs hors des écrans (code asynchrone, promesses oubliées) : journalisées aussi. */
export function capterErreursGlobales(): void {
  window.addEventListener("error", (ev) => journaliser(ev.error ?? ev.message, "global"));
  window.addEventListener("unhandledrejection", (ev) => journaliser(ev.reason, "promesse"));
}

/** Texte à copier pour signaler un problème. */
export const texteJournal = (j: EntreeErreur[], version: string) =>
  [`Basically myLife ${version} · ${navigator.userAgent}`, ...j.map((e) => `\n[${new Date(e.at).toISOString()}] ${e.zone} ${e.route}\n${e.message}\n${e.pile ?? ""}`)].join("\n");
