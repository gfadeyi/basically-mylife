// École : types et calculs sans base de données (testés par scripts/check-ecole.ts).

export type EcheanceType = "devoir" | "partiel" | "rendu";

export type Statut = "a_faire" | "en_cours" | "fait";
export const STATUTS: { id: Statut; label: string }[] = [
  { id: "a_faire", label: "À faire" },
  { id: "en_cours", label: "En cours" },
  { id: "fait", label: "Fait" },
];
export const PRIORITES = ["Basse", "Normale", "Haute"] as const;

/** Devoir, partiel ou rendu à une date donnée. */
export interface Echeance {
  title: string;
  subject: string;
  date: string;                     // AAAA-MM-JJ
  type: EcheanceType;
  done: 0 | 1;
  enCours?: boolean;                // colonne « En cours » du Kanban (done reste la vérité pour « Fait »)
  priority?: 0 | 1 | 2;             // basse, normale (défaut), haute
  description?: string;
  link?: string;
  estimate?: number;                // minutes
  subtasks?: { text: string; done: boolean }[];
  remind?: string;                  // AAAA-MM-JJTHH:MM, rappel local
  reminded?: boolean;               // rappel déjà affiché
}

export const statutOf = (e: Pick<Echeance, "done" | "enCours">): Statut => (e.done ? "fait" : e.enCours ? "en_cours" : "a_faire");
export const statutPatch = (s: Statut): Pick<Echeance, "done" | "enCours"> => ({ done: s === "fait" ? 1 : 0, enCours: s === "en_cours" });

/** Créneau de révision : un jour, un ou plusieurs chapitres. */
export interface Creneau {
  date: string;                     // AAAA-MM-JJ
  chapters: string[];
  done: boolean;
  review?: boolean;                 // relecture espacée d'un chapitre déjà vu
}

export interface Examen {
  subject: string;
  date: string;                     // AAAA-MM-JJ
  chapters: string[];
  slots: Creneau[];
  coef?: number;
  time?: string;                    // HH:MM
  spaced?: boolean;                 // ajoute des relectures à J+1, J+3 et J+7 après chaque chapitre
}

/** Écarts des relectures espacées après la première révision d'un chapitre. */
export const SPACING = [1, 3, 7];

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
export function planifier(exam: Pick<Examen, "date" | "chapters" | "slots" | "spaced">, from: string): Creneau[] {
  const done = exam.slots.filter((s) => s.done);
  const left = [...exam.chapters];
  for (const c of done.filter((s) => !s.review).flatMap((s) => s.chapters)) { const i = left.indexOf(c); if (i >= 0) left.splice(i, 1); }

  const days: string[] = [];
  for (let d = from; d < exam.date; d = addDays(d, 1)) days.push(d);
  // examen aujourd'hui ou passé : plus de jour libre, on ne touche à rien
  if (days.length === 0) return exam.slots;

  const byDay = new Map<string, string[]>();
  left.forEach((c, i) => {
    const day = days[Math.floor((i * days.length) / left.length)];
    byDay.set(day, [...(byDay.get(day) ?? []), c]);
  });
  const fresh: Creneau[] = [...byDay].map(([date, chapters]) => ({ date, chapters, done: false }));
  if (exam.spaced) {
    // relectures J+1, J+3, J+7 après la première révision (prévue ou déjà faite), entre aujourd'hui et la veille de l'examen,
    // sauf celles déjà cochées
    const reviews = new Map<string, string[]>();
    const firsts = [...fresh, ...done.filter((s) => !s.review)];
    for (const s of firsts) for (const gap of SPACING) {
      const d = addDays(s.date, gap);
      if (d < from || d >= exam.date) continue;
      const todo = s.chapters.filter((c) => !done.some((x) => x.review && x.date === d && x.chapters.includes(c)));
      if (todo.length) reviews.set(d, [...(reviews.get(d) ?? []), ...todo]);
    }
    for (const [date, chapters] of reviews) fresh.push({ date, chapters, done: false, review: true });
  }
  return [...done, ...fresh].sort((a, b) => a.date.localeCompare(b.date) || Number(!!a.review) - Number(!!b.review));
}

/** Un créneau non coché dont la date est passée, avant l'examen : il faut replanifier. */
export const aRateUnCreneau = (exam: Examen, today: string) =>
  exam.date > today && exam.slots.some((s) => !s.done && s.date < today);

/** Jours restants avant une date (0 = aujourd'hui). */
export const joursAvant = (iso: string, today: string) => Math.round((Date.parse(`${iso}T12:00:00`) - Date.parse(`${today}T12:00:00`)) / 86_400_000);

/** Une ligne par chapitre (le champ de saisie), sans lignes vides ni doublons d'espaces. */
export const lireChapitres = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);
