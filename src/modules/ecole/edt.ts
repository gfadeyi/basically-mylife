// Emploi du temps (.ics) et rythme d'alternance : fonctions pures, testées par scripts/check-ecole.ts.

export interface Cours {
  title: string;
  start: string; // AAAA-MM-JJTHH:MM, heure locale
  end: string;
  location?: string;
  uid?: string; // identifiant .ics (réimport sans doublon)
  source?: "ics" | "manuel";
}

const pad = (n: number) => String(n).padStart(2, "0");
export const localStamp = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** "20261208T083000Z" (UTC) ou "20261208T083000" (heure locale) ou "20261208" (journée) -> horodatage local. */
export function icsDate(v: string): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(v.trim());
  if (!m) return null;
  const [, y, mo, d, h = "00", mi = "00", , z] = m;
  if (z) return localStamp(new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi)));
  return `${y}-${mo}-${d}T${h}:${mi}`;
}

const unescape = (s: string) => s.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim();

const addDaysStamp = (stamp: string, n: number) => {
  const d = new Date(`${stamp}:00`);
  d.setDate(d.getDate() + n);
  return localStamp(d);
};

/** Sépare « NOM;PARAM="a:b":valeur » : le « : » séparateur est le premier hors guillemets. */
function splitProp(line: string): [string, string] | null {
  let q = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') q = !q;
    else if (line[i] === ":" && !q) return [line.slice(0, i).split(";")[0].toUpperCase(), line.slice(i + 1)];
  }
  return null;
}

/**
 * Lit un fichier .ics : événements simples et récurrences (RRULE WEEKLY/DAILY, INTERVAL, UNTIL, COUNT, BYDAY),
 * dépliées jusqu'à `horizon` (AAAA-MM-JJ). Retire EXDATE et les occurrences modifiées (RECURRENCE-ID, remplacées
 * par leur version modifiée), ignore les annulés, les journées entières (vacances, fériés) et les sous-blocs (VALARM).
 */
export function parseIcs(text: string, horizon: string): Cours[] {
  const lines = text.replace(/\r?\n[ \t]/g, "").split(/\r?\n/); // dépliage des lignes longues
  type Ev = { p: Record<string, string>; ex: string[] };
  const events: Ev[] = [];
  let ev: Ev | null = null;
  let depth = 0; // sous-blocs dans l'événement (VALARM…) : leurs propriétés ne sont pas celles du cours
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") { ev = { p: {}, ex: [] }; depth = 0; continue; }
    if (!ev) continue;
    if (line === "END:VEVENT") { events.push(ev); ev = null; continue; }
    if (line.startsWith("BEGIN:")) { depth++; continue; }
    if (line.startsWith("END:")) { depth--; continue; }
    if (depth > 0) continue;
    const kv = splitProp(line);
    if (!kv) continue;
    if (kv[0] === "EXDATE") ev.ex.push(...kv[1].split(","));
    else ev.p[kv[0]] = kv[1];
  }
  // occurrences modifiées d'une série : UID -> débuts remplacés
  const moved = new Map<string, Set<string>>();
  for (const e of events) {
    const r = e.p["RECURRENCE-ID"] && icsDate(e.p["RECURRENCE-ID"]);
    if (r && e.p.UID) moved.set(e.p.UID, (moved.get(e.p.UID) ?? new Set()).add(r));
  }
  const out: Cours[] = [];
  for (const { p, ex } of events) {
    if (!p.DTSTART || !/T/.test(p.DTSTART) || p.STATUS === "CANCELLED") continue; // journée entière : pas un cours
    const start = icsDate(p.DTSTART);
    const end = (p.DTEND && icsDate(p.DTEND)) || start;
    if (!start || !end) continue;
    const base: Cours = { title: unescape(p.SUMMARY ?? "Cours"), start, end, location: p.LOCATION ? unescape(p.LOCATION) || undefined : undefined, uid: p.UID, source: "ics" };
    const skip = new Set(ex.map((x) => icsDate(x)).filter(Boolean));
    if (!p["RECURRENCE-ID"] && p.UID) for (const m of moved.get(p.UID) ?? []) skip.add(m);
    for (const occ of expand(base, p["RECURRENCE-ID"] ? undefined : p.RRULE, horizon)) if (!skip.has(occ.start)) out.push(occ);
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

const BYDAY = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];

function expand(c: Cours, rrule: string | undefined, horizon: string): Cours[] {
  if (!rrule) return [c];
  const r = Object.fromEntries(rrule.split(";").map((p) => p.split("=") as [string, string]));
  // shortcut: MONTHLY/YEARLY gardent seulement la première date, rare dans un emploi du temps
  if (r.FREQ !== "WEEKLY" && r.FREQ !== "DAILY") return [c];
  const step = (Number(r.INTERVAL) || 1) * (r.FREQ === "WEEKLY" ? 7 : 1);
  const until = r.UNTIL ? icsDate(r.UNTIL)! : `${horizon}T23:59`;
  const limit = until < `${horizon}T23:59` ? until : `${horizon}T23:59`;
  const count = r.COUNT ? Number(r.COUNT) : Infinity;
  const days: number[] = r.BYDAY ? r.BYDAY.split(",").map((d: string) => BYDAY.indexOf(d.slice(-2))).filter((d: number) => d >= 0) : [];
  const dow = (stamp: string) => (new Date(`${stamp}:00`).getDay() + 6) % 7;
  // WEEKLY + BYDAY : plusieurs jours dans la semaine, décalés depuis le jour de DTSTART ; DAILY + BYDAY : jours filtrés
  const startDow = dow(c.start);
  const offsets = r.FREQ === "WEEKLY" && days.length ? days.map((d) => d - startDow).sort((a, b) => a - b) : [0];
  const out: Cours[] = [];
  for (let k = 0; out.length < count && k < 1000; k++) {
    for (const off of offsets) {
      if (out.length >= count) break;
      const s = addDaysStamp(c.start, k * step + off);
      if (s > limit) return out;
      if (s < c.start) continue;
      if (r.FREQ === "DAILY" && days.length && !days.includes(dow(s))) continue;
      out.push({ ...c, start: s, end: addDaysStamp(c.end, k * step + off) });
    }
  }
  return out;
}

// ---------- Rythme d'alternance ----------

export type Lieu = "ecole" | "entreprise" | "libre";
export const LIEU_LABEL: Record<Lieu, string> = { ecole: "École", entreprise: "Entreprise", libre: "Repos" };

export interface Rythme {
  semaine: Lieu[]; // lundi..dimanche, motif par défaut
  periodes: { from: string; to: string; lieu: Lieu }[]; // remplacent le motif (ex. semaines entières en entreprise)
}

export const RYTHME_DEFAUT: Rythme = { semaine: ["ecole", "ecole", "entreprise", "entreprise", "entreprise", "libre", "libre"], periodes: [] };

/** Lieu d'un jour : la dernière période saisie qui le couvre, sinon le motif de la semaine. */
export function lieuDu(r: Rythme, day: string): Lieu {
  for (let i = r.periodes.length - 1; i >= 0; i--) {
    const p = r.periodes[i];
    if (day >= p.from && day <= p.to) return p.lieu;
  }
  const dow = (new Date(`${day}T12:00:00`).getDay() + 6) % 7;
  return r.semaine[dow] ?? "libre";
}
