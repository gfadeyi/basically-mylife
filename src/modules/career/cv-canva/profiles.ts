import { MASTER } from "./master.ts";

export type Categorie = "dev" | "reseau_support" | "technico_commercial";

export interface Profil {
  id: Categorie;
  libelle: string;
  titre: string;
  accroche: string;
  /** Les 7 lignes du bloc compétences, réordonnées / reformulées pour ce profil (même nombre de lignes que le modèle). */
  competences: string[];
}

const RYTHME = "2 jours école / 3 jours entreprise";
const [support, systemes, reseaux, maintenance, dev, outils, langues] = MASTER.competences;
/** Version sur une seule ligne de « Systèmes », pour les profils qui ont déjà une autre ligne longue. */
const SYSTEMES_COURT = "Systèmes : Windows, Linux (Debian), Active Directory, PowerShell, configuration de postes";

/**
 * Trois angles de départ. Tout vient de faits présents dans le CV (master.ts),
 * seuls l'ordre et l'insistance changent. L'IA affine ensuite selon l'offre.
 */
export const PROFILS: Record<Categorie, Profil> = {
  reseau_support: {
    id: "reseau_support",
    libelle: "Réseau & Système / Support IT",
    titre: MASTER.titre,
    accroche: MASTER.accroche,
    competences: [...MASTER.competences],
  },
  dev: {
    id: "dev",
    libelle: "Développement web / full-stack",
    titre: `Alternant Développeur Web Full-Stack | PHP, JavaScript, SQL/MySQL, Git | ${RYTHME}`,
    accroche:
      "Étudiant en Bachelor Informatique à l'ESGI Paris, je recherche une alternance de développeur web full-stack (2 jours école / 3 jours entreprise), disponible immédiatement. J'ai conçu et mis en ligne BibliOccaz (biblioccaz.fr), un site e-commerce de livres d'occasion en PHP/MySQL avec panier, commandes, rôles utilisateurs et back-office. Je développe en PHP, JavaScript, HTML/CSS, SQL et C avec Git, sur une base solide en systèmes et réseaux.",
    competences: [
      "Développement : PHP, SQL/MySQL, HTML, CSS, JavaScript, langage C, Git, notions de Go",
      "Projet web : BibliOccaz, site e-commerce PHP/MySQL en ligne (panier, commandes, back-office, IONOS)",
      "Outils : Visual Studio Code, Figma, Git, Pack Office",
      systemes,
      reseaux,
      maintenance,
      langues,
    ],
  },
  technico_commercial: {
    id: "technico_commercial",
    libelle: "Technico-commercial / Vente IT",
    titre: `Alternant Technico-commercial IT | Conseil client, vente & support technique | ${RYTHME}`,
    accroche:
      "Étudiant en Bachelor Informatique à l'ESGI Paris, je recherche une alternance de technico-commercial IT (2 jours école / 3 jours entreprise), disponible immédiatement. Vendeur en magasin chez Stradivarius et ancien téléconseiller (20 à 40 dossiers par jour sous SLA), je sais accueillir, conseiller et convaincre un client. Formé aux systèmes Windows / Linux, aux réseaux et au développement web, je traduis un besoin client en solution technique adaptée.",
    competences: [
      "Relation client & vente : accueil et conseil, vente en magasin, encaissement, traitement de 20 à 40 dossiers par jour sous SLA",
      support,
      SYSTEMES_COURT,
      reseaux,
      dev,
      outils,
      langues,
    ],
  },
};
