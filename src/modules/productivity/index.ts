import type { ModuleDefinition } from "../../core/module";
import { save } from "../../core/db";
import { todayKey } from "../../core/platform";
import type { Todo } from "./types";
import { NotesTile } from "./NotesTile";
import { ShortcutsTile } from "./ShortcutsTile";
import { TodoTile } from "./TodoTile";
import ProductivitePage, { TABS } from "./ProductivitePage";

export const productivity: ModuleDefinition = {
  id: "productivity",
  name: "Productivité",
  accent: "var(--color-lime)",
  tables: {
    shortcuts: "category, order",
    notes: "",
    todos: "day, order",
    prod_revues: "",
  },
  page: ProductivitePage,
  sections: TABS.map(({ id, label }) => ({ id, label })),
  // palette : le texte tapé devient une tâche du jour
  actions: (q) => (q.trim().length < 2 ? [] : [{
    id: "todo-add", label: `Ajouter « ${q.trim()} » à la todo du jour`, group: "Action",
    run: async () => { await save<Todo>("todos", { text: q.trim(), done: 0, day: todayKey(), order: Date.now() }); },
  }]),
  tiles: [
    { id: "todo", title: "Todo du jour", size: "tall", component: TodoTile, today: true },
    { id: "notes", title: "Bloc-notes", size: "l", component: NotesTile },
    { id: "shortcuts", title: "Raccourcis", size: "tall", component: ShortcutsTile },
  ],
};
