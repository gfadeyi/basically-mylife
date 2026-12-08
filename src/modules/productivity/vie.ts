// Habitudes, objectifs de l'année, journal : calculs purs, testés par scripts/check-productivite.ts.
import { addDays } from "./taches.ts";

const jour = (k: string) => new Date(`${k}T12:00:00`).getDay();
/** Le jour est-il prévu pour l'habitude ? `days` vide = tous les jours. */
export const prevu = (k: string, days: number[]) => !days.length || days.includes(jour(k));

/**
 * Série en cours : jours prévus cochés d'affilée en remontant depuis aujourd'hui.
 * Aujourd'hui pas encore coché ne casse pas la série (la journée n'est pas finie).
 */
export function serie(faits: Set<string>, today: string, days: number[], depuis?: string): number {
  let n = 0;
  for (let k = today, i = 0; i < 3660; k = addDays(k, -1), i++) {
    if (depuis && k < depuis) break;
    if (!prevu(k, days)) continue;
    if (faits.has(k)) n++;
    else if (k !== today) break;
  }
  return n;
}

/** Meilleure série jamais faite. */
export function meilleureSerie(faits: Set<string>, days: number[]): number {
  const tri = [...faits].filter((k) => prevu(k, days)).sort();
  let best = 0, cur = 0, prev = "";
  for (const k of tri) {
    let suivantPrevu = prev ? addDays(prev, 1) : k;
    while (prev && !prevu(suivantPrevu, days)) suivantPrevu = addDays(suivantPrevu, 1);
    cur = prev && suivantPrevu === k ? cur + 1 : 1;
    best = Math.max(best, cur);
    prev = k;
  }
  return best;
}

/** Taux de réussite sur les `n` derniers jours prévus (aujourd'hui compris seulement s'il est coché) ; null si aucun jour ne compte encore. */
export function taux(faits: Set<string>, today: string, days: number[], n = 30, depuis?: string): number | null {
  let prevus = 0, ok = 0;
  for (let k = today, i = 0; i < n; k = addDays(k, -1), i++) {
    if (depuis && k < depuis) break;
    if (!prevu(k, days) || (k === today && !faits.has(k))) continue;
    prevus++;
    if (faits.has(k)) ok++;
  }
  return prevus ? Math.round((ok / prevus) * 100) : null;
}

export interface ObjectifAn { year: number; title: string; target?: number; progress?: number; unit?: string; steps?: { id?: string; text: string; done: boolean }[] }

/** Avancement 0..1 : chiffré (progress/target) sinon par étapes cochées. */
export function avancement(o: ObjectifAn): number {
  if (o.target && o.target > 0) return Math.min(1, Math.max(0, (o.progress ?? 0) / o.target));
  const s = o.steps ?? [];
  return s.length ? s.filter((x) => x.done).length / s.length : 0;
}

/** Part de l'année écoulée (0..1) au jour donné, pour dire « en avance » ou « en retard ». */
export function partAnnee(year: number, today: string): number {
  const debut = new Date(year, 0, 1).getTime(), fin = new Date(year + 1, 0, 1).getTime();
  const t = new Date(`${today}T12:00:00`).getTime();
  return Math.min(1, Math.max(0, (t - debut) / (fin - debut)));
}

/** Rythme : « en avance », « dans les temps » ou « en retard » (marge de 5 points). */
export function rythme(o: ObjectifAn, today: string): "avance" | "temps" | "retard" | "fait" {
  const a = avancement(o);
  if (a >= 1) return "fait";
  const d = a - partAnnee(o.year, today);
  return d > 0.05 ? "avance" : d < -0.05 ? "retard" : "temps";
}

export const HUMEURS = [
  { v: 1, e: "😞", l: "Très mauvaise" },
  { v: 2, e: "🙁", l: "Mauvaise" },
  { v: 3, e: "😐", l: "Moyenne" },
  { v: 4, e: "🙂", l: "Bonne" },
  { v: 5, e: "😄", l: "Très bonne" },
] as const;
