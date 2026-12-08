// CV modèle de chaque compte (rien de personnel dans le code) : saisi ou importé dans Carrière → Mon CV,
// rangé dans career_settings (id « cv-modele ») et envoyé à la fonction cv-adapt avec chaque demande.
import { z } from "zod";

export type Categorie = "dev" | "reseau_support" | "technico_commercial";
export const CATEGORIES: Categorie[] = ["dev", "reseau_support", "technico_commercial"];
export const LIBELLES: Record<Categorie, string> = {
  dev: "Développement web / full-stack",
  reseau_support: "Réseau & Système / Support IT",
  technico_commercial: "Technico-commercial / Vente IT",
};
export const SECTION_IDS = ["experiences", "projets", "formation", "centres_interet"] as const;
export type SectionId = (typeof SECTION_IDS)[number];
export const TITRES_SECTIONS: Record<SectionId, string> = {
  experiences: "EXPÉRIENCES PROFESSIONNELLES", projets: "PROJETS", formation: "FORMATION", centres_interet: "CENTRES D'INTÉRÊT",
};

const texte = (max: number) => z.string().trim().max(max);
const lignes = z.array(texte(400)).max(40);
const ProfilSchema = z.object({ titre: texte(200), accroche: texte(800), competences: lignes });

/** Validé à l'import et par la fonction cv-adapt (frontière de confiance) ; tailles bornées pour le prompt. */
export const ModeleCvSchema = z.object({
  designId: z.string().trim().regex(/^[A-Za-z0-9_-]{0,40}$/).default(""),
  nom: texte(80).min(1),
  coordonnees: texte(200).default(""),
  /** Situation en une phrase (formation, rythme, disponibilité) : remplace ce que les consignes disaient en dur. */
  contexte: texte(400).default(""),
  titre: texte(200).min(1),
  accroche: texte(800).min(1),
  competences: lignes.min(1),
  sections: z.array(z.object({ id: z.enum(SECTION_IDS), titre: texte(80), lignes })).max(SECTION_IDS.length)
    .refine((s) => new Set(s.map((x) => x.id)).size === s.length, "une section en double").default([]),
  profils: z.object({ dev: ProfilSchema, reseau_support: ProfilSchema, technico_commercial: ProfilSchema }).partial().default({}),
});
export type ModeleCv = z.infer<typeof ModeleCvSchema>;
export type Profil = z.infer<typeof ProfilSchema>;

/** Angle de départ pour une catégorie : celui du modèle s'il existe, sinon le CV de base. */
export const profil = (m: ModeleCv, c: Categorie): Profil => m.profils[c] ?? { titre: m.titre, accroche: m.accroche, competences: m.competences };

/**
 * Le plan a-t-il été fait sur ce CV ? Ses remplacements doivent retrouver leurs textes d'origine dans le modèle
 * (sinon le texte à copier mélangerait deux versions du CV : il faut refaire l'aperçu).
 */
export const planCompatible = (p: { adaptation: { competences: string[] }; edits: { find: string }[] }, m: ModeleCv) => {
  const textes = new Set([m.titre, m.accroche, ...m.competences]);
  return p.adaptation.competences.length === m.competences.length && p.edits.every((e) => e.find.startsWith("⟦") || textes.has(e.find));
};

/** Faits vérifiables (sections du CV) : l'IA ne met en avant que ce qui figure ici ou dans le CV de base. */
export const faits = (m: ModeleCv) => m.sections.map((s) => `${s.titre}\n${s.lignes.join("\n")}`).join("\n\n");
