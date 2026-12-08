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

/**
 * Lit un fichier .ics : événements simples et récurrences hebdomadaires (RRULE FREQ=WEEKLY, INTERVAL, UNTIL, COUNT, BYDAY),
 * dépliées jusqu'à `horizon` (AAAA-MM-JJ). Les exceptions EXDATE sont retirées.
 */
export function parseIcs(text: string, horizon: string): Cours[] {
  const lines = text.replace(/\r?\n[ \t]/g, "").split(/\r?\n/); // dépliage des lignes longues
  const out: Cours[] = [];
  let ev: Record<string, string> | null = null;
  const exdates: string[] = [];
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") { ev = {}; exdates.length = 0; continue; }
    if (line === "END:VEVENT" && ev) {
      const start = ev.DTSTART && icsDate(ev.DTSTART);
      const end = (ev.DTEND && icsDate(ev.DTEND)) || start;
      if (start && end && ev.STATUS !== "CANCELLED") {
        const base: Cours = { title: unescape(ev.SUMMARY ?? "Cours"), start, end, location: ev.LOCATION ? unescape(ev.LOCATION) || undefined : undefined, uid: ev.UID, source: "ics" };
        const skip = new Set(exdates.map((x) => icsDate(x)).filter(Boolean));
        for (const occ of expand(base, ev.RRULE, horizon)) if (!skip.has(occ.start)) out.push(occ);
      }
      ev = null;
      continue;
    }
    if (!ev) continue;
    const i = line.indexOf(":");
    if (i < 0) continue;
    const key = line.slice(0, i).split(";")[0].toUpperCase();
    const val = line.slice(i + 1);
    if (key === "EXDATE") exdates.push(...val.split(","));
    else ev[key] = val;
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

const BYDAY = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];

function expand(c: Cours, rrule: string | undefined, horizon: string): Cours[] {
  if (!rrule) return [c];
  const r = Object.fromEntries(rrule.split(";").map((p) => p.split("=") as [string, string]));
  if (r.FREQ !== "WEEKLY" && r.FREQ !== "DAILY") return [c];
  const step = (Number(r.INTERVAL) || 1) * (r.FREQ === "WEEKLY" ? 7 : 1);
  const until = r.UNTIL ? icsDate(r.UNTIL)! : `${horizon}T23:59`;
  const limit = until < `${horizon}T23:59` ? until : `${horizon}T23:59`;
  const count = r.COUNT ? Number(r.COUNT) : Infinity;
  // BYDAY : plusieurs jours dans la semaine, décalés depuis le jour de DTSTART
  const startDow = (new Date(`${c.start}:00`).getDay() + 6) % 7;
  const offsets = r.FREQ === "WEEKLY" && r.BYDAY ? r.BYDAY.split(",").map((d: string) => BYDAY.indexOf(d.slice(-2))).filter((d: number) => d >= 0).map((d: number) => d - startDow).sort((a: number, b: number) => a - b) : [0];
  const out: Cours[] = [];
  for (let k = 0; out.length < count && k < 1000; k++) {
    for (const off of offsets) {
      if (out.length >= count) break;
      const s = addDaysStamp(c.start, k * step + off);
      if (s > limit) return out;
      if (s < c.start) continue;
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
