// Accès aux données École (devoirs, partiels, rendus, examens et leurs créneaux), au-dessus du socle commun.
import { useEffect } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { alive, patch, remove } from "../../core/db";
import { localFiles } from "../../core/localFiles";
import { todayKey } from "../../core/platform";
import { aRateUnCreneau, planifier, type Echeance, type Examen } from "./revisions";
import type { Matiere, Note } from "./notes";

export const T = {
  echeances: "ecole_echeances",
  examens: "ecole_examens",
  matieres: "ecole_matieres",
  notes: "ecole_notes",
} as const;
export const TABLES = { [T.echeances]: "date", [T.examens]: "date", [T.matieres]: "name", [T.notes]: "subject, date" };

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

/**
 * Rappels des devoirs : notification système à l'heure choisie (si l'appareil l'autorise), une seule fois.
 * shortcut: vérifié toutes les 30 s tant que l'appli est ouverte ; un rappel planifié par le système viendra avec les notifications PWA/.exe.
 */
export function useRappels() {
  useEffect(() => {
    const check = async () => {
      const now = new Date();
      const stamp = `${todayKey(now)}T${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      const due = await alive<Echeance>(T.echeances).filter((e) => !!e.remind && !e.reminded && !e.done && e.remind <= stamp).toArray();
      for (const e of due) {
        if ("Notification" in window && Notification.permission === "granted") new Notification(`Rappel · ${e.subject}`, { body: `${e.title} (pour le ${fmtJour(e.date)})` });
        await patch<Echeance>(T.echeances, e.id, { reminded: true });
      }
    };
    void check();
    const id = window.setInterval(check, 30_000);
    return () => window.clearInterval(id);
  }, []);
}

/** Supprime un devoir et ses pièces jointes locales. */
export async function supprimerDevoir(id: string) {
  await remove(T.echeances, id);
  await localFiles.files.where("owner").equals(id).delete();
}

export const useMatieres = () => useLiveQuery(() => alive<Matiere>(T.matieres).sortBy("name"), []);
export const useNotes = () => useLiveQuery(() => alive<Note>(T.notes).sortBy("date"), []);

/** Noms de matières connus (fiches matières + devoirs + examens), pour l'autocomplétion. */
export function useSubjects(): string[] {
  return useLiveQuery(async () => {
    const names = [
      ...(await alive<Matiere>(T.matieres).toArray()).map((m) => m.name),
      ...(await alive<Echeance>(T.echeances).toArray()).map((e) => e.subject),
      ...(await alive<Examen>(T.examens).toArray()).map((x) => x.subject),
    ];
    return [...new Set(names.filter(Boolean))].sort((a, b) => a.localeCompare(b));
  }, []) ?? [];
}
