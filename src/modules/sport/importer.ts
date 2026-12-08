/**
 * Import d'un programme : JSON, tableau collé (Excel/Sheets = tabulations, CSV ; ou ,) ou texte libre.
 * Tout aboutit au même format, montré en aperçu avant d'être enregistré.
 */
import { z } from "zod";
import { norm, type BlockKind, type PlanExercise } from "./model.ts";

export type DraftExercise = Omit<PlanExercise, "id">;
export interface DraftSession { name: string; weekday: number; exercises: DraftExercise[] }
export interface DraftProgram { name: string; sessions: DraftSession[] }

const DAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

/** "lundi", "Lun.", "1" (= lundi), "J3" -> 0..6 ; undefined si rien de reconnaissable. */
export function parseWeekday(s: unknown, bareDigit = true): number | undefined {
  if (typeof s === "number") return s >= 1 && s <= 7 ? s - 1 : undefined;
  if (typeof s !== "string") return undefined;
  const n = norm(s);
  const i = DAYS.findIndex((d) => n.includes(d) || n === d.slice(0, 3) || n.startsWith(d.slice(0, 3) + "."));
  if (i >= 0) return i;
  const num = (bareDigit ? /^(?:j|jour\s*)?(\d)$/ : /^(?:j|jour\s*)(\d)$/).exec(n);
  return num && +num[1] >= 1 && +num[1] <= 7 ? +num[1] - 1 : undefined;
}

/** Jours par défaut selon le nombre de séances (3 -> lun/mer/ven…). */
export function spreadDays(n: number): number[] {
  const map: Record<number, number[]> = { 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5] };
  return map[n] ?? Array.from({ length: n }, (_, i) => i % 7);
}

export const num = (s: unknown) => {
  if (typeof s === "number") return s;
  const m = /-?\d+(?:[.,]\d+)?/.exec(String(s ?? ""));
  const v = m ? Number(m[0].replace(",", ".")) : undefined;
  return v != null && Number.isFinite(v) ? v : undefined;
};

/** "90", "90 s", "2 min", "1'30", "1:30" -> secondes. */
export function parseRest(s: unknown): number | undefined {
  if (typeof s === "number") return s;
  const t = norm(String(s ?? ""));
  if (!t) return undefined;
  const mmss = /(\d+)\s*[:']\s*(\d{1,2})/.exec(t);
  if (mmss) return +mmss[1] * 60 + +mmss[2];
  const v = num(t);
  if (v == null) return undefined;
  return /min|'|mn/.test(t) ? Math.round(v * 60) : Math.round(v);
}

const KINDS: [RegExp, BlockKind][] = [[/superset|super set|biset/, "superset"], [/circuit/, "circuit"], [/drop ?set|degressi/, "dropset"]];
const kindOf = (s: string): BlockKind | undefined => KINDS.find(([re]) => re.test(norm(s)))?.[1];

// ---------- JSON ----------

const zEx = z.object({
  name: z.string().min(1),
  sets: z.union([z.number(), z.string()]).optional(),
  reps: z.union([z.number(), z.string()]).optional(),
  load: z.union([z.number(), z.string(), z.null()]).optional(),
  rest: z.union([z.number(), z.string(), z.null()]).optional(),
  kind: z.string().optional(),
  group: z.string().optional(),
  warmup: z.boolean().optional(),
  rpe: z.number().optional(),
  notes: z.string().optional(),
});
const zSession = z.object({
  name: z.string().min(1),
  day: z.union([z.number(), z.string()]).optional(),
  exercises: z.array(zEx).min(1),
});
const zProgram = z.object({ name: z.string().optional(), sessions: z.array(zSession).min(1) });

function fromJson(text: string): DraftProgram {
  const raw = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```\s*$/g, ""));
  const p = zProgram.parse(Array.isArray(raw) ? { sessions: raw } : raw);
  const spread = spreadDays(p.sessions.length);
  return {
    name: p.name?.trim() || "Programme importé",
    sessions: p.sessions.map((s, i) => ({
      name: s.name.trim(),
      weekday: parseWeekday(s.day) ?? spread[i],
      exercises: s.exercises.map((e) => ({
        name: e.name.trim(),
        sets: Math.max(1, Math.round(num(e.sets) ?? 3)),
        reps: String(e.reps ?? "10").trim(),
        load: e.load == null || e.load === "" ? undefined : num(e.load),
        rest: e.rest == null ? undefined : parseRest(e.rest),
        kind: e.kind ? kindOf(e.kind) ?? (["normal", "superset", "circuit", "dropset"].includes(e.kind) ? (e.kind as BlockKind) : undefined) : undefined,
        group: e.group?.trim() || undefined,
        warmup: e.warmup,
        rpe: e.rpe,
        notes: e.notes?.trim() || undefined,
      })),
    })),
  };
}

// ---------- Tableau (Excel, Sheets, CSV) ----------

const COLS: Record<string, RegExp> = {
  session: /^(seance|session|workout|jour d'entrainement|programme)$/,
  day: /^(jour|day|date)$/,
  name: /^(exercice|exercise|mouvement|nom)$/,
  sets: /^(series|sets|serie|nb series)$/,
  reps: /^(reps|repetitions|rep)$/,
  load: /^(charge|poids|kg|load|charge \(kg\))$/,
  rest: /^(repos|rest|recup|recuperation)$/,
  group: /^(groupe|group|bloc)$/,
  kind: /^(type|methode|technique)$/,
  rpe: /^(rpe)$/,
  notes: /^(notes?|consignes?|remarques?)$/,
};

function splitRow(line: string, sep: string): string[] {
  // CSV avec guillemets : "a;b";c
  const out: string[] = [];
  let cur = "", q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    else if (ch === sep && !q) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

function fromTable(text: string): DraftProgram {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const sep = lines[0].includes("\t") ? "\t" : lines[0].split(";").length > lines[0].split(",").length ? ";" : ",";
  const rows = lines.map((l) => splitRow(l, sep));
  const head = rows[0].map(norm);
  const hasHeader = head.some((h) => COLS.name.test(h));
  const idx: Partial<Record<keyof typeof COLS, number>> = {};
  if (hasHeader) {
    for (const [k, re] of Object.entries(COLS)) {
      const i = head.findIndex((h) => re.test(h));
      if (i >= 0) idx[k as keyof typeof COLS] = i;
    }
  } else Object.assign(idx, { session: 0, day: 1, name: 2, sets: 3, reps: 4, load: 5, rest: 6 });
  if (idx.name == null) throw new Error("Colonne « Exercice » introuvable.");
  const get = (r: string[], k: keyof typeof COLS) => (idx[k] != null ? r[idx[k]!] ?? "" : "");

  const sessions: (DraftSession & { explicit: boolean })[] = [];
  let current: (DraftSession & { explicit: boolean }) | undefined;
  for (const r of rows.slice(hasHeader ? 1 : 0)) {
    const sName = get(r, "session") || get(r, "day");
    if (sName && (!current || norm(current.name) !== norm(get(r, "session") || sName))) {
      const wd = parseWeekday(get(r, "day")) ?? parseWeekday(get(r, "session"));
      current = { name: get(r, "session") || sName, weekday: wd ?? -1, explicit: wd != null, exercises: [] };
      sessions.push(current);
    }
    const name = get(r, "name");
    if (!name) continue;
    if (!current) { current = { name: "Séance 1", weekday: -1, explicit: false, exercises: [] }; sessions.push(current); }
    const load = num(get(r, "load"));
    current.exercises.push({
      name,
      sets: Math.max(1, Math.round(num(get(r, "sets")) ?? 3)),
      reps: get(r, "reps") || "10",
      load: load || undefined,
      rest: parseRest(get(r, "rest")),
      group: get(r, "group") || undefined,
      kind: kindOf(get(r, "kind")),
      rpe: num(get(r, "rpe")),
      notes: get(r, "notes") || undefined,
    });
  }
  return finish("Programme importé", sessions);
}

function finish(name: string, sessions: (DraftSession & { explicit: boolean })[]): DraftProgram {
  const kept = sessions.filter((s) => s.exercises.length);
  if (!kept.length) throw new Error("Aucun exercice reconnu.");
  const spread = spreadDays(kept.length);
  return { name, sessions: kept.map(({ explicit, ...s }, i) => ({ ...s, weekday: explicit ? s.weekday : spread[i] })) };
}

// ---------- Texte libre ----------

// "Développé couché 4x8 @ 60 kg, repos 2 min" ; "Squat : 5 séries de 5 à 100kg" ; "A1. Curl 3×12"
const EX_LINE =
  /^(?:[-*•]\s*)?(?:([A-Za-z])(\d)[.)]?\s+)?(?:\d+[.)]\s+)?(.+?)\s*[:–—-]?\s*(\d+)\s*(?:x|×|\*|s[ée]ries? de|sets? of)\s*(\d+(?:\s*[-à/]\s*\d+(?![\d.,]*\s*kg))?|max|amrap)\s*(?:reps?|rep\.?)?(.*)$/i;

function fromText(text: string): DraftProgram {
  const sessions: (DraftSession & { explicit: boolean })[] = [];
  let current: (DraftSession & { explicit: boolean }) | undefined;
  let title = "";
  let blockKind: BlockKind | undefined;
  let blockGroup: string | undefined;
  let groupN = 0;
  let afterBlank = true;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(/\*\*/g, "");
    if (!line) { blockGroup = undefined; blockKind = undefined; afterBlank = true; continue; }
    const wasBlank = afterBlank;
    afterBlank = false;
    const m = EX_LINE.exec(line);
    if (!m) {
      const head = line.replace(/^#+\s*/, "").replace(/[:：]$/, "").trim();
      const k = kindOf(head);
      if (k && current && head.length < 40) {
        blockKind = k;
        blockGroup = k === "dropset" ? undefined : String.fromCharCode(65 + groupN++);
        continue;
      }
      if (!title && !sessions.length && /programme|program|plan/i.test(head)) { title = head; continue; }
      const wd = parseWeekday(head.split(/[\s(–—:-]+/).find((w) => parseWeekday(w, false) != null) ?? "", false);
      const last = current?.exercises.at(-1);
      // une ligne de texte collée sous un exercice est une consigne, pas une nouvelle séance
      if (last && !wasBlank && wd == null && !/^#|[:：]$/.test(line)) {
        last.notes = last.notes ? `${last.notes} ${head}` : head;
        continue;
      }
      current = { name: head.replace(/\((lun|mar|mer|jeu|ven|sam|dim)[^)]*\)/i, "").trim() || head, weekday: wd ?? -1, explicit: wd != null, exercises: [] };
      sessions.push(current);
      blockKind = undefined;
      blockGroup = undefined;
      continue;
    }
    const [, letter, , rawName, sets, reps, rest] = m;
    if (!current) { current = { name: "Séance 1", weekday: -1, explicit: false, exercises: [] }; sessions.push(current); }
    const loadM = /(?:@|a|à)?\s*(\d+(?:[.,]\d+)?)\s*kg/i.exec(rest);
    const restM = /(?:repos|rest|recup\w*)\s*:?\s*([\d.,:']+\s*(?:s|sec|min|mn|')?\s*\d*)/i.exec(rest);
    const rpeM = /rpe\s*(\d+(?:[.,]5)?)/i.exec(rest);
    const lineKind = kindOf(line);
    const name = rawName.replace(/\s*[:–—-]\s*$/, "").trim();
    current.exercises.push({
      name,
      sets: Number(sets),
      reps: reps.replace(/\s+/g, "").replace("à", "-"),
      load: loadM ? Number(loadM[1].replace(",", ".")) : undefined,
      rest: restM ? parseRest(restM[1]) : undefined,
      group: letter?.toUpperCase() ?? blockGroup,
      kind: lineKind ?? (letter ? "superset" : blockKind),
      warmup: /echauffement|montee en charge/.test(norm(rest)) || undefined,
      rpe: rpeM ? Number(rpeM[1].replace(",", ".")) : undefined,
    });
  }
  return finish(title || "Programme importé", sessions);
}

/** Devine le format et renvoie le programme à prévisualiser (lève une Error lisible si rien n'est reconnu). */
export function parseProgram(text: string): DraftProgram {
  const t = text.trim();
  if (!t) throw new Error("Colle d'abord ton programme.");
  if (/^(```(json)?\s*)?[[{]/.test(t)) {
    try {
      return fromJson(t);
    } catch (e) {
      throw new Error(`JSON illisible : ${e instanceof z.ZodError ? e.issues[0]?.path.join(".") + " " + e.issues[0]?.message : (e as Error).message}`);
    }
  }
  const first = t.split(/\r?\n/)[0];
  if (first.includes("\t") || (/[;,]/.test(first) && /exercice|exercise|series|sets|reps/i.test(norm(first)))) return fromTable(t);
  return fromText(t);
}

/** Consigne à coller dans ChatGPT, Gemini ou une autre IA pour obtenir le format exact. */
export const AI_PROMPT = `Convertis mon programme de musculation en JSON, sans aucun texte autour, exactement dans ce format :

{
  "name": "Nom du programme",
  "sessions": [
    {
      "name": "Push",
      "day": "lundi",
      "exercises": [
        { "name": "Développé couché", "sets": 4, "reps": "6-8", "load": 60, "rest": 150, "warmup": true },
        { "name": "Élévations latérales", "sets": 3, "reps": "12", "load": 8, "rest": 60, "kind": "superset", "group": "A" },
        { "name": "Face pull", "sets": 3, "reps": "15", "rest": 60, "kind": "superset", "group": "A" },
        { "name": "Extension triceps poulie", "sets": 3, "reps": "10", "kind": "dropset", "notes": "2 drops de 20 %" }
      ]
    }
  ]
}

Règles :
- "day" : lundi, mardi, mercredi, jeudi, vendredi, samedi ou dimanche.
- "reps" : texte ("8", "8-10", "30 s").
- "load" en kg (nombre) ; retire le champ si la charge n'est pas donnée.
- "rest" en secondes.
- "kind" : "superset", "circuit" ou "dropset" seulement si c'est le cas ; les exercices enchaînés ont la même lettre "group".
- "warmup": true sur les gros mouvements qui demandent une montée en charge.
- Garde les noms d'exercices en français.

Mon programme :
`;
