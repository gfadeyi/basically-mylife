// Point d'entrée côté app (navigateur / Tauri) : aucun secret, aucune dépendance au SDK du modèle.
export { MASTER, MASTER_DESIGN_ID, FACTS } from "./master.ts";
export { PROFILS, type Categorie, type Profil } from "./profiles.ts";
export { apercu } from "./apercu.ts";
export type { PlanCv, Edit, Adaptation } from "./plan.ts";
export type { ResultatCanva } from "./apply.ts";
export type { Entretien, Kit, KitMode } from "./kit.ts";
