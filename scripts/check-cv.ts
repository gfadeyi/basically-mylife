// Vérifie le CV complet à copier (sans réseau) : node --experimental-strip-types scripts/check-cv.ts
import assert from "node:assert/strict";
import { cvComplet, MARQUE_AJOUT, MARQUE_VERIFIER } from "../src/modules/career/cv-canva/apercu.ts";
import { LIGNE_COORDONNEES, MASTER, NOM, SECTIONS } from "../src/modules/career/cv-canva/master.ts";
import { detecterAjouts, LIMITES, PlanInvalideError, planDepuisReponse, promptManuel, type PlanCv } from "../src/modules/career/cv-canva/plan.ts";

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
// le nom du modèle en tête, puis le rappel des coordonnées, sans téléphone ni e-mail (le fichier part dans le site public)
assert.deepEqual(lignes.slice(0, 2), [NOM, LIGNE_COORDONNEES]);
assert.doesNotMatch(cv, /@|\d{2} \d{2} \d{2} \d{2}|Vitry/);
// formation : ni bac ni licence STAPS
assert.doesNotMatch(cv, /STAPS|Baccalauréat/);
// un ancien plan sans suggestions reste lisible
assert.doesNotThrow(() => cvComplet({ adaptation: { ...plan.adaptation, suggestions: undefined } } as unknown as PlanCv));

// détection locale : un outil absent du CV est signalé, un fait du CV ne l'est pas
assert.ok(detecterAjouts("Gestion des tickets sous ServiceNow", "").length > 0);
assert.equal(detecterAjouts("Active Directory et PowerShell", "").length, 0);
// limites inchangées
assert.deepEqual([LIMITES.accroche, LIMITES.ligneCourte, LIMITES.ligneLongue], [480, 115, 130]);
assert.equal(MASTER.competences.length, 7);

// mode secours : prompt complet, puis réponse collée validée comme une réponse Gemini
const offre = "Alternance technicien support. Outils : ServiceNow, Active Directory.";
const prompt = promptManuel(offre, "reseau_support");
for (const attendu of [MASTER.titre, SECTIONS[0].lignes[0], offre, "Tu n'inventes rien", "480", "a_verifier", "UNIQUEMENT avec un objet JSON", "\"suggestions\""])
  assert.ok(prompt.includes(attendu), `prompt sans : ${attendu}`);
assert.ok(prompt.includes(`NOM: ${NOM}\n${LIGNE_COORDONNEES}`));
assert.doesNotMatch(prompt, /STAPS|Baccalauréat|@live|\d{2} \d{2} \d{2} \d{2}/);
const reponse = {
  categorie: "reseau_support", entreprise: "ACME", poste: "Technicien support", mots_cles_offre: ["ServiceNow"],
  mots_cles_couverts: [], mots_cles_absents: ["ServiceNow"], titre: MASTER.titre, accroche: MASTER.accroche,
  competences: [...MASTER.competences],
  suggestions: [{ section: "competences", texte: "Ticketing : ServiceNow", a_verifier: false }], remarques: "RAS",
};
const colle = planDepuisReponse("Voici le JSON :\n```json\n" + JSON.stringify(reponse) + "\n```", offre);
assert.equal(colle.adaptation.suggestions[0].a_verifier, true, "le contrôle de l'appli doit marquer ServiceNow « à vérifier »");
assert.ok(cvComplet(colle).includes(`${MARQUE_AJOUT} Ticketing : ServiceNow ${MARQUE_VERIFIER}`));
assert.throws(() => planDepuisReponse("pas de json", offre), PlanInvalideError);
assert.throws(() => planDepuisReponse(JSON.stringify({ ...reponse, competences: ["une seule"] }), offre), /Hors limites/);
assert.throws(() => planDepuisReponse(JSON.stringify({ ...reponse, titre: 3 }), offre), /Format incorrect/);

console.log("CV complet : OK");
