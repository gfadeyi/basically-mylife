// Outils d'étude : répétition espacée des fiches (boîtes de Leitner) et temps révisé par matière. Testé par scripts/check-ecole.ts.
import { addDays } from "./revisions.ts";

export interface Fiche { subject: string; q: string; a: string; box: number; due: string }
export interface Seance { subject: string; day: string; minutes: number }
export interface CoursNote { subject: string; title: string; body: string }

/** Jours avant de revoir une fiche selon sa boîte (1 à 5). */
export const LEITNER = [1, 2, 4, 8, 16];

/** Réponse au quiz : su -> boîte suivante (plafond 5), raté -> boîte 1 ; la date de révision suit la boîte. */
export function reviser(f: Pick<Fiche, "box">, su: boolean, today: string): Pick<Fiche, "box" | "due"> {
  const box = su ? Math.min(5, Math.max(1, f.box) + 1) : 1;
  return { box, due: addDays(today, LEITNER[box - 1]) };
}

/** Minutes révisées par matière depuis `from` (inclus), triées de la plus travaillée à la moins travaillée. */
export function tempsParMatiere(seances: Seance[], from: string): { subject: string; minutes: number }[] {
  const m = new Map<string, number>();
  for (const s of seances) if (s.day >= from) m.set(s.subject, (m.get(s.subject) ?? 0) + s.minutes);
  return [...m].map(([subject, minutes]) => ({ subject, minutes })).sort((a, b) => b.minutes - a.minutes);
}

export const fmtDuree = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, "0")}` : ""}`);
