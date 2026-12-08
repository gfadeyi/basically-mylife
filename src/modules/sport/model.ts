/**
 * Modèle Sport : programmes, séances prévues, exercices, journal des séances faites.
 * Fonctions pures uniquement (testées par scripts/check-sport.ts) : pas de Dexie ni de React ici.
 */

export const TABLES = {
  sport_programs: "active",
  sport_sessions: "programId, weekday",
  sport_exercises: "name",
  sport_logs: "day",
  sport_body: "day",
  sport_food: "day",
  sport_cardio: "day",
  sport_goals: "",
  sport_settings: "",
} as const;

export const T = {
  programs: "sport_programs",
  sessions: "sport_sessions",
  exercises: "sport_exercises",
  logs: "sport_logs",
  body: "sport_body",
  food: "sport_food",
  cardio: "sport_cardio",
  goals: "sport_goals",
  settings: "sport_settings",
  workouts: "sport_workouts", // tuile « Semaine d'entraînement » : une ligne par séance faite
} as const;

export type Muscle =
  | "pectoraux" | "dos" | "épaules" | "biceps" | "triceps" | "avant-bras"
  | "abdos" | "quadriceps" | "ischios" | "fessiers" | "mollets" | "lombaires" | "cardio";
export const MUSCLES: Muscle[] = [
  "pectoraux", "dos", "épaules", "biceps", "triceps", "avant-bras",
  "abdos", "quadriceps", "ischios", "fessiers", "mollets", "lombaires",
];

export interface Exercise {
  name: string;
  muscle: Muscle;
  secondary?: Muscle[];
  equipment: string;
  cues?: string;
  custom?: boolean;
}

/** Bloc d'exercices enchaînés : superset/circuit partagent une même lettre de groupe. */
export type BlockKind = "normal" | "superset" | "circuit" | "dropset";
export const KIND_LABEL: Record<BlockKind, string> = {
  normal: "Classique",
  superset: "Superset",
  circuit: "Circuit",
  dropset: "Dropset",
};

export interface PlanExercise {
  id: string;
  name: string;
  sets: number;
  reps: string; // "8", "8-10", "30 s"
  load?: number; // kg
  rest?: number; // secondes
  kind?: BlockKind;
  group?: string; // "A" : même lettre = enchaînés
  warmup?: boolean; // montée en charge calculée avant les séries de travail
  rpe?: number; // RPE visé (8 par défaut)
  notes?: string;
}

export interface Program {
  name: string;
  active: 0 | 1;
  archived?: boolean;
  notes?: string;
  startedOn?: string; // AAAA-MM-JJ, sert au rappel de deload
}

export interface Session {
  programId: string;
  name: string;
  weekday: number; // 0 = lundi … 6 = dimanche
  order: number;
  exercises: PlanExercise[];
}

export type Feeling = "facile" | "ok" | "dur" | "echec";
export const FEELING_RPE: Record<Feeling, number> = { facile: 6, ok: 7.5, dur: 9, echec: 10 };
export const FEELING_LABEL: Record<Feeling, string> = { facile: "Facile", ok: "OK", dur: "Dur", echec: "Échec" };

export interface LogSet {
  load?: number;
  reps?: number;
  done: boolean;
  warmup?: boolean;
  feeling?: Feeling;
  rpe?: number; // saisi à la main : prime sur le ressenti
  note?: string;
}

export interface LogExercise {
  id?: string; // clé stable pendant la séance
  planId?: string;
  name: string;
  target?: { sets: number; reps: string; load?: number; rpe?: number };
  sets: LogSet[];
}

export interface Log {
  id?: string; // posé au démarrage : terminer deux fois réécrit le même enregistrement
  day: string; // AAAA-MM-JJ
  programId?: string;
  sessionId?: string;
  name: string;
  startedAt: number;
  endedAt?: number;
  exercises: LogExercise[];
  notes?: string;
  sleep?: number; // heures la nuit d'avant
}

export const WEEKDAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
export const weekdayOf = (d = new Date()) => (d.getDay() + 6) % 7;

/** Rappel de la séance prévue ce jour-là (AAAA-MM-JJ) dans le programme donné ; null si repos. */
export function ligneSeance(sessions: Session[], programId: string | undefined, jour: string): string | null {
  const wd = weekdayOf(new Date(`${jour}T12:00:00`));
  const s = sessions.filter((x) => x.programId === programId && x.weekday === wd).sort((a, b) => a.order - b.order);
  return programId && s.length ? `Séance du jour : ${s.map((x) => x.name).join(", ")}` : null;
}

// ---------- Bibliothèque ----------

const ex = (name: string, muscle: Muscle, equipment: string, cues = "", secondary: Muscle[] = []): Exercise => ({
  name, muscle, equipment, cues, secondary,
});

export const LIBRARY: Exercise[] = [
  ex("Développé couché", "pectoraux", "Barre", "Omoplates serrées, pieds ancrés, barre au bas des pecs.", ["triceps", "épaules"]),
  ex("Développé incliné haltères", "pectoraux", "Haltères", "Banc à 30°, coudes à 45°.", ["épaules", "triceps"]),
  ex("Écarté poulie", "pectoraux", "Poulie", "Bras légèrement fléchis, serrer en fin de mouvement."),
  ex("Pompes", "pectoraux", "Poids du corps", "Corps gainé, poitrine au sol.", ["triceps"]),
  ex("Dips", "pectoraux", "Poids du corps", "Buste penché pour les pecs, droit pour les triceps.", ["triceps"]),
  ex("Tractions", "dos", "Poids du corps", "Menton au-dessus de la barre, descente contrôlée.", ["biceps"]),
  ex("Tirage vertical", "dos", "Poulie", "Tirer vers le haut des pecs, coudes vers le bas.", ["biceps"]),
  ex("Rowing barre", "dos", "Barre", "Dos plat, tirer vers le nombril.", ["biceps", "lombaires"]),
  ex("Rowing haltère", "dos", "Haltères", "Un genou sur le banc, coude le long du corps.", ["biceps"]),
  ex("Tirage horizontal", "dos", "Poulie", "Poitrine sortie, omoplates serrées en fin.", ["biceps"]),
  ex("Soulevé de terre", "lombaires", "Barre", "Barre contre les tibias, dos neutre, pousser le sol.", ["ischios", "fessiers", "dos"]),
  ex("Développé militaire", "épaules", "Barre", "Gainage fort, tête qui passe sous la barre.", ["triceps"]),
  ex("Développé haltères assis", "épaules", "Haltères", "Dos contre le banc, coudes sous les poignets.", ["triceps"]),
  ex("Élévations latérales", "épaules", "Haltères", "Monter jusqu'à l'horizontale, petit doigt légèrement haut."),
  ex("Face pull", "épaules", "Poulie", "Tirer vers le visage, rotation externe en fin.", ["dos"]),
  ex("Curl barre", "biceps", "Barre", "Coudes fixes, pas d'élan."),
  ex("Curl haltères incliné", "biceps", "Haltères", "Banc à 45°, bras tendus en bas."),
  ex("Curl marteau", "biceps", "Haltères", "Prise neutre.", ["avant-bras"]),
  ex("Extension triceps poulie", "triceps", "Poulie", "Coudes collés, extension complète."),
  ex("Barre au front", "triceps", "Barre", "Descendre derrière la tête, coudes fixes."),
  ex("Squat", "quadriceps", "Barre", "Genoux dans l'axe des pieds, descendre sous la parallèle.", ["fessiers", "lombaires"]),
  ex("Presse à cuisses", "quadriceps", "Machine", "Bas du dos collé au dossier.", ["fessiers"]),
  ex("Fentes bulgares", "quadriceps", "Haltères", "Pied arrière sur le banc, buste droit.", ["fessiers"]),
  ex("Leg extension", "quadriceps", "Machine", "Contraction d'une seconde en haut."),
  ex("Soulevé de terre roumain", "ischios", "Barre", "Hanches vers l'arrière, jambes presque tendues.", ["fessiers", "lombaires"]),
  ex("Leg curl", "ischios", "Machine", "Descente lente."),
  ex("Hip thrust", "fessiers", "Barre", "Menton rentré, bassin en rétroversion en haut.", ["ischios"]),
  ex("Mollets debout", "mollets", "Machine", "Amplitude complète, pause en bas."),
  ex("Gainage", "abdos", "Poids du corps", "Bassin neutre, souffle régulier."),
  ex("Relevés de jambes", "abdos", "Poids du corps", "Enrouler le bassin, pas d'élan."),
  ex("Crunch poulie", "abdos", "Poulie", "Enrouler la colonne, hanches fixes."),
  ex("Farmer walk", "avant-bras", "Haltères", "Épaules basses, pas courts.", ["abdos"]),
];

export const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

/** Exercice de la bibliothèque (ou perso) qui correspond à un nom tapé librement. */
export function findExercise(name: string, extra: Exercise[] = []): Exercise | undefined {
  const n = norm(name);
  const all = [...extra, ...LIBRARY];
  return all.find((e) => norm(e.name) === n) ?? all.find((e) => n.includes(norm(e.name)) || norm(e.name).includes(n));
}

// ---------- 1RM et charges ----------

/** % du 1RM selon reps (1..12) et RPE (6..10), table RPE classique. */
const RPE_TABLE: Record<number, number[]> = {
  // reps: [RPE10, RPE9, RPE8, RPE7, RPE6]
  1: [100, 95.5, 92.2, 89.2, 86.3],
  2: [95.5, 92.2, 89.2, 86.3, 83.7],
  3: [92.2, 89.2, 86.3, 83.7, 81.1],
  4: [89.2, 86.3, 83.7, 81.1, 78.6],
  5: [86.3, 83.7, 81.1, 78.6, 76.2],
  6: [83.7, 81.1, 78.6, 76.2, 73.9],
  7: [81.1, 78.6, 76.2, 73.9, 71.7],
  8: [78.6, 76.2, 73.9, 71.7, 69.4],
  9: [76.2, 73.9, 71.7, 69.4, 67.2],
  10: [73.9, 71.7, 69.4, 67.2, 65.0],
  11: [71.7, 69.4, 67.2, 65.0, 62.9],
  12: [69.4, 67.2, 65.0, 62.9, 60.8],
};

/** Fraction du 1RM pour des reps et un RPE donnés (interpolation des demi-RPE). */
export function pct1rm(reps: number, rpe = 8): number {
  const r = Math.min(12, Math.max(1, Math.round(reps)));
  const e = Math.min(10, Math.max(6, rpe));
  const row = RPE_TABLE[r];
  const i = 10 - e; // 0 = RPE10
  const lo = Math.floor(i), hi = Math.ceil(i);
  return (row[lo] + (row[hi] - row[lo]) * (i - lo)) / 100;
}

/** 1RM estimé : table RPE, contrôlée par Epley (reps + reps en réserve) ; la plus basse si écart > 3 %. */
export function e1rm(load: number, reps: number, rpe = 10): number {
  if (!load || !reps) return 0;
  const table = load / pct1rm(reps, rpe);
  const epley = load * (1 + (reps + (10 - Math.min(10, rpe))) / 30);
  return Math.abs(table - epley) / table > 0.03 ? Math.min(table, epley) : table;
}

export const roundTo = (kg: number, step = 2.5) => Math.floor(kg / step + 1e-9) * step;

/** Charge de travail pour viser `reps` à `rpe`, arrondie au 2,5 kg inférieur. */
export const workLoad = (oneRm: number, reps: number, rpe = 8) => roundTo(oneRm * pct1rm(reps, rpe));

export const setRpe = (s: LogSet) => s.rpe ?? (s.feeling ? FEELING_RPE[s.feeling] : undefined);

/** Premier nombre des reps visées ("8-10" -> 8). */
export const repsTarget = (reps: string) => Number(/\d+/.exec(reps)?.[0] ?? 0);

/** Montée en charge avant les séries de travail (barre, 40/60/75 %, 90 % si lourd), au 5 kg. */
export function warmupSets(work: number, oneRm?: number): { load: number; reps: number }[] {
  if (!work || work < 30) return [];
  const steps = [{ load: 20, reps: 10 }, { load: work * 0.4, reps: 8 }, { load: work * 0.6, reps: 5 }, { load: work * 0.75, reps: 3 }];
  if (oneRm && work > oneRm * 0.85) steps.push({ load: work * 0.9, reps: 1 });
  const out: { load: number; reps: number }[] = [];
  for (const s of steps) {
    const load = Math.max(20, Math.round(s.load / 5) * 5);
    if (load < work && !out.some((o) => o.load === load)) out.push({ load, reps: s.reps });
  }
  return out;
}

const BIG_LIFTS = ["developpe couche", "squat", "souleve de terre"];

/**
 * Charge de la prochaine séance pour le même exercice, d'après l'écart entre RPE réel et visé.
 * -2 ou moins : +5 kg (gros mouvements) / +2,5 ; -1 ou dans la cible : +2,5 ; +1 : garder ; +2 ou échec : -5 %.
 */
export function nextLoad(ex: LogExercise): { load?: number; reason: string } {
  const done = ex.sets.filter((s) => s.done && !s.warmup);
  if (!done.length) return { load: ex.target?.load, reason: "Pas de série faite : charge inchangée." };
  const work = done.filter((s) => s.load);
  if (!work.length) return { load: undefined, reason: "Poids du corps : ajoute une rep par série quand c'est facile." };
  const load = Math.max(...work.map((s) => s.load!));
  const top = work.filter((s) => s.load === load);
  const rpes = top.map(setRpe).filter((r): r is number => r != null);
  const failed = top.some((s) => s.feeling === "echec") || top.some((s) => (s.reps ?? 0) < repsTarget(ex.target?.reps ?? "0"));
  if (!rpes.length && !failed) return { load, reason: "Pas de ressenti noté : charge inchangée." };
  const real = rpes.length ? Math.max(...rpes) : 10;
  const gap = real - (ex.target?.rpe ?? 8);
  const big = BIG_LIFTS.some((b) => norm(ex.name).includes(b));
  // −5 % au 2,5 kg le plus proche, mais toujours en dessous (petites charges : pas d'au moins 0,5 kg)
  if (failed || gap >= 2) return { load: Math.max(0, Math.min(Math.round((load * 0.95) / 2.5) * 2.5, load - (load >= 20 ? 2.5 : 0.5))), reason: "Trop dur ou reps manquées : −5 %." };
  if (gap >= 1) return { load, reason: "Un peu dur : on garde la charge." };
  if (gap <= -2) return { load: load + (big ? 5 : 2.5), reason: `Facile : +${big ? 5 : 2.5} kg.` };
  return { load: load + 2.5, reason: "Dans la cible : +2,5 kg." };
}

/** Meilleur 1RM estimé d'un exercice dans une séance. */
export function bestE1rm(ex: LogExercise): number {
  return Math.max(0, ...ex.sets.filter((s) => s.done && !s.warmup).map((s) => e1rm(s.load ?? 0, s.reps ?? 0, setRpe(s) ?? 10)));
}

/** Tonnage (charge × reps) des séries de travail. */
export const volume = (ex: LogExercise) =>
  ex.sets.filter((s) => s.done && !s.warmup).reduce((t, s) => t + (s.load ?? 0) * (s.reps ?? 0), 0);

// ---------- Deload ----------

export interface DeloadAdvice {
  signals: string[];
  level: "ok" | "alleger" | "deload";
  message: string;
}

/**
 * Signaux de fatigue sur les séances récentes (plus récente en premier) :
 * perf en baisse 2 séances de suite sur un mouvement, RPE en hausse de 1,5 pour la même charge,
 * nuits < 6 h, et deload planifié toutes les 6 semaines.
 */
export function deloadAdvice(logs: Log[], today: string, programStart?: string): DeloadAdvice {
  const signals: string[] = [];
  const byEx = new Map<string, { e: number; load: number; rpe?: number }[]>();
  for (const l of logs) {
    for (const ex of l.exercises) {
      const e = bestE1rm(ex);
      if (!e) continue;
      const top = ex.sets.filter((s) => s.done && !s.warmup && s.load).sort((a, b) => (b.load ?? 0) - (a.load ?? 0))[0];
      const k = norm(ex.name);
      byEx.set(k, [...(byEx.get(k) ?? []), { e, load: top?.load ?? 0, rpe: top ? setRpe(top) : undefined }]);
    }
  }
  for (const [name, h] of byEx) {
    if (h.length >= 3 && h[0].e < h[1].e && h[1].e < h[2].e) signals.push(`Perf en baisse 2 séances de suite (${name}).`);
    if (h.length >= 2 && h[0].load === h[1].load && h[0].rpe != null && h[1].rpe != null && h[0].rpe - h[1].rpe >= 1.5)
      signals.push(`Même charge mais nettement plus dur (${name}).`);
  }
  const weekAgo = shiftDay(today, -7);
  const shortNights = logs.filter((l) => l.day > weekAgo && l.sleep != null && l.sleep < 6).length;
  if (shortNights >= 2) signals.push(`${shortNights} nuits de moins de 6 h cette semaine.`);
  const weeks = programStart ? Math.floor(daysBetween(programStart, today) / 7) : 0;
  const planned = weeks >= 6 && weeks % 6 === 0;
  const level = signals.length >= 3 || planned ? "deload" : signals.length >= 2 ? "alleger" : "ok";
  const message =
    level === "deload"
      ? `Semaine de deload conseillée${planned ? ` (semaine ${weeks + 1} du programme)` : ""} : moitié des séries, charges à ~90 %, ressenti « facile » maximum.`
      : level === "alleger"
        ? "Fatigue qui monte : retire une série par exercice à la prochaine séance."
        : "Pas de signe de fatigue.";
  return { signals: [...new Set(signals)], level, message };
}

// ---------- Dates ----------

export function parseDay(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}
export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export function shiftDay(key: string, n: number) {
  const d = parseDay(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}
export const daysBetween = (a: string, b: string) => Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86_400_000);
export const mondayOf = (key: string) => shiftDay(key, -weekdayOf(parseDay(key)));

// ---------- Export du retour ----------

const fmtKg = (n?: number) => (n == null ? "PDC" : `${String(n).replace(".", ",")} kg`);

/** Retour de séance en texte, à coller dans la discussion de coaching. */
export function exportLog(l: Log): string {
  const d = parseDay(l.day).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  const lines = [`Retour de séance — ${l.name} (${d})`];
  if (l.endedAt) lines.push(`Durée : ${Math.round((l.endedAt - l.startedAt) / 60000)} min`);
  if (l.sleep != null) lines.push(`Sommeil : ${l.sleep} h`);
  for (const ex of l.exercises) {
    const work = ex.sets.filter((s) => s.done && !s.warmup);
    if (!work.length) {
      lines.push(`- ${ex.name} : non fait`);
      continue;
    }
    const sets = work
      .map((s) => `${s.reps ?? "?"} @ ${fmtKg(s.load)}${s.feeling ? ` (${FEELING_LABEL[s.feeling].toLowerCase()})` : ""}${s.rpe != null ? ` RPE ${s.rpe}` : ""}${s.note ? ` — ${s.note}` : ""}`)
      .join(", ");
    lines.push(`- ${ex.name} : ${sets}`);
  }
  if (l.notes) lines.push(`Notes : ${l.notes}`);
  return lines.join("\n");
}

// ---------- Outils ----------

export const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];

/** Disques à mettre de chaque côté de la barre (glouton) ; reste = charge impossible avec ces disques. */
export function platesFor(total: number, bar = 20, plates = PLATES): { side: number[]; rest: number } {
  let left = Math.max(0, (total - bar) / 2);
  const side: number[] = [];
  for (const p of plates) {
    while (left >= p - 1e-9) {
      side.push(p);
      left -= p;
    }
  }
  return { side, rest: Math.round(left * 2 * 100) / 100 };
}

export const KG_PER_LB = 0.45359237;
