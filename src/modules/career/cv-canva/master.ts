/**
 * Textes du CV modèle Canva, copiés à l'identique depuis
 * « CV Technicien Support IT - version ATS 1 page (nov. 2026) ».
 * Chaque chaîne sert de `find` exact pour find_and_replace_text dans Canva :
 * si tu modifies le CV modèle sur Canva, mets ce fichier à jour (`npm run cv:sync` le vérifie).
 */
export const MASTER_DESIGN_ID = "DAHbCXog27Y";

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

/**
 * Faits vérifiables du CV (expériences, projets, formation). Le modèle d'IA n'a le droit
 * de mettre en avant QUE ce qui figure ici ou dans MASTER : aucune compétence inventée.
 */
export const FACTS = `
EXPÉRIENCES
- Vendeur, Stradivarius, Paris, 04/2026 – aujourd'hui : accueil et conseil clients, merchandising, encaissements, mise en rayon, réassort.
- Téléconseiller, Intelcia, Amiens, 03/2025 – 07/2025 : assistance et résolution des demandes clients par téléphone, 20 à 40 dossiers/jour (SIGMA, ENEDIS, SIMM, Saphir, Kélio) sous SLA, suivi jusqu'à résolution, documentation des cas récurrents.
- Employé polyvalent, Carrefour, Venette, 10/2020 – 04/2025 : gestion des stocks, mise en rayon, conseil client, encaissement.
- Équipier polyvalent McDonald's (2019-2020), Employé de rayon Carrefour (2019).
PROJETS
- Infrastructures & Réseaux : topologies Cisco (VLAN, routage inter-VLAN, Port Security) sur Packet Tracer et matériel physique.
- Administration & Support : parcs Windows et Linux, DHCP, DNS, diagnostic de connectivité, maintenance matérielle.
- OSINT (cybersécurité) : mini challenge en équipe.
- BibliOccaz (projet annuel) : site de livres d'occasion en PHP/MySQL (catalogue, panier, commandes, points de fidélité, rôles utilisateurs, back-office), code sécurisé, en ligne sur biblioccaz.fr (IONOS, nom de domaine).
FORMATION
- Bachelor Informatique, ESGI Paris, 2025 – 2028 (2e année) : Windows avancé et PowerShell (AD, GPO), langage C avancé, gestion de projets, développement web (HTML, CSS, PHP, MySQL), Git.
- DUT GEA option comptabilité, CNAM Amiens (2021 – 2024). Licence STAPS UPJV (2016 – 2019). Bac ES (2016).
CENTRES D'INTÉRÊT : association PC Masters, basket-ball, musculation, jeux vidéo.
`.trim();
