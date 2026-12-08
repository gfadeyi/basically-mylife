// Notes et moyennes (testées par scripts/check-ecole.ts).

export interface Matiere {
  name: string;
  coef: number;
  color?: string;
  target?: number; // moyenne visée sur 20
}

export interface Note {
  subject: string;
  value: number;
  outOf: number; // barème (20 par défaut)
  coef: number;
  date: string;
  label?: string;
}

export const sur20 = (n: Pick<Note, "value" | "outOf">) => (n.value / (n.outOf || 20)) * 20;

/** Moyenne pondérée sur 20 d'une liste de notes ; null si aucune. */
export function moyenne(notes: Pick<Note, "value" | "outOf" | "coef">[]): number | null {
  const c = notes.reduce((t, n) => t + n.coef, 0);
  return c ? notes.reduce((t, n) => t + sur20(n) * n.coef, 0) / c : null;
}

/** Moyenne générale : moyennes de matière pondérées par le coefficient de la matière (1 si inconnue). */
export function moyenneGenerale(notes: Note[], matieres: Matiere[]): number | null {
  const subjects = [...new Set(notes.map((n) => n.subject))];
  const parts = subjects
    .map((s) => ({ m: moyenne(notes.filter((n) => n.subject === s)), coef: matieres.find((x) => x.name === s)?.coef ?? 1 }))
    .filter((p): p is { m: number; coef: number } => p.m != null);
  const c = parts.reduce((t, p) => t + p.coef, 0);
  return c ? parts.reduce((t, p) => t + p.m * p.coef, 0) / c : null;
}

/**
 * Note (sur 20) à obtenir à la prochaine évaluation de coefficient `coef` pour atteindre `cible`.
 * Peut être > 20 (inatteignable) ou < 0 (déjà acquis).
 */
export function noteNecessaire(notes: Pick<Note, "value" | "outOf" | "coef">[], cible: number, coef: number): number {
  const c = notes.reduce((t, n) => t + n.coef, 0);
  const sum = notes.reduce((t, n) => t + sur20(n) * n.coef, 0);
  return (cible * (c + coef) - sum) / coef;
}

export const fmtNote = (n: number | null | undefined) => (n == null ? "—" : (Math.round(n * 100) / 100).toString().replace(".", ","));
