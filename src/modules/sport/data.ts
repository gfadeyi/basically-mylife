import { useLiveQuery } from "dexie-react-hooks";
import { alive, patch, remove, save, getVivant, type Rec } from "../../core/db";
import { todayKey } from "../../core/platform";
import type { DraftProgram } from "./importer";
import { T, type Exercise, type Log, type PlanExercise, type Program, type Session } from "./model";

export type R<X> = Rec<X>;

export const usePrograms = () =>
  useLiveQuery(async () => (await alive<Program>(T.programs).toArray()).sort((a, b) => b.active - a.active || a.name.localeCompare(b.name)), []);

export const useActiveProgram = () =>
  useLiveQuery(async () => (await alive<Program>(T.programs).filter((p) => p.active === 1).toArray())[0] ?? null, []);

export const useSessions = (programId?: string) =>
  useLiveQuery(
    async () =>
      programId
        ? (await alive<Session>(T.sessions).filter((s) => s.programId === programId).toArray()).sort((a, b) => a.weekday - b.weekday || a.order - b.order)
        : [],
    [programId],
  );

export const useLogs = (limit = 500) =>
  useLiveQuery(async () => (await alive<Log>(T.logs).toArray()).sort((a, b) => b.day.localeCompare(a.day) || b.startedAt - a.startedAt).slice(0, limit), [limit]);

export const useCustomExercises = () => useLiveQuery(() => alive<Exercise>(T.exercises).toArray(), []);

export const newId = () => crypto.randomUUID();

/** Rend `id` actif et désactive les autres programmes (un seul actif à la fois). */
export async function activate(id: string) {
  const all = await alive<Program>(T.programs).toArray();
  for (const p of all) {
    // le rappel de deload compte les semaines depuis l'activation
    if (p.id === id && p.active !== 1) await patch<Program>(T.programs, p.id, { active: 1, archived: false, startedOn: todayKey() });
    else if (p.id !== id && p.active === 1) await patch<Program>(T.programs, p.id, { active: 0 });
  }
}

/** Enregistre un programme importé (ou un modèle) et le rend actif. */
export async function createProgram(d: DraftProgram, makeActive = true): Promise<string> {
  const p = await save<Program>(T.programs, { name: d.name, active: 0 });
  for (const [i, s] of d.sessions.entries()) {
    await save<Session>(T.sessions, {
      programId: p.id,
      name: s.name,
      weekday: s.weekday,
      order: i,
      exercises: s.exercises.map((e) => ({ ...e, id: newId() })),
    });
  }
  if (makeActive) await activate(p.id);
  return p.id;
}

export async function duplicateProgram(id: string) {
  const p = await getVivant<Program>(T.programs, id);
  if (!p) return;
  const sessions = await alive<Session>(T.sessions).filter((s) => s.programId === id).toArray();
  await createProgram(
    { name: `${p.name} (copie)`, sessions: sessions.map((s) => ({ name: s.name, weekday: s.weekday, exercises: s.exercises })) },
    false,
  );
}

export const setExercises = (s: R<Session>, exercises: PlanExercise[]) => patch<Session>(T.sessions, s.id, { exercises });

/** Dernière séance faite contenant cet exercice (pour afficher la charge précédente). */
export function lastFor(logs: R<Log>[] | undefined, name: string, before?: number) {
  const n = name.toLowerCase();
  for (const l of logs ?? []) {
    if (before && l.startedAt >= before) continue;
    const ex = l.exercises.find((e) => e.name.toLowerCase() === n && e.sets.some((s) => s.done && !s.warmup));
    if (ex) return { log: l, ex };
  }
  return null;
}

/** Supprime une séance de l'historique et sa coche dans « Semaine d'entraînement ». */
export async function deleteLog(id: string) {
  for (const w of await alive<{ logId?: string }>(T.workouts).filter((x) => x.logId === id).toArray()) await remove(T.workouts, w.id);
  await remove(T.logs, id);
}

/** Supprime un programme et ses séances (suppression logique : synchronisée). */
export async function deleteProgram(id: string) {
  for (const s of await alive<Session>(T.sessions).filter((x) => x.programId === id).toArray()) await remove(T.sessions, s.id);
  await remove(T.programs, id);
}
