import type { ModeleCv } from "./modele.ts";

/** CV fictif : sert aux tests et d'exemple de format (aucune personne réelle). */
export const EXEMPLE: ModeleCv = {
  designId: "",
  nom: "CAMILLE EXEMPLE",
  coordonnees: "[Coordonnées : garde celles du modèle]",
  contexte: "Étudiante en BTS SIO, en recherche d'alternance au rythme 1 semaine école / 2 semaines entreprise.",
  titre: "Alternante Technicienne Support IT | Support utilisateurs, Windows & Réseaux | 1 semaine école / 2 semaines entreprise",
  accroche: "Étudiante en BTS SIO, je recherche une alternance de technicienne support. Formée à Windows, Active Directory et PowerShell, je m'appuie sur une expérience en accueil client pour diagnostiquer et résoudre les incidents.",
  competences: [
    "Support utilisateurs : diagnostic et résolution d'incidents, suivi de tickets",
    "Systèmes : Windows, Active Directory, PowerShell",
    "Réseaux : VLAN, DHCP, DNS, Packet Tracer",
    "Maintenance : dépannage PC, installation de postes",
    "Développement : HTML, CSS, PHP, SQL, Git",
    "Outils : Pack Office, GLPI",
    "Langues : Anglais (B1)",
  ],
  sections: [
    { id: "experiences", titre: "EXPÉRIENCES PROFESSIONNELLES", lignes: ["Hôtesse d'accueil | Boutique Exemple | 2024 – 2025", "- Accueillir et orienter les clients"] },
    { id: "formation", titre: "FORMATION", lignes: ["BTS SIO | Lycée Exemple | 2025 – 2027"] },
  ],
  profils: {},
};
