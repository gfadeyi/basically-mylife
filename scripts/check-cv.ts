// Vérifie le CV complet à copier (sans réseau) : node --experimental-strip-types scripts/check-cv.ts
import assert from "node:assert/strict";
import { cvComplet, MARQUE_AJOUT, MARQUE_VERIFIER } from "../src/modules/career/cv-canva/apercu.ts";
import { EXEMPLE as M } from "../src/modules/career/cv-canva/exemple.ts";
import { ModeleCvSchema, planCompatible } from "../src/modules/career/cv-canva/modele.ts";
import { detecterAjouts, LIMITES, PlanInvalideError, planDepuisReponse, promptManuel, type PlanCv } from "../src/modules/career/cv-canva/plan.ts";

const plan = {
  adaptation: {
    titre: "Titre adapté", accroche: "Accroche adaptée", competences: ["C1", "C2", "C3", "C4", "C5", "C6", "C7"],
    suggestions: [
      { section: "experiences", texte: "Hôtesse d'accueil Boutique Exemple : support niveau 1", a_verifier: false },
      { section: "competences", texte: "Outils : ServiceNow", a_verifier: true },
    ],
  },
} as unknown as PlanCv;
const cv = cvComplet(plan, M);
const lignes = cv.split("\n");

// ordre du modèle : titre, profil, compétences, puis les sections recopiées
const ordre = ["Titre adapté", "PROFIL PROFESSIONNEL", "COMPÉTENCES CLÉS", ...M.sections.map((s) => s.titre)].map((t) => lignes.indexOf(t));
assert.ok(ordre.every((i, k) => i >= 0 && (k === 0 || i > ordre[k - 1])), `ordre des sections : ${ordre}`);
// ce qui ne change pas est recopié tel quel
for (const s of M.sections) for (const l of s.lignes) assert.ok(lignes.includes(l), `ligne manquante : ${l}`);
// suggestions marquées, dans leur section, « à vérifier » si besoin
const ajoutExp = lignes.indexOf(`${MARQUE_AJOUT} Hôtesse d'accueil Boutique Exemple : support niveau 1`);
assert.ok(ajoutExp > lignes.indexOf("EXPÉRIENCES PROFESSIONNELLES") && ajoutExp < lignes.indexOf("FORMATION"));
assert.ok(lignes.includes(`${MARQUE_AJOUT} Outils : ServiceNow ${MARQUE_VERIFIER}`));
// le nom du modèle en tête, puis sa ligne de coordonnées
assert.deepEqual(lignes.slice(0, 2), [M.nom, M.coordonnees]);
// un ancien plan sans suggestions reste lisible
assert.doesNotThrow(() => cvComplet({ adaptation: { ...plan.adaptation, suggestions: undefined } } as unknown as PlanCv, M));

// détection locale : un outil absent du CV est signalé, un fait du CV ne l'est pas
assert.ok(detecterAjouts("Gestion des tickets sous ServiceNow", "", M).length > 0);
assert.equal(detecterAjouts("Active Directory et PowerShell", "", M).length, 0);
// limites inchangées
assert.deepEqual([LIMITES.accroche, LIMITES.ligneCourte, LIMITES.ligneLongue], [480, 115, 130]);
assert.equal(M.competences.length, 7);

// mode secours : prompt complet, puis réponse collée validée comme une réponse Gemini
const offre = "Alternance technicien support. Outils : ServiceNow, Active Directory.";
const prompt = promptManuel(offre, M, "reseau_support");
for (const attendu of [M.titre, M.sections[0].lignes[0], M.contexte, offre, "Tu n'inventes rien", "480", "a_verifier", "UNIQUEMENT avec un objet JSON", "\"suggestions\""])
  assert.ok(prompt.includes(attendu), `prompt sans : ${attendu}`);
assert.ok(prompt.includes(`NOM: ${M.nom}\n${M.coordonnees}`));
// rien de propre à un vrai candidat dans les consignes : tout vient du modèle
assert.doesNotMatch(prompt, /ESGI|Intelcia|Stradivarius|2 jours école/);
const reponse = {
  categorie: "reseau_support", entreprise: "ACME", poste: "Technicien support", mots_cles_offre: ["ServiceNow"],
  mots_cles_couverts: [], mots_cles_absents: ["ServiceNow"], titre: M.titre, accroche: M.accroche,
  competences: [...M.competences],
  suggestions: [{ section: "competences", texte: "Ticketing : ServiceNow", a_verifier: false }], remarques: "RAS",
};
const colle = planDepuisReponse("Voici le JSON :\n```json\n" + JSON.stringify(reponse) + "\n```", offre, M);
assert.equal(colle.adaptation.suggestions[0].a_verifier, true, "le contrôle de l'appli doit marquer ServiceNow « à vérifier »");
assert.ok(cvComplet(colle, M).includes(`${MARQUE_AJOUT} Ticketing : ServiceNow ${MARQUE_VERIFIER}`));
assert.throws(() => planDepuisReponse("pas de json", offre, M), PlanInvalideError);
assert.throws(() => planDepuisReponse(JSON.stringify({ ...reponse, competences: ["une seule"] }), offre, M), /Hors limites/);
assert.throws(() => planDepuisReponse(JSON.stringify({ ...reponse, titre: 3 }), offre, M), /Format incorrect/);
// le nombre de lignes suit le modèle du compte, pas une constante
const m5 = { ...M, competences: M.competences.slice(0, 5) };
assert.ok(planDepuisReponse(JSON.stringify({ ...reponse, competences: m5.competences }), offre, m5));

// validation du modèle (frontière de confiance de cv-adapt) : défauts, tailles bornées, identifiant Canva sûr
const min = ModeleCvSchema.parse({ nom: "A", titre: "T", accroche: "Acc", competences: ["C"] });
assert.deepEqual([min.designId, min.sections, min.profils], ["", [], {}]);
assert.ok(ModeleCvSchema.parse({ ...M, format: "basically-mylife/cv-modele", version: 1 })); // fichier exporté : clés en plus ignorées
for (const faux of [{ ...M, nom: "" }, { ...M, competences: [] }, { ...M, accroche: "x".repeat(801) }, { ...M, designId: "../x" }, { ...M, sections: [{ id: "autre", titre: "X", lignes: [] }] }, { ...M, sections: [M.sections[0], M.sections[0]] }, null])
  assert.equal(ModeleCvSchema.safeParse(faux).success, false, JSON.stringify(faux)?.slice(0, 60));

// un plan fait sur une autre version du CV n'est pas recopié avec ce CV
const planM = planDepuisReponse(JSON.stringify({ ...reponse, titre: "Nouveau titre" }), offre, M);
assert.ok(planCompatible(planM, M));
assert.equal(planCompatible(planM, { ...M, titre: "Autre titre" }), false);
assert.equal(planCompatible(planM, m5), false);

console.log("CV complet : OK");
