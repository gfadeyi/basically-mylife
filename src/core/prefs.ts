// Préférences de l'utilisateur (prénom, thème, couleurs, disposition des tuiles), synchronisées comme le reste.
import { useLiveQuery } from "dexie-react-hooks";
import { db, save, table } from "./db";
import type { TileSize } from "./module";
export { arrange, deplacer } from "./layout";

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
}
export const PREFS_DEFAUT: Prefs = { theme: "sombre", motion: true, accents: {}, order: [], hidden: [], sizes: {} };

const ID = "prefs";
const lire = (r?: Partial<Prefs> & { deleted?: number }): Prefs => ({ ...PREFS_DEFAUT, ...(r && !r.deleted ? r : {}) });

export function usePrefs(): Prefs {
  return useLiveQuery(async () => lire(await table<Prefs>(PREFS_TABLE).get(ID)), []) ?? PREFS_DEFAUT;
}

/** Modifie les préférences en relisant la version enregistrée (deux réglages rapides ne s'écrasent pas). */
export const setPrefs = (update: (p: Prefs) => Partial<Prefs>) =>
  db.transaction("rw", PREFS_TABLE, async () => {
    const cur = lire(await table<Prefs>(PREFS_TABLE).get(ID));
    const { name, theme, motion, accents, order, hidden, sizes } = { ...cur, ...update(cur) };
    await save<Prefs & { id: string }>(PREFS_TABLE, { id: ID, name, theme, motion, accents, order, hidden, sizes });
  });

export const accentOf = (m: { id: string; accent: string }, p: Prefs) => p.accents[m.id] ?? m.accent;

export const ACCENTS = [
  { id: "var(--color-lime)", label: "Citron" },
  { id: "var(--color-sky)", label: "Ciel" },
  { id: "var(--color-violet)", label: "Violet" },
  { id: "var(--color-coral)", label: "Corail" },
  { id: "var(--color-amber)", label: "Ambre" },
  { id: "var(--color-mint)", label: "Menthe" },
];
