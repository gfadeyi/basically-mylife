import { useSyncExternalStore } from "react";
import { save } from "../../core/db";
import { todayKey } from "../../core/platform";
import type { R } from "./data";
import { T, warmupSets, type Log, type LogExercise, type Session } from "./model";

/**
 * Séance en cours : gardée sur l'appareil (localStorage) tant qu'elle n'est pas terminée,
 * pour survivre à un rechargement ou à la mise en veille du téléphone. Enregistrée (et synchronisée) à la fin.
 */
const KEY = "sport.enCours";
const subs = new Set<() => void>();
let cache: { raw: string | null; log: Log | null } = { raw: null, log: null };

function read(): Log | null {
  const raw = localStorage.getItem(KEY);
  if (raw !== cache.raw) {
    let log: Log | null = null;
    try { log = raw ? (JSON.parse(raw) as Log) : null; } catch { log = null; }
    cache = { raw, log };
  }
  return cache.log;
}

/** État le plus récent (un champ qui perd le focus enregistre juste avant le clic suivant). */
export const getCurrent = read;

export function setCurrent(log: Log | null) {
  if (log) localStorage.setItem(KEY, JSON.stringify(log));
  else localStorage.removeItem(KEY);
  subs.forEach((f) => f());
}

export function useCurrent(): Log | null {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      const onStorage = (e: StorageEvent) => e.key === KEY && f();
      window.addEventListener("storage", onStorage);
      return () => { subs.delete(f); window.removeEventListener("storage", onStorage); };
    },
    read,
    () => null,
  );
}

/** Prépare le journal d'une séance prévue : séries de chauffe calculées puis séries de travail. */
export function startLog(s: R<Session>): Log {
  const exercises: LogExercise[] = s.exercises.map((e) => ({
    id: crypto.randomUUID(),
    planId: e.id,
    name: e.name,
    target: { sets: e.sets, reps: e.reps, load: e.load, rpe: e.rpe ?? 8 },
    sets: [
      ...(e.warmup && e.load ? warmupSets(e.load).map((w) => ({ load: w.load, reps: w.reps, done: false, warmup: true })) : []),
      ...Array.from({ length: e.sets }, () => ({ load: e.load, reps: Number(/\d+/.exec(e.reps)?.[0]) || undefined, done: false })),
    ],
  }));
  return { id: crypto.randomUUID(), day: todayKey(), programId: s.programId, sessionId: s.id, name: s.name, startedAt: Date.now(), exercises };
}

export const freeLog = (): Log => ({ id: crypto.randomUUID(), day: todayKey(), name: "Séance libre", startedAt: Date.now(), exercises: [] });

/** Termine : enregistre le journal et coche le jour dans la tuile « Semaine d'entraînement ». */
export async function finishLog(log: Log): Promise<R<Log>> {
  const saved = await save<Log>(T.logs, { ...log, endedAt: Date.now() });
  // id dérivé : terminer deux fois (double appui) réécrit les mêmes lignes au lieu d'en créer
  await save(T.workouts, { id: `${saved.id}-w`, day: log.day, label: log.name, at: Date.now(), logId: saved.id });
  setCurrent(null);
  return saved;
}
