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

/**
 * Faut-il envoyer le résumé maintenant ? Heure choisie atteinte, pas encore envoyé aujourd'hui sur cet appareil,
 * et heure postérieure au dernier réglage (`depuis`, ms) : activer à 14 h un résumé de 8 h ne l'envoie pas tout de suite,
 * le régler ensuite sur 18 h l'enverra bien à 18 h.
 */
export function resumeDu(heure: string | undefined, envoyeLe: string | null, today: string, now: Date, depuis?: number | null): boolean {
  if (!heure || envoyeLe === today || !heureAtteinte(heure, now)) return false;
  const [h, m] = heure.split(":").map(Number);
  const prevu = new Date(now); prevu.setHours(h, m, 0, 0);
  return !depuis || prevu.getTime() >= depuis - 60_000; // à la minute près : régler « maintenant » l'envoie
}
