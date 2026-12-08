// Préférences de l'utilisateur (prénom, thème, couleurs, disposition des tuiles), synchronisées comme le reste.
import { useLiveQuery } from "dexie-react-hooks";
import { db, save, table } from "./db";
import type { TileSize } from "./module";
export { arrange, deplacer, heureRappel, ordonner } from "./layout";

export const PREFS_TABLE = "hub_settings";

export type Theme = "sombre" | "clair" | "auto";
export interface Prefs {
  name?: string;
  theme: Theme;
  motion: boolean; // animations (désactivées aussi si le système demande moins de mouvement)
  accents: Record<string, string>; // module -> couleur choisie
  order: string[]; // tuiles « module.tuile » dans l'ordre choisi ; les nouvelles se placent après
  hidden: string[];
  sizes: Record<string, TileSize>;
  resume: string; // heure du résumé du jour (« 08:00 »), "" = désactivé
  accueil: boolean; // écran de bienvenue déjà vu
  modulesOff: string[]; // modules désactivés (les nouveaux modules sont donc actifs par défaut)
  partage: boolean; // totaux de la semaine visibles des amis (désactivé par défaut)
  densite: Densite;
  texte: TailleTexte;
  majAuto: boolean; // recherche automatique des mises à jour (démarrage, retour sur l'appli)
  heure: string; // heure des rappels du jour (« 08:00 ») ; "" = celle du résumé, sinon 8 h
  notifs: Rappel[]; // rappels actifs : échéances par défaut, relances et séance du jour sur demande
  modulesOrdre: string[]; // ordre des modules (navigation, accueil) ; les nouveaux se placent après
}
export type Densite = "confort" | "compact";
export type TailleTexte = "petit" | "normal" | "grand";
export type Rappel = "relances" | "echeances" | "seances";
export const PREFS_DEFAUT: Prefs = {
  theme: "sombre", motion: true, accents: {}, order: [], hidden: [], sizes: {}, resume: "", accueil: false, modulesOff: [], partage: false,
  densite: "confort", texte: "normal", majAuto: true, heure: "", notifs: ["echeances"], modulesOrdre: [],
};

/** Préférences remises par défaut, en gardant le prénom et l'accueil déjà vu (pas de nouvel écran de bienvenue). Pur. */
export const prefsReinitialisees = (p: Prefs): Partial<Prefs> => ({ ...PREFS_DEFAUT, name: p.name, accueil: p.accueil });

// Une ligne par réglage (« pref.theme », « pref.order »…) : la synchro garde la plus récente de chaque ligne,
// donc changer le thème sur un appareil n'efface pas le prénom ou la disposition choisis sur un autre.
type Row = { id: string; value: unknown; deleted?: number };
const KEYS = Object.keys(PREFS_DEFAUT).concat("name") as (keyof Prefs)[];
const CACHE = "bml:prefs";

function fromRows(rows: Row[]): Prefs {
  const p: Record<string, unknown> = { ...PREFS_DEFAUT };
  for (const r of rows) if (!r.deleted && r.id.startsWith("pref.")) p[r.id.slice(5)] = r.value;
  return p as unknown as Prefs;
}

/** Dernières préférences connues sur cet appareil : appliquées avant que la base réponde (pas d'éclair du thème par défaut). */
export function prefsEnCache(): Prefs {
  try { return { ...PREFS_DEFAUT, ...JSON.parse(localStorage.getItem(CACHE) ?? "{}") }; } catch { return PREFS_DEFAUT; }
}

export function usePrefs(): Prefs {
  const p = useLiveQuery(async () => fromRows(await table<Row>(PREFS_TABLE).toArray()), []);
  if (p) localStorage.setItem(CACHE, JSON.stringify(p));
  return p ?? prefsEnCache();
}

/** Modifie les préférences en relisant la version enregistrée ; seules les lignes réellement changées sont écrites. */
export const setPrefs = (update: (p: Prefs) => Partial<Prefs>) =>
  db.transaction("rw", PREFS_TABLE, async () => {
    const cur = fromRows(await table<Row>(PREFS_TABLE).toArray());
    const changes = update(cur);
    for (const k of KEYS) {
      if (!(k in changes) || JSON.stringify(changes[k]) === JSON.stringify(cur[k])) continue;
      await save<{ value: unknown }>(PREFS_TABLE, { id: `pref.${k}`, value: changes[k] ?? null });
    }
  });

/** Thème, animations, densité et taille du texte appliqués à la page (aussi au démarrage, depuis le cache). */
export function appliquerTheme(p: Pick<Prefs, "theme" | "motion"> & Partial<Pick<Prefs, "densite" | "texte">>) {
  const clair = p.theme === "clair" || (p.theme === "auto" && window.matchMedia("(prefers-color-scheme: light)").matches);
  document.documentElement.dataset.theme = clair ? "clair" : "sombre";
  document.documentElement.dataset.motion = p.motion ? "on" : "off";
  document.documentElement.dataset.densite = p.densite ?? "confort";
  document.documentElement.dataset.texte = p.texte ?? "normal";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", clair ? "#f3f4f7" : "#0a0b0f");
}

export const accentOf = (m: { id: string; accent: string }, p: Prefs) => p.accents[m.id] ?? m.accent;

export const ACCENTS = [
  { id: "var(--color-lime)", label: "Citron" },
  { id: "var(--color-sky)", label: "Ciel" },
  { id: "var(--color-violet)", label: "Violet" },
  { id: "var(--color-coral)", label: "Corail" },
  { id: "var(--color-amber)", label: "Ambre" },
  { id: "var(--color-mint)", label: "Menthe" },
];
