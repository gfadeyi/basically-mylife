// Point d'entrée côté app (navigateur / Tauri) : aucun secret, aucun appel au modèle.
export { MASTER, MASTER_DESIGN_ID, FACTS } from "./master.ts";
export { PROFILS, type Categorie, type Profil } from "./profiles.ts";
export { apercu, cvComplet, MARQUE_AJOUT, MARQUE_VERIFIER } from "./apercu.ts";
export type { PlanCv, Edit, Adaptation } from "./plan.ts";
export { promptManuel, planDepuisReponse } from "./plan.ts";
export type { Entretien, Kit, KitMode } from "./kit.ts";
