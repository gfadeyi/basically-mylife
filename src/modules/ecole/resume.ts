import { pluriel } from "../../core/resume.ts";

type E = { title: string; date: string; done: 0 | 1 };

/** Ligne du résumé : devoirs et échéances pour aujourd'hui et demain. Pur, testé par check-hub. */
export function ligneEcole(echeances: E[], jour: string, demain: string): string | null {
  const reste = echeances.filter((e) => !e.done);
  const auj = reste.filter((e) => e.date === jour), dem = reste.filter((e) => e.date === demain);
  const parts = [
    auj.length ? `${pluriel(auj.length, "échéance")} aujourd'hui${auj.length === 1 ? ` (${auj[0].title})` : ""}` : "",
    dem.length ? `${pluriel(dem.length, "échéance")} demain${dem.length === 1 ? ` (${dem[0].title})` : ""}` : "",
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}
