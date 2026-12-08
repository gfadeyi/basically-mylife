// Types du module Carrière. Les champs updatedAt / deleted sont ajoutés par src/core/db.ts (Rec<T>).
import type { ProfileId } from "./profiles";
import type { Entretien, Kit } from "./cv-canva/index.ts";
import type { Debrief } from "./preparation.ts";

export type ApplicationStatus =
  | "a_postuler" | "postule" | "relance" | "entretien" | "offre" | "refuse" | "abandonne";

export type CvStatus = "a_generer" | "apercu_pret" | "valide" | "cree" | "erreur";

export interface ApplicationEvent {
  at: string;                       // ISO
  type: "created" | "status" | "followup" | "note";
  detail: string;
}

export interface RdvEntretien {
  at?: string;                      // AAAA-MM-JJTHH:MM (heure locale)
  questions?: string;               // questions préparées
  notes?: string;                   // notes après l'entretien
  debrief?: Debrief;                // ressenti et leçons, saisis après coup
}

export interface Application {
  id: string;
  company: string;
  position: string;
  url?: string;
  location?: string;
  rhythm?: string;                  // rythme d'alternance, ex. "3 sem. / 1 sem."
  school?: string;
  profile: ProfileId;               // angle de CV : dev | reseau_support | technico_commercial
  status: ApplicationStatus;
  appliedAt?: string;               // AAAA-MM-JJ
  nextFollowupAt?: string;          // AAAA-MM-JJ
  contactName?: string;
  contactEmail?: string;
  notes?: string;
  events: ApplicationEvent[];
  offerId?: string;
  // Réservé au module CV Canva
  cv_design_id?: string;
  cv_url?: string;
  cv_plan?: unknown;
  cv_status?: CvStatus;
  cv_generated_at?: string;
  cv_pdf_url?: string;              // lien de téléchargement Canva (temporaire)
  cv_pdf_at?: string;
  kind?: "offre" | "spontanee";     // absent = offre
  kit?: Kit;                        // message, lettre, contacts, réponses aux questions
  entretien?: Entretien;            // préparation d'entretien (IA)
  rdv?: RdvEntretien;               // fiche d'entretien saisie à la main
  createdAt: string;
  updatedAt?: number;               // posé par src/core/db.ts
}

export type OfferStatus = "new" | "saved" | "ignored" | "converted";

export interface JobOffer {
  id: string;                       // offerId(sourceId, externalId) : UUID déterministe, dédoublonnage naturel
  sourceId: string;
  externalId: string;
  title: string;
  company?: string;
  url?: string;
  location?: string;
  description?: string;             // texte complet (lu par le module CV Canva)
  publishedAt?: string;
  profile?: ProfileId;              // catégorie détectée
  matchedKeywords: string[];
  score: number;
  inIdf: boolean;
  status: OfferStatus;
  fetchedAt: string;
}

export interface JobSource {
  id: string;
  name: string;
  adapter: string;                  // clé dans veille/adapters.ts
  config: Record<string, string>;
  enabled: boolean;
  lastRunAt?: string;
  lastError?: string;
}

export const STATUSES: { id: ApplicationStatus; label: string; color: string }[] = [
  { id: "a_postuler", label: "À postuler", color: "var(--color-muted)" },
  { id: "postule", label: "Postulé", color: "var(--color-sky)" },
  { id: "relance", label: "Relancé", color: "var(--color-amber)" },
  { id: "entretien", label: "Entretien", color: "var(--color-violet)" },
  { id: "offre", label: "Offre reçue", color: "var(--color-lime)" },
  { id: "refuse", label: "Refusé", color: "var(--color-coral)" },
  { id: "abandonne", label: "Abandonné", color: "var(--color-slate)" },
];
export const statusLabel = (s: ApplicationStatus) => STATUSES.find((x) => x.id === s)?.label ?? s;

/** Colonnes du tableau : « Réponse / Refus » regroupe les statuts de fin (le badge de la carte garde le détail). */
export const COLUMNS: { id: ApplicationStatus; label: string; statuses: ApplicationStatus[] }[] = [
  { id: "a_postuler", label: "À postuler", statuses: ["a_postuler"] },
  { id: "postule", label: "Envoyée", statuses: ["postule"] },
  { id: "relance", label: "Relance", statuses: ["relance"] },
  { id: "entretien", label: "Entretien", statuses: ["entretien"] },
  { id: "refuse", label: "Réponse / Refus", statuses: ["offre", "refuse", "abandonne"] },
];
