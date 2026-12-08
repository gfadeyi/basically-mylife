// Point d'entrée côté appli (sans clé d'API).
export { faits, LIBELLES, ModeleCvSchema, planCompatible, profil, type Categorie, type ModeleCv, type Profil } from "./modele.ts";
export { apercu, cvComplet, MARQUE_AJOUT, MARQUE_VERIFIER } from "./apercu.ts";
export type { PlanCv, Edit, Adaptation } from "./plan.ts";
export { promptManuel, planDepuisReponse } from "./plan.ts";
export type { Entretien, Kit, KitMode } from "./kit.ts";
export { COMPETENCES_MAX, controler, decouperParTitres, depuisStructure, limitesCompetences, TEXTE_MAX, type Alertes, type Champ, type Structure } from "./lecture.ts";
