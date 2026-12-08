import { pluriel } from "../../core/resume.ts";
import { prevu } from "./vie.ts";

type T = { day: string; done: 0 | 1 };
type H = { id: string; days: number[]; archived?: 0 | 1 };

/** Ligne du résumé : tâches du jour (et en retard), habitudes prévues pas encore cochées. Pur, testé par check-hub. */
export function ligneProductivite(todos: T[], habitudes: H[], cochees: Set<string>, jour: string): string | null {
  const faire = todos.filter((t) => !t.done);
  const auj = faire.filter((t) => t.day === jour).length;
  const retard = faire.filter((t) => t.day < jour).length;
  const hab = habitudes.filter((h) => !h.archived && prevu(jour, h.days) && !cochees.has(`${h.id}:${jour}`)).length;
  const parts = [
    auj ? `${pluriel(auj, "tâche")} aujourd'hui` : "",
    retard ? `${retard} en retard` : "",
    hab ? `${pluriel(hab, "habitude")} à cocher` : "",
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}
