// Profils / angles de candidature. Le contenu du CV de chaque angle est dans le CV modèle du compte (Mon CV).
import type { Categorie } from "./cv-canva/index.ts";

export type ProfileId = Categorie;

export interface Profile {
  id: ProfileId;
  label: string;
  short: string;
  color: string;         // couleur du badge (variables du thème)
  keywords: string[];    // mots-clés (sans accents, minuscules) pour classer une offre
}

export const PROFILES: Record<ProfileId, Profile> = {
  dev: {
    id: "dev",
    label: "Développement web / full-stack",
    short: "Dev",
    color: "var(--color-sky)",
    keywords: ["developpeur", "developpement", "full-stack", "fullstack", "full stack", "front-end", "frontend",
      "back-end", "backend", "web", "php", "javascript", "typescript", "react", "vue", "angular", "symfony",
      "laravel", "node", "sql", "mysql", "api", "logiciel", "application", "html", "css", "git"],
  },
  reseau_support: {
    id: "reseau_support",
    label: "Réseau & système / support IT",
    short: "Réseau/Support",
    color: "var(--color-lime)",
    keywords: ["reseau", "reseaux", "systeme", "systemes", "administrateur", "admin sys", "support",
      "helpdesk", "help desk", "service desk", "technicien", "proximite", "infrastructure", "windows server",
      "active directory", "cisco", "tssr", "tisr", "assistance", "maintenance", "parc informatique",
      "deploiement", "n1", "n2", "glpi", "virtualisation", "cybersecurite"],
  },
  technico_commercial: {
    id: "technico_commercial",
    label: "Technico-commercial / vente IT",
    short: "Techno-co",
    color: "var(--color-coral)",
    keywords: ["technico-commercial", "technico commercial", "commercial", "vente", "vendeur", "business developer",
      "business development", "conseiller", "account", "charge de clientele", "relation client", "avant-vente",
      "presales", "retail", "magasin", "prospection", "negociation", "customer success", "sedentaire"],
  },
};

export const PROFILE_LIST = Object.values(PROFILES);
