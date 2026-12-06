import type { ModuleDefinition } from "../core/module";
import { productivity } from "./productivity";
import { career } from "./career";
import { sport } from "./sport";
import { gaming } from "./gaming";

/** Ordre d'affichage dans la grille. Retirer une ligne = désactiver un module. */
export const modules: ModuleDefinition[] = [productivity, sport, gaming, career];
