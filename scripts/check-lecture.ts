// Import d'un CV quelconque dans Mon CV (sans réseau) : node --experimental-strip-types scripts/check-lecture.ts
import assert from "node:assert/strict";
import { controler, decouperParTitres, depuisStructure, limitesCompetences } from "../src/modules/career/cv-canva/lecture.ts";
import { sansMarkdown } from "../src/modules/career/extraction.ts";

// CV fictif tel que pdf.js ou mammoth le rendent : lignes coupées par la mise en page, puces, titres en capitales
const TEXTE = `CAMILLE EXEMPLE
Alternante Technicienne Support IT | Windows & Réseaux
Lyon • 06 00 00 00 00 • camille@exemple.test
linkedin.com/in/camille-exemple
PROFIL
Étudiante en BTS SIO, je recherche une alternance
de technicienne support.
COMPÉTENCES CLÉS
Systèmes : Windows, Active Directory,
installation de postes
Réseaux : VLAN, DHCP
Expérience professionnelle
Hôtesse d'accueil | Boutique Exemple | 2024
• Accueillir les clients
• Gérer la caisse
FORMATION
BTS SIO | Lycée Exemple | 2024 – 2026
Langues
Anglais (B1)
Centres d'intérêt
Escalade, photo`;

const b = decouperParTitres(TEXTE);
assert.equal(b.nom, "CAMILLE EXEMPLE");
assert.equal(b.titre, "Alternante Technicienne Support IT | Windows & Réseaux");
assert.equal(b.coordonnees, "Lyon • 06 00 00 00 00 • camille@exemple.test • linkedin.com/in/camille-exemple");
assert.equal(b.accroche, "Étudiante en BTS SIO, je recherche une alternance de technicienne support.");
assert.deepEqual(b.competences, ["Systèmes : Windows, Active Directory, installation de postes", "Réseaux : VLAN, DHCP", "Langues : Anglais (B1)"]);
assert.deepEqual(b.sections.map((s) => [s.id, s.titre]), [["experiences", "EXPÉRIENCE PROFESSIONNELLE"], ["formation", "FORMATION"], ["centres_interet", "CENTRES D'INTÉRÊT"]]);
assert.deepEqual(b.sections[0].lignes, ["Hôtesse d'accueil | Boutique Exemple | 2024", "- Accueillir les clients", "- Gérer la caisse"]);
assert.deepEqual(controler(b), {});

// sans titres reconnus : rien n'est deviné, les champs restent vides et sont signalés
const vide = decouperParTitres("Un texte sans aucune structure");
assert.equal(vide.accroche, "");
assert.deepEqual(Object.keys(controler(vide)).sort(), ["accroche", "competences", "titre"]);

// réponse de l'IA : ce qui n'est pas dans le texte (même reformulé) est retiré et signalé
const r = depuisStructure({
  nom: "CAMILLE EXEMPLE", coordonnees: "Lyon • 06 00 00 00 00 • camille@exemple.test", titre: "Technicienne réseau senior",
  accroche: "Étudiante en BTS SIO, je recherche une alternance de technicienne support.",
  competences: ["Systèmes : Windows, Active Directory, installation de postes", "Cloud : AWS, Azure"],
  sections: [{ id: "experiences", titre: "Expérience professionnelle", lignes: ["- Accueillir les clients", "- Piloter une équipe de 10 personnes"] }],
}, TEXTE);
assert.equal(r.m.titre, "");
assert.deepEqual(r.m.competences, ["Systèmes : Windows, Active Directory, installation de postes"]);
assert.deepEqual(r.m.sections[0].lignes, ["- Accueillir les clients"]);
assert.deepEqual(Object.keys(r.alertes).sort(), ["competences", "experiences", "titre"]);
assert.match(controler(r.m, r.alertes).titre!, /introuvable/);
// titre de section inventé : remplacé par le titre par défaut
const t = depuisStructure({ nom: "", coordonnees: "", titre: "", accroche: "", competences: [],
  sections: [{ id: "experiences", titre: "MISSIONS ET RÉALISATIONS", lignes: ["- Accueillir les clients"] }] }, TEXTE);
assert.equal(t.m.sections[0].titre, "EXPÉRIENCES PROFESSIONNELLES");
// nom trop long (en-tête mal lu) : signalé avant l'enregistrement
assert.match(controler({ ...b, nom: "x".repeat(81) }).nom!, /trop long/);

// limites des compétences : 7 lignes, ≤ 115 caractères, une seule jusqu'à 130
const l = (n: number) => "x".repeat(n);
assert.equal(limitesCompetences([l(115), l(130), l(100)]), null);
assert.match(limitesCompetences(Array(8).fill("a"))!, /8 lignes/);
assert.match(limitesCompetences([l(131)])!, /trop longue/);
assert.match(limitesCompetences([l(116), l(120)])!, /une seule/);

assert.equal(sansMarkdown("## Compétences\n- **Systèmes** : Windows\n[GitHub](https://github.com/x)"), "Compétences\n- Systèmes : Windows\nGitHub https://github.com/x");
console.log("check-lecture : OK");
