import type { ModuleDefinition } from "../../core/module";
import { NotesTile } from "./NotesTile";
import { ShortcutsTile } from "./ShortcutsTile";
import { TodoTile } from "./TodoTile";

export const productivity: ModuleDefinition = {
  id: "productivity",
  name: "Productivité",
  accent: "var(--color-lime)",
  tables: {
    shortcuts: "category, order",
    notes: "",
    todos: "day, order",
  },
  tiles: [
    { id: "todo", title: "Todo du jour", size: "tall", component: TodoTile },
    { id: "notes", title: "Bloc-notes", size: "l", component: NotesTile },
    { id: "shortcuts", title: "Raccourcis", size: "wide", component: ShortcutsTile },
  ],
};
