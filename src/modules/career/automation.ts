// Règles automatiques du tracker (relances, historique).
import type { Application, ApplicationStatus } from "./types";
import { statusLabel } from "./types";

// Hypothèse : relance 7 jours après l'envoi, puis 7 jours après chaque relance.
export const FOLLOWUP_DAYS = 7;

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
    changes.nextFollowupAt = addDays(today(), FOLLOWUP_DAYS);
  } else if (CLOSED.includes(next)) {
    changes.nextFollowupAt = undefined;
  }
  if (changes.nextFollowupAt && changes.nextFollowupAt !== app.nextFollowupAt)
    events.push({ at: nowIso(), type: "followup", detail: `Relance prévue le ${changes.nextFollowupAt}` });

  changes.events = events;
  return changes;
}

/** Marque une relance comme faite : passe en "Relancé" et replanifie. */
export const markFollowedUp = (app: Application) =>
  app.status === "relance"
    ? { nextFollowupAt: addDays(today(), FOLLOWUP_DAYS),
        events: [...app.events, { at: nowIso(), type: "followup" as const, detail: "Relance effectuée" }] }
    : statusChange(app, "relance");

export function addNote(app: Application, text: string): Partial<Application> {
  return { events: [...app.events, { at: nowIso(), type: "note", detail: text }] };
}

export const isDue = (a: Application, withinDays = 0) =>
  !!a.nextFollowupAt && ACTIVE.includes(a.status) && a.nextFollowupAt <= addDays(today(), withinDays);
