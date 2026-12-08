// Inscription sur invitation : règles partagées par l'appli et la fonction serveur « inscription ». Pur, testé par check-hub.

/** Alphabet des codes : sans I, O, 0 ni 1 (faciles à confondre à la lecture). */
export const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** « abcd-efgh » -> « ABCDEFGH » ; null si ce n'est pas un code possible. */
export function normaliserCode(saisie: string): string | null {
  const c = saisie.toUpperCase().replace(/[\s-]/g, "");
  return c.length === 8 && [...c].every((x) => ALPHABET.includes(x)) ? c : null;
}

/** Code aléatoire de 8 caractères (40 bits : impossible à deviner en essayant). */
export function nouveauCode(aleatoire: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  return [...aleatoire(8)].map((b) => ALPHABET[b % ALPHABET.length]).join(""); // 256 % 32 = 0 : pas de biais
}

/** Affichage « ABCD-EFGH ». */
export const afficherCode = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`;

export interface DemandeInscription { email: string; password: string; code: string }

/** Erreur à montrer, ou null si la demande peut partir. Les mêmes règles sont revérifiées côté serveur. */
export function verifierInscription(d: Partial<DemandeInscription>): string | null {
  if (typeof d.email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) return "Adresse e-mail invalide.";
  if (typeof d.password !== "string" || d.password.length < 10) return "Mot de passe trop court : 10 caractères au moins.";
  if (d.password.length > 72) return "Mot de passe trop long : 72 caractères au plus.";
  if (typeof d.code !== "string" || !normaliserCode(d.code)) return "Code d'invitation invalide : 8 lettres ou chiffres.";
  return null;
}
