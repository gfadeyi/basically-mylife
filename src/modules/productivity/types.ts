import type { Priorite, Repetition } from "./taches";

export type ShortcutCategory = "pro" | "dev" | "social" | "autre";

export interface Shortcut {
  label: string;
  url: string;
  category: ShortcutCategory;
  order: number;
}

export interface Note {
  title: string;
  content: string;
  /** Dossier (texte libre, « Cours/Maths » pour un sous-dossier). Vide = racine. */
  folder?: string;
  pinned?: 0 | 1;
}

export interface Todo {
  text: string;
  done: 0 | 1;
  /** Jour de la tâche, format YYYY-MM-DD. */
  day: string;
  order: number;
  priority?: Priorite;
  repeat?: Repetition;
  doneAt?: number;
  /** La prochaine occurrence d'une tâche récurrente a déjà été créée. */
  spawned?: 0 | 1;
}

/** Revue de la semaine, id = lundi (YYYY-MM-DD). */
export interface Revue {
  bien: string;
  mieux: string;
  focus: string;
}
