// Résumé du jour : règles pures, testées par scripts/check-hub.ts.

export const pluriel = (n: number, un: string, plusieurs = `${un}s`) => `${n} ${n > 1 ? plusieurs : un}`;

/** « 07:30 » atteint à `now` (heure locale) ? */
export function heureAtteinte(heure: string, now: Date): boolean {
  const m = /^(\d{2}):(\d{2})$/.exec(heure);
  if (!m) return false;
  return now.getHours() * 60 + now.getMinutes() >= Number(m[1]) * 60 + Number(m[2]);
}

/** Corps de la notification à partir des lignes des modules ; null si aucun module n'a rien à dire. */
export function composerResume(lignes: (string | null | undefined)[]): string | null {
  const ok = lignes.filter((l): l is string => !!l && !!l.trim());
  return ok.length ? ok.join("\n") : null;
}

/** Faut-il envoyer le résumé maintenant ? (heure choisie, atteinte, pas encore envoyé aujourd'hui sur cet appareil) */
export const resumeDu = (heure: string | undefined, envoyeLe: string | null, today: string, now: Date) =>
  !!heure && envoyeLe !== today && heureAtteinte(heure, now);
