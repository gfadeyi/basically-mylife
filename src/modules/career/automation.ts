// Règles automatiques du tracker (relances, historique).
import type { Application, ApplicationStatus } from "./types.ts";
import { statusLabel } from "./types.ts";

// Relances : J+7 puis J+14 après l'envoi, ensuite 7 jours après chaque relance.
export const FOLLOWUP_DAYS = 7;
export const SECOND_FOLLOWUP_DAYS = 14;
export const INTERVIEW_SOON_DAYS = 3;

export const today = () => new Date().toLocaleDateString("sv-SE"); // AAAA-MM-JJ en heure locale
export const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString("sv-SE");
};
const nowIso = () => new Date().toISOString();

const CLOSED: ApplicationStatus[] = ["offre", "refuse", "abandonne"];
export const ACTIVE: ApplicationStatus[] = ["postule", "relance", "entretien"];

/** Calcule les champs à modifier quand le statut change. */
export function statusChange(app: Application, next: ApplicationStatus): Partial<Application> {
  if (app.status === next) return {};
  const changes: Partial<Application> = { status: next };
  const events = [...app.events, { at: nowIso(), type: "status" as const, detail: `${statusLabel(app.status)} → ${statusLabel(next)}` }];

  if (next === "postule") {
    changes.appliedAt = app.appliedAt ?? today();
    changes.nextFollowupAt = addDays(changes.appliedAt, FOLLOWUP_DAYS);
  } else if (next === "relance") {
    changes.nextFollowupAt = afterFollowup(app);
  } else if (CLOSED.includes(next)) {
    changes.nextFollowupAt = undefined;
  }
  if (changes.nextFollowupAt && changes.nextFollowupAt !== app.nextFollowupAt)
    events.push({ at: nowIso(), type: "followup", detail: `Relance prévue le ${changes.nextFollowupAt}` });

  changes.events = events;
  return changes;
}

/** Prochaine relance une fois la relance faite : J+14 après l'envoi si c'est encore à venir, sinon dans 7 jours. */
export function afterFollowup(app: Application): string {
  const second = app.appliedAt && addDays(app.appliedAt, SECOND_FOLLOWUP_DAYS);
  return second && second > today() ? second : addDays(today(), FOLLOWUP_DAYS);
}

/** Marque une relance comme faite : passe en "Relancé" et replanifie. */
export const markFollowedUp = (app: Application) =>
  app.status === "relance"
    ? { nextFollowupAt: addDays(today(), FOLLOWUP_DAYS), // déjà relancé une fois : on est après J+14
        events: [...app.events, { at: nowIso(), type: "followup" as const, detail: "Relance effectuée" }] }
    : statusChange(app, "relance");

export function addNote(app: Application, text: string): Partial<Application> {
  return { events: [...app.events, { at: nowIso(), type: "note", detail: text }] };
}

/** Rappel des relances du jour (dues aujourd'hui ou en retard) ; null si aucune. Pur. */
export function ligneRelances(apps: Application[], jour: string): string | null {
  const dues = apps.filter((a) => !!a.nextFollowupAt && ACTIVE.includes(a.status) && a.nextFollowupAt <= jour);
  if (!dues.length) return null;
  const noms = dues.slice(0, 3).map((a) => a.company).join(", ");
  return `${dues.length} ${dues.length > 1 ? "candidatures" : "candidature"} à relancer : ${noms}${dues.length > 3 ? "…" : ""}`;
}

export const isDue = (a: Application, withinDays = 0) =>
  !!a.nextFollowupAt && ACTIVE.includes(a.status) && a.nextFollowupAt <= addDays(today(), withinDays);

/** Entretien prévu entre aujourd'hui et dans `withinDays` jours (date de la fiche d'entretien). */
export const interviewSoon = (a: Application, withinDays = INTERVIEW_SOON_DAYS) =>
  !!a.rdv?.at && !["refuse", "abandonne"].includes(a.status)
  && a.rdv.at.slice(0, 10) >= today() && a.rdv.at.slice(0, 10) <= addDays(today(), withinDays);
