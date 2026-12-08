import type { ComponentType } from "react";

/** Taille d'une tuile dans la grille Bento (colonnes x lignes). */
export type TileSize = "s" | "wide" | "tall" | "l";

export interface TileDefinition {
  id: string;
  title: string;
  size: TileSize;
  component: ComponentType;
  /** Reprise dans la page « Aujourd'hui ». */
  today?: boolean;
}

/**
 * Contrat d'un module. Chaque domaine (Carrière, Sport…) est autonome :
 * il déclare ses tables dans la base centrale et ses tuiles dans la grille.
 * Ajouter un module = créer un dossier dans src/modules + l'enregistrer dans registry.ts.
 */
export interface ModuleDefinition {
  id: string;
  name: string;
  /** Couleur d'accent du module (CSS). */
  accent: string;
  /** Tables Dexie : nom -> index supplémentaires (les champs de synchro sont ajoutés automatiquement). */
  tables: Record<string, string>;
  tiles: TileDefinition[];
  /** Vue plein écran optionnelle, ouverte via #/<id>. */
  page?: ComponentType;
  /** Petite pastille dans l'en-tête, sur toutes les pages (ex. lieu du jour en alternance). */
  badge?: ComponentType;
  /** Composant invisible toujours monté, quelle que soit la page (rappels…). */
  service?: ComponentType;
}
