// Totaux de la semaine partagés avec les amis (si on l'a activé). Pur, testé par check-hub.
import { addDays, key, lundi } from "../modules/productivity/taches.ts";

export const METRIQUES = [
  { id: "seances", label: "Séances de sport", unite: "séance" },
  { id: "etude_min", label: "Minutes d'étude", unite: "min" },
  { id: "taches", label: "Tâches faites", unite: "tâche" },
  { id: "habitudes", label: "Habitudes cochées", unite: "fois" },
] as const;
export type Metrique = (typeof METRIQUES)[number]["id"];
export type Stats = Record<Metrique, number>;

/** Semaine ISO d'un jour « AAAA-MM-JJ » : « 2026-W50 » (la semaine appartient à l'année de son jeudi). */
export function semaineIso(jour: string): string {
  const [a, m, j] = addDays(lundi(jour), 3).split("-").map(Number);
  // en UTC : un jour fait toujours 24 h (l'heure d'été décalait la division d'une semaine)
  const n = Math.floor((Date.UTC(a, m - 1, j) - Date.UTC(a, 0, 1)) / 86_400_000 / 7) + 1;
  return `${a}-W${String(n).padStart(2, "0")}`;
}

interface Donnees {
  seances: { day: string; endedAt?: number }[];
  pomodoros: { day: string; minutes: number }[];
  todos: { done: 0 | 1; doneAt?: number }[];
  habitudes: { day: string }[];
}

/** Totaux de la semaine (lundi -> dimanche) qui contient `jour`. Seulement des nombres : rien du détail ne sort. */
export function statsSemaine(d: Donnees, jour: string): Stats {
  const debut = lundi(jour), fin = addDays(debut, 6);
  const dedans = (j: string) => j >= debut && j <= fin;
  return {
    seances: d.seances.filter((s) => s.endedAt && dedans(s.day)).length,
    etude_min: Math.round(d.pomodoros.filter((p) => dedans(p.day)).reduce((t, p) => t + (Number(p.minutes) || 0), 0)),
    taches: d.todos.filter((t) => t.done && t.doneAt && dedans(key(new Date(t.doneAt)))).length,
    habitudes: d.habitudes.filter((h) => dedans(h.day)).length,
  };
}

/** Classement d'une métrique : du plus haut au plus bas, ex æquo au même rang. */
export function classement<P extends { stats: Partial<Stats> }>(gens: P[], m: Metrique): (P & { rang: number; valeur: number })[] {
  const tries = gens.map((p) => ({ ...p, valeur: Number(p.stats[m]) || 0 })).sort((a, b) => b.valeur - a.valeur);
  return tries.map((p) => ({ ...p, rang: tries.findIndex((x) => x.valeur === p.valeur) + 1 }));
}
