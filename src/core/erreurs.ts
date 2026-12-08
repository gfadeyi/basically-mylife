// Journal local des erreurs : gardé sur cet appareil (localStorage), jamais envoyé nulle part.
// Sert à comprendre un plantage : la page Données l'affiche, on peut le copier pour le signaler.

const CLE = "bml:erreurs";
const MAX = 30;

export interface EntreeErreur { at: number; zone: string; message: string; pile?: string; route: string }

const valide = (e: unknown): e is EntreeErreur => {
  const x = e as EntreeErreur | null;
  return !!x && typeof x === "object" && Number.isFinite(x.at) && typeof x.message === "string" && typeof x.zone === "string" && typeof x.route === "string";
};

/** Entrées lisibles seulement : une entrée abîmée (édition à la main, ancien format) est ignorée. */
export function lireJournal(): EntreeErreur[] {
  try { const v: unknown = JSON.parse(localStorage.getItem(CLE) ?? "[]"); return Array.isArray(v) ? v.filter(valide) : []; } catch { return []; }
}

/** N'importe quelle valeur levée -> Error lisible (objets circulaires, `throw undefined`, objets avec message). */
export function enErreur(e: unknown): Error {
  if (e instanceof Error) return e;
  if (typeof e === "string") return new Error(e);
  if (e && typeof e === "object" && typeof (e as { message?: unknown }).message === "string") return new Error((e as { message: string }).message);
  let t: string | undefined;
  try { t = JSON.stringify(e); } catch { /* circulaire, BigInt */ }
  return new Error(t && t !== "{}" ? t : String(e));
}

// Messages du navigateur sans conséquence, qui rempliraient le journal et pousseraient dehors les vrais plantages.
const BRUIT = [/^ResizeObserver loop/, /^Script error\.?$/];
export function viderJournal() { try { localStorage.removeItem(CLE); } catch { /* rien */ } }

/** Ajoute une erreur (la plus récente en tête, 30 au plus). Ne lève jamais : un journal plein ne doit rien casser. */
export function journaliser(e: unknown, zone: string, pileComposants = ""): void {
  try {
    const err = enErreur(e);
    if (BRUIT.some((r) => r.test(err.message))) return;
    // l'adresse sans paramètres (#/module/onglet) : assez pour situer, rien de personnel
    const route = location.hash.split("?")[0].slice(0, 80) || "#/";
    const entree: EntreeErreur = { at: Date.now(), zone, message: err.message.slice(0, 300), pile: `${err.stack ?? ""}${pileComposants}`.slice(0, 1500), route };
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
