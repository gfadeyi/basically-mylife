import type { ComponentType } from "react";
import type { Commande } from "./commands";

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
  /** Actions proposées par la palette selon le texte tapé (ex. « ajouter à la todo »). */
  actions?: (query: string) => Commande[];
  /** Onglets de la page (#/<id>/<onglet>), repris par la palette Ctrl+K. */
  sections?: { id: string; label: string }[];
  /** Composant invisible toujours monté, quelle que soit la page (rappels…). */
  service?: ComponentType;
  /** Ligne du résumé du jour (notification à l'heure choisie dans Paramètres) ; null si rien à signaler. */
  resume?: (jour: string) => Promise<string | null>;
  /** Rappel du jour à part (relances, séance), envoyé à l'heure des rappels s'il est activé dans Paramètres. */
  rappel?: { id: "relances" | "seances"; titre: string; texte: (jour: string) => Promise<string | null> };
}
