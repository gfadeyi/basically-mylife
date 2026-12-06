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
}

export interface Todo {
  text: string;
  done: 0 | 1;
  /** Jour de la tâche, format YYYY-MM-DD. */
  day: string;
  order: number;
}
