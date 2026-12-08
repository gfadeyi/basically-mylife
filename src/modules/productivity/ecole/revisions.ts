// École : types et calculs sans base de données (testés par scripts/check-ecole.ts).

export type EcheanceType = "devoir" | "partiel" | "rendu";

/** Devoir, partiel ou rendu à une date donnée. */
export interface Echeance {
  title: string;
  subject: string;
  date: string;                     // AAAA-MM-JJ
  type: EcheanceType;
  done: 0 | 1;
}

/** Créneau de révision : un jour, un ou plusieurs chapitres. */
export interface Creneau {
  date: string;                     // AAAA-MM-JJ
  chapters: string[];
  done: boolean;
}

export interface Examen {
  subject: string;
  date: string;                     // AAAA-MM-JJ
  chapters: string[];
  slots: Creneau[];
}

export const TYPES: { id: EcheanceType; label: string; color: string }[] = [
  { id: "devoir", label: "Devoir", color: "var(--color-sky)" },
  { id: "rendu", label: "Rendu", color: "var(--color-amber)" },
  { id: "partiel", label: "Partiel", color: "var(--color-coral)" },
];
export const REVISION_COLOR = "var(--color-violet)";

export const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString("sv-SE"); // AAAA-MM-JJ en heure locale
};

/**
 * Répartit les chapitres pas encore révisés d'aujourd'hui (`from`) jusqu'à la veille de l'examen.
 * Les créneaux cochés sont gardés tels quels ; les autres (ratés ou à venir) sont recalculés.
 * Plus de jours que de chapitres : un chapitre tous les quelques jours ; moins : plusieurs par jour.
 */
export function planifier(exam: Pick<Examen, "date" | "chapters" | "slots">, from: string): Creneau[] {
  const done = exam.slots.filter((s) => s.done);
  const left = [...exam.chapters];
  for (const c of done.flatMap((s) => s.chapters)) { const i = left.indexOf(c); if (i >= 0) left.splice(i, 1); }

  const days: string[] = [];
  for (let d = from; d < exam.date; d = addDays(d, 1)) days.push(d);
  // examen aujourd'hui ou passé : plus de jour libre, on ne touche à rien
  if (days.length === 0 || left.length === 0) return days.length ? done : exam.slots;

  const byDay = new Map<string, string[]>();
  left.forEach((c, i) => {
    const day = days[Math.floor((i * days.length) / left.length)];
    byDay.set(day, [...(byDay.get(day) ?? []), c]);
  });
  const fresh = [...byDay].map(([date, chapters]) => ({ date, chapters, done: false }));
  return [...done, ...fresh].sort((a, b) => a.date.localeCompare(b.date));
}

/** Un créneau non coché dont la date est passée, avant l'examen : il faut replanifier. */
export const aRateUnCreneau = (exam: Examen, today: string) =>
  exam.date > today && exam.slots.some((s) => !s.done && s.date < today);

/** Une ligne par chapitre (le champ de saisie), sans lignes vides ni doublons d'espaces. */
export const lireChapitres = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);
