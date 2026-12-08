// Accès aux données École (devoirs, partiels, rendus, examens et leurs créneaux), au-dessus du socle commun.
import { useEffect } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { alive, patch } from "../../../core/db";
import { todayKey } from "../../../core/platform";
import { aRateUnCreneau, planifier, type Echeance, type Examen } from "./revisions";

export const T = { echeances: "ecole_echeances", examens: "ecole_examens" } as const;
export const TABLES = { [T.echeances]: "date", [T.examens]: "date" };

export const useEcheances = () => useLiveQuery(() => alive<Echeance>(T.echeances).sortBy("date"), []);
/** Examens triés par date. Un créneau raté est redistribué tout seul à partir d'aujourd'hui, où que l'on regarde (accueil ou page). */
export function useExamens() {
  const examens = useLiveQuery(() => alive<Examen>(T.examens).sortBy("date"), []);
  useEffect(() => {
    const today = todayKey();
    for (const x of examens ?? []) if (aRateUnCreneau(x, today)) void patch<Examen>(T.examens, x.id, { slots: planifier(x, today) });
  }, [examens]);
  return examens;
}

export const fmtJour = (iso: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", opts);
