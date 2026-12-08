// Statistiques, entonnoir, objectif de la semaine et modèles de messages. Fonctions pures, testées par scripts/check-carriere.ts.
import type { Application, ApplicationStatus } from "./types.ts";
import { STATUSES } from "./types.ts";
import { addDays } from "./automation.ts";

// Étape atteinte : 0 créée, 1 envoyée, 2 entretien, 3 offre
const RANK: Partial<Record<ApplicationStatus, number>> = { postule: 1, relance: 1, entretien: 2, offre: 3 };
const byLabel = new Map(STATUSES.map((s) => [s.label, s.id]));

/** Étape la plus avancée qu'une candidature a atteinte, même si elle est refusée depuis (historique des statuts). */
export function etapeAtteinte(a: Pick<Application, "status" | "events" | "rdv" | "appliedAt">): number {
  let r = RANK[a.status] ?? 0;
  if (a.appliedAt) r = Math.max(r, 1);
  if (a.rdv?.at) r = Math.max(r, 2);
  for (const e of a.events ?? []) {
    if (e.type !== "status") continue;
    const to = byLabel.get(e.detail.split("→").pop()!.trim());
    if (to) r = Math.max(r, RANK[to] ?? 0);
  }
  return r;
}

export function entonnoir(apps: Application[]) {
  const ranks = apps.map(etapeAtteinte);
  const steps = [
    { label: "Candidatures", n: apps.length },
    { label: "Envoyées", n: ranks.filter((r) => r >= 1).length },
    { label: "Entretiens", n: ranks.filter((r) => r >= 2).length },
    { label: "Offres", n: ranks.filter((r) => r >= 3).length },
  ];
  // taux de passage depuis l'étape précédente
  return steps.map((s, i) => ({ ...s, taux: i && steps[i - 1].n ? Math.round((s.n / steps[i - 1].n) * 100) : null }));
}

export const lundi = (iso: string) => addDays(iso, -((new Date(`${iso}T12:00:00`).getDay() + 6) % 7));

/** Envois par semaine (lundi), sur les `n` dernières semaines jusqu'à celle de `today`. */
export function envoisParSemaine(apps: Pick<Application, "appliedAt">[], today: string, n = 8) {
  const last = lundi(today);
  const weeks = Array.from({ length: n }, (_, i) => addDays(last, -7 * (n - 1 - i)));
  return weeks.map((w) => ({ semaine: w, n: apps.filter((a) => a.appliedAt && a.appliedAt >= w && a.appliedAt < addDays(w, 7)).length }));
}

/** Fil d'activité : tous les événements de toutes les candidatures, du plus récent au plus ancien. */
export function filActivite(apps: Application[], limit = 50) {
  return apps
    .flatMap((a) => (a.events ?? []).map((e) => ({ ...e, appId: a.id, company: a.company, position: a.position })))
    .sort((x, y) => y.at.localeCompare(x.at))
    .slice(0, limit);
}

// ---------- Modèles ----------

export type ModeleKind = "lettre" | "relance" | "remerciement";
export interface Modele { kind: ModeleKind; name: string; subject?: string; body: string }

export const VARIABLES = ["candidature", "entreprise", "poste", "contact", "date_envoi", "lieu"] as const;

/**
 * Remplace les variables ; une variable inconnue reste telle quelle.
 * {candidature} : « ma candidature au poste de X en alternance », ou « ma candidature spontanée en alternance ».
 * Sans contact, « Bonjour {contact}, » devient « Bonjour, » ; sans date d'envoi, « , envoyée le {date_envoi} » disparaît.
 */
export function remplir(texte: string, a: Partial<Application>): string {
  const fr = (iso?: string) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : "");
  const v: Record<string, string> = {
    candidature: a.kind === "spontanee" ? "ma candidature spontanée en alternance" : `ma candidature au poste de ${a.position ?? ""} en alternance`,
    entreprise: a.company ?? "",
    poste: a.position ?? "",
    contact: a.contactName ? a.contactName.replace(/\s*\(.*\)$/, "") : "",
    date_envoi: fr(a.appliedAt),
    lieu: a.location ?? "",
  };
  return texte
    .replace(/Bonjour \{contact\},/g, () => (v.contact ? `Bonjour ${v.contact},` : "Bonjour,"))
    .replace(/,?\s*(?:envoyée\s+)?le \{date_envoi\}/g, (m) => (v.date_envoi ? m : ""))
    .replace(/\{(\w+)\}/g, (m, k: string) => (k in v ? v[k] : m));
}

/** Modèles proposés tant que l'utilisateur n'a pas écrit les siens (génériques : rien de personnel). */
export const MODELES_DEFAUT: Modele[] = [
  {
    kind: "relance", name: "Première relance", subject: "Relance : candidature en alternance – {entreprise}",
    body: "Bonjour {contact},\n\nJe me permets de revenir vers vous concernant {candidature}, envoyée le {date_envoi}.\n\nToujours motivé par {entreprise}, je reste disponible pour un échange afin de vous présenter mon parcours.\n\nJe vous remercie pour votre retour et vous souhaite une bonne journée.\n\nBien cordialement,",
  },
  {
    kind: "relance", name: "Deuxième relance", subject: "Nouvelle relance : candidature en alternance – {entreprise}",
    body: "Bonjour {contact},\n\nJe reviens vers vous au sujet de {candidature} chez {entreprise}. Je reste très intéressé et disponible pour un échange, même court, à votre convenance.\n\nSi le poste a déjà été pourvu, je vous serais reconnaissant de me le faire savoir.\n\nBien cordialement,",
  },
  {
    kind: "remerciement", name: "Remerciement après entretien", subject: "Merci pour notre échange – {poste}",
    body: "Bonjour {contact},\n\nMerci pour le temps que vous m'avez accordé lors de notre entretien pour le poste de {poste}. Notre échange a confirmé mon envie de rejoindre {entreprise}.\n\nJe reste à votre disposition pour toute information complémentaire.\n\nBien cordialement,",
  },
  {
    kind: "lettre", name: "Lettre de motivation (trame)", subject: "Candidature en alternance – {poste}",
    body: "Madame, Monsieur,\n\nActuellement en formation, je souhaite rejoindre {entreprise} en alternance au poste de {poste}.\n\n[Ce qui vous attire chez {entreprise} : un projet, un produit, une valeur précise.]\n\n[Une expérience ou un projet qui montre que vous savez faire ce que demande l'offre.]\n\n[Ce que vous apporterez à l'équipe dès les premières semaines.]\n\nJe serais heureux d'échanger avec vous lors d'un entretien.\n\nVeuillez agréer, Madame, Monsieur, mes salutations distinguées.",
  },
];
