import type { ModuleDefinition } from "../../core/module";
import { NotesTile } from "./NotesTile";
import { ShortcutsTile } from "./ShortcutsTile";
import { TodoTile } from "./TodoTile";
import { EcheancesTile } from "./ecole/EcheancesTile";
import { TABLES as ECOLE } from "./ecole/data";
import ProductivityPage from "./ProductivityPage";

export const productivity: ModuleDefinition = {
  id: "productivity",
  name: "Productivité",
  accent: "var(--color-lime)",
  tables: {
    shortcuts: "category, order",
    notes: "",
    todos: "day, order",
    ...ECOLE,
  },
  tiles: [
    { id: "todo", title: "Todo du jour", size: "tall", component: TodoTile },
    { id: "notes", title: "Bloc-notes", size: "l", component: NotesTile },
    { id: "shortcuts", title: "Raccourcis", size: "tall", component: ShortcutsTile },
    { id: "echeances", title: "Prochaines échéances", size: "l", component: EcheancesTile },
  ],
  page: ProductivityPage,
};
