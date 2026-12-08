// Tâches : récurrence, priorités, tri, revue de la semaine. Pur, testé par scripts/check-productivite.ts.

export type Priorite = 1 | 2 | 3; // 1 = haute
export type Repetition =
  | { every: "day" | "weekdays" | "month" | "year" }
  | { every: "week"; days: number[] } // 0 = dimanche … 6 = samedi
  | { every: "ndays"; n: number };

export const PRIORITES: { id: Priorite; label: string; color: string }[] = [
  { id: 1, label: "Haute", color: "var(--color-coral)" },
  { id: 2, label: "Moyenne", color: "var(--color-amber)" },
  { id: 3, label: "Basse", color: "var(--color-sky)" },
];

const d = (k: string) => new Date(`${k}T12:00:00`);
export const key = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
export const addDays = (k: string, n: number) => { const x = d(k); x.setDate(x.getDate() + n); return key(x); };

/** Prochaine date strictement après `from` (et pas avant aujourd'hui : une tâche oubliée ne recrée pas tout son retard). */
export function prochaine(day: string, r: Repetition, today = day): string {
  const from = day > today ? day : today;
  switch (r.every) {
    case "day": return addDays(from, 1);
    case "ndays": {
      const n = Math.max(1, Math.round(r.n));
      let k = addDays(day, n);
      while (k <= today) k = addDays(k, n);
      return k;
    }
    case "weekdays": { let k = addDays(from, 1); while ([0, 6].includes(d(k).getDay())) k = addDays(k, 1); return k; }
    case "week": {
      const days = r.days.length ? r.days : [d(day).getDay()];
      let k = addDays(from, 1);
      for (let i = 0; i < 7 && !days.includes(d(k).getDay()); i++) k = addDays(k, 1);
      return k;
    }
    case "month": case "year": {
      // même quantième, ramené au dernier jour du mois s'il n'existe pas (31 → 30, 29 février → 28)
      const base = d(day), dom = base.getDate();
      for (let i = 1; ; i++) {
        const y = base.getFullYear() + (r.every === "year" ? i : 0), m = base.getMonth() + (r.every === "month" ? i : 0);
        const last = new Date(y, m + 1, 0).getDate();
        const k = key(new Date(y, m, Math.min(dom, last), 12));
        if (k > today) return k;
      }
    }
  }
}

export function libelleRepetition(r?: Repetition): string {
  if (!r) return "";
  const J = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
  switch (r.every) {
    case "day": return "Chaque jour";
    case "weekdays": return "Jours de semaine";
    case "week": return r.days.length ? `Chaque ${[...r.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((x) => J[x]).join(", ")}` : "Chaque semaine";
    case "ndays": return `Tous les ${r.n} jours`;
    case "month": return "Chaque mois";
    case "year": return "Chaque année";
  }
}

interface T { done: 0 | 1; day: string; priority?: Priorite; order: number }
/** À faire d'abord, puis par priorité (sans priorité en dernier), puis ordre d'ajout. */
export const trier = <X extends T>(ts: X[]) =>
  [...ts].sort((a, b) => a.done - b.done || (a.priority ?? 4) - (b.priority ?? 4) || a.order - b.order);

/** Lundi (YYYY-MM-DD) de la semaine du jour donné. */
export const lundi = (k: string) => addDays(k, -((d(k).getDay() + 6) % 7));

/**
 * Bilan d'une semaine : faites, restantes, taux, jour le plus productif.
 * Pour la semaine en cours, les tâches prévues après aujourd'hui ne comptent pas (sauf si déjà faites).
 */
export function bilanSemaine<X extends T & { doneAt?: number }>(ts: X[], monday: string, today = "9999-12-31") {
  const sunday = addDays(monday, 6);
  const limite = today < sunday ? today : sunday;
  const sem = ts.filter((t) => t.day >= monday && (t.day <= limite || (t.done && t.day <= sunday)));
  const faites = sem.filter((t) => t.done);
  // jour où la tâche a été faite (doneAt), sinon jour prévu
  const jourFait = (t: X) => (t.doneAt ? key(new Date(t.doneAt)) : t.day);
  const parJour = Array.from({ length: 7 }, (_, i) => faites.filter((t) => jourFait(t) === addDays(monday, i)).length);
  const max = Math.max(...parJour);
  return {
    total: sem.length,
    faites: faites.length,
    restantes: sem.filter((t) => !t.done),
    taux: sem.length ? Math.round((faites.length / sem.length) * 100) : 0,
    parJour,
    meilleurJour: max > 0 ? parJour.indexOf(max) : -1, // 0 = lundi
  };
}
