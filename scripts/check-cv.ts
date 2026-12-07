// Vérifie le CV complet à copier (sans réseau) : node --experimental-strip-types scripts/check-cv.ts
import assert from "node:assert/strict";
import { cvComplet, MARQUE_AJOUT, MARQUE_VERIFIER } from "../src/modules/career/cv-canva/apercu.ts";
import { MASTER, SECTIONS } from "../src/modules/career/cv-canva/master.ts";
import { detecterAjouts, LIMITES, type PlanCv } from "../src/modules/career/cv-canva/plan.ts";

const plan = {
  adaptation: {
    titre: "Titre adapté", accroche: "Accroche adaptée", competences: ["C1", "C2", "C3", "C4", "C5", "C6", "C7"],
    suggestions: [
      { section: "experiences", texte: "Téléconseiller Intelcia : support niveau 1", a_verifier: false },
      { section: "competences", texte: "Outils : ServiceNow", a_verifier: true },
    ],
  },
} as unknown as PlanCv;
const cv = cvComplet(plan);
const lignes = cv.split("\n");

// ordre du modèle : titre, profil, compétences, puis les sections recopiées
const ordre = ["Titre adapté", "PROFIL PROFESSIONNEL", "COMPÉTENCES CLÉS", ...SECTIONS.map((s) => s.titre)].map((t) => lignes.indexOf(t));
assert.ok(ordre.every((i, k) => i >= 0 && (k === 0 || i > ordre[k - 1])), `ordre des sections : ${ordre}`);
// ce qui ne change pas est recopié tel quel
for (const s of SECTIONS) for (const l of s.lignes) assert.ok(lignes.includes(l), `ligne manquante : ${l}`);
// suggestions marquées, dans leur section, « à vérifier » si besoin
const ajoutExp = lignes.indexOf(`${MARQUE_AJOUT} Téléconseiller Intelcia : support niveau 1`);
assert.ok(ajoutExp > lignes.indexOf("EXPÉRIENCES PROFESSIONNELLES") && ajoutExp < lignes.indexOf("PROJETS"));
assert.ok(lignes.includes(`${MARQUE_AJOUT} Outils : ServiceNow ${MARQUE_VERIFIER}`));
// pas de coordonnées dans le texte (le fichier part dans le site public)
assert.doesNotMatch(cv, /@|\d{2} \d{2} \d{2} \d{2}/);
// un ancien plan sans suggestions reste lisible
assert.doesNotThrow(() => cvComplet({ adaptation: { ...plan.adaptation, suggestions: undefined } } as unknown as PlanCv));

// détection locale : un outil absent du CV est signalé, un fait du CV ne l'est pas
assert.ok(detecterAjouts("Gestion des tickets sous ServiceNow", "").length > 0);
assert.equal(detecterAjouts("Active Directory et PowerShell", "").length, 0);
// limites inchangées
assert.deepEqual([LIMITES.accroche, LIMITES.ligneCourte, LIMITES.ligneLongue], [480, 115, 130]);
assert.equal(MASTER.competences.length, 7);

console.log("CV complet : OK");
