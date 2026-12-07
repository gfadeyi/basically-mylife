/**
 * Textes du CV modèle Canva, copiés à l'identique depuis
 * « CV Technicien Support IT - version ATS 1 page (nov. 2026) ».
 * Chaque chaîne sert de `find` exact pour find_and_replace_text dans Canva :
 * si tu modifies le CV modèle sur Canva, mets ce fichier à jour (`npm run cv:sync` le vérifie).
 */
export const MASTER_DESIGN_ID = "DAHbCXog27Y";

/** Nom tel qu'écrit sur le modèle. Les coordonnées (téléphone, e-mail, adresse) restent hors du code : ce fichier part dans le site public. */
export const NOM = "GAËL FADEYI";
export const LIGNE_COORDONNEES = "[Coordonnées : garde celles du modèle]";

export const MASTER = {
  titre:
    "Alternant Technicien Support IT | Support utilisateurs, Systèmes Windows / Linux & Réseaux | 2 jours école / 3 jours entreprise",
  accroche:
    "Étudiant en Bachelor Informatique à l'ESGI Paris, je recherche une alternance de Technicien Support IT (2 jours école / 3 jours entreprise), disponible immédiatement. Formé à l'administration Windows (Active Directory, GPO, PowerShell) et Linux (Debian), aux réseaux Cisco et à la maintenance matérielle, je m'appuie sur une expérience de téléconseiller (20 à 40 dossiers par jour sous SLA) pour assurer le diagnostic, l'assistance aux utilisateurs et la résolution d'incidents.",
  /** Une ligne = un paragraphe du bloc « COMPÉTENCES CLÉS », dans l'ordre du modèle. */
  competences: [
    "Support utilisateurs : diagnostic et résolution d'incidents, suivi de dossiers, respect des SLA",
    "Systèmes : Windows, Linux (Debian), Active Directory, GPO, PowerShell, installation et configuration de postes de travail",
    "Réseaux : Cisco, VLAN, routage inter-VLAN, Port Security, DHCP, DNS, Packet Tracer",
    "Maintenance & Sécurité : maintenance matérielle, dépannage PC et mobiles, sécurisation des données, OSINT",
    "Développement : PHP, SQL/MySQL, HTML, CSS, JavaScript, langage C, Git, notions de Go",
    "Outils : Visual Studio Code, Figma, Pack Office, outils métier SIGMA, ENEDIS, SIMM, Saphir, Kélio",
    "Langues : Anglais (B2), Allemand (niveau scolaire)",
  ],
} as const;

export type SectionId = "experiences" | "projets" | "formation" | "centres_interet";

/**
 * Sections suivantes du CV modèle, dans l'ordre du design et au mot près (lues dans Canva le 07/12/2026).
 * Les coordonnées (téléphone, e-mail, adresse) n'y sont volontairement pas : ce fichier part dans le site web public.
 * Les lignes qui commencent par « - » sont les puces du modèle.
 */
export const SECTIONS: readonly { id: SectionId; titre: string; lignes: readonly string[] }[] = [
  {
    id: "experiences",
    titre: "EXPÉRIENCES PROFESSIONNELLES",
    lignes: [
      "Vendeur | Stradivarius | Paris, France | 04/2026 – Aujourd'hui",
      "- Accueillir et conseiller les clients en magasin",
      "- Réaliser le merchandising et la mise en valeur des produits",
      "- Réaliser les encaissements, la mise en rayon et le réassort",
      "Téléconseiller | Intelcia | Amiens, France | 03/2025 – 07/2025",
      "- Assurer l'assistance et la résolution des demandes clients par téléphone",
      "- Traiter 20 à 40 dossiers par jour avec les outils SIGMA, ENEDIS, SIMM, Saphir et Kélio, dans le respect des SLA",
      "- Suivre les dossiers jusqu'à leur résolution et documenter les cas récurrents",
      "Employé polyvalent | Carrefour | Venette, France | 10/2020 – 04/2025",
      "- Gérer les stocks et assurer la mise en rayon des produits",
      "- Conseiller les clients, réaliser les encaissements et assurer le service à la clientèle",
      "Équipier polyvalent | McDonald's | Marly, France | 12/2019 – 08/2020",
      "Employé de rayon | Carrefour | Vénissieux, France | 06/2019 – 09/2019",
    ],
  },
  {
    id: "projets",
    titre: "PROJETS",
    lignes: [
      "Infrastructures & Réseaux : concevoir des topologies Cisco (VLAN, routage inter-VLAN, Port Security) sur Packet Tracer et matériel physique",
      "Administration & Support : installer des parcs Windows et Linux, configurer DHCP et DNS, diagnostiquer la connectivité, assurer la maintenance matérielle",
      "OSINT (cybersécurité) : réaliser un mini challenge en équipe, rechercher et analyser des informations en sources ouvertes",
      "BibliOccaz (projet annuel) : développer un site de livres d'occasion en PHP/MySQL (catalogue, panier, commandes, points de fidélité, rôles utilisateurs, back-office), sécuriser le code et le mettre en ligne sur biblioccaz.fr (démonstration, hébergement IONOS, nom de domaine)",
    ],
  },
  {
    id: "formation",
    titre: "FORMATION",
    lignes: [
      "Bachelor Informatique | ESGI Paris | 2025 – 2028 (2e année) : administration Windows avancée et PowerShell (Active Directory, GPO), langage C avancé, gestion de projets, développement web (HTML, CSS, PHP, MySQL), Git",
      "DUT GEA, option comptabilité | CNAM Amiens | 2021 – 2024",
    ],
  },
  {
    id: "centres_interet",
    titre: "CENTRES D'INTÉRÊT",
    lignes: ["Informatique et PC (association PC Masters), Basket-ball (tournoi Skolae), Musculation, Jeux vidéo"],
  },
];

/**
 * Faits vérifiables du CV (expériences, projets, formation, centres d'intérêt). Le modèle d'IA n'a le droit
 * de mettre en avant QUE ce qui figure ici ou dans MASTER : aucune compétence inventée.
 */
export const FACTS = SECTIONS.map((s) => `${s.titre}\n${s.lignes.join("\n")}`).join("\n\n");
