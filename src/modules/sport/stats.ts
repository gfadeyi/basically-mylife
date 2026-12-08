/** Statistiques Sport (fonctions pures, testées par scripts/check-sport.ts). */
import { bestE1rm, findExercise, mondayOf, norm, shiftDay, type Exercise, type Log, type Muscle } from "./model.ts";

/** Séries de travail par muscle sur [from, to] ; un muscle secondaire compte pour une demi-série. */
export function muscleSets(logs: Log[], from: string, to: string, extra: Exercise[] = []): Map<Muscle, number> {
  const out = new Map<Muscle, number>();
  const add = (m: Muscle, n: number) => out.set(m, (out.get(m) ?? 0) + n);
  for (const l of logs) {
    if (l.day < from || l.day > to) continue;
    for (const ex of l.exercises) {
      const n = ex.sets.filter((s) => s.done && !s.warmup).length;
      if (!n) continue;
      const info = findExercise(ex.name, extra);
      if (!info) continue;
      add(info.muscle, n);
      for (const m of info.secondary ?? []) add(m, n / 2);
    }
  }
  return out;
}

export interface Point { day: string; value: number }

/** Meilleur 1RM estimé par séance pour un exercice, du plus ancien au plus récent. */
export function e1rmSeries(logs: Log[], name: string): Point[] {
  const n = norm(name);
  return logs
    .flatMap((l) => l.exercises.filter((e) => norm(e.name) === n).map((e) => ({ day: l.day, value: Math.round(bestE1rm(e) * 10) / 10 })))
    .filter((p) => p.value > 0)
    .sort((a, b) => a.day.localeCompare(b.day));
}

export interface Best { name: string; value: number; day: string; beaten: boolean } // beaten : bat une valeur précédente

/** Record (meilleur 1RM estimé) de chaque exercice déjà fait. */
export function records(logs: Log[]): Best[] {
  const best = new Map<string, Best>();
  for (const l of [...logs].sort((a, b) => a.day.localeCompare(b.day) || a.startedAt - b.startedAt)) {
    for (const ex of l.exercises) {
      const v = Math.round(bestE1rm(ex) * 10) / 10;
      const k = norm(ex.name);
      const prev = best.get(k);
      if (v > 0 && v > (prev?.value ?? 0)) best.set(k, { name: ex.name, value: v, day: l.day, beaten: !!prev });
    }
  }
  return [...best.values()].sort((a, b) => b.day.localeCompare(a.day) || b.value - a.value);
}

/** Semaines consécutives (jusqu'à celle d'aujourd'hui, ou la précédente si rien encore cette semaine) avec au moins une séance. */
export function weekStreak(days: string[], today: string): number {
  const weeks = new Set(days.map(mondayOf));
  let w = mondayOf(today);
  if (!weeks.has(w)) w = shiftDay(w, -7);
  let n = 0;
  while (weeks.has(w)) {
    n++;
    w = shiftDay(w, -7);
  }
  return n;
}

