import type { ModuleDefinition } from "../../core/module";
import { filtrer } from "../../core/commands";
import { alive, save } from "../../core/db";
import { ligneProductivite } from "./resume";
import type { Coche } from "./HabitudesTab";
import { todayKey } from "../../core/platform";
import type { Todo } from "./types";
import { NotesTile } from "./NotesTile";
import { ShortcutsTile } from "./ShortcutsTile";
import { TodoTile } from "./TodoTile";
import { paresseux } from "../../core/paresseux";
import { SECTIONS } from "./sections";

// page chargée à la demande (préchargée ensuite en arrière-plan) : l'ouverture de l'appli reste légère
const ProductivitePage = paresseux(() => import("./ProductivitePage"));
import { HabitudesTile } from "./HabitudesTab";
import { FocusService } from "./Focus";
import { ouvrirFocus } from "./focusEvent";

export const productivity: ModuleDefinition = {
  id: "productivity",
  name: "Productivité",
  accent: "var(--color-lime)",
  tables: {
    shortcuts: "category, order",
    notes: "",
    todos: "day, order",
    prod_revues: "",
    prod_habitudes: "order",
    prod_habitudes_log: "habit, day",
    prod_journal: "day",
    prod_objectifs: "year",
    prod_budget: "date, category",
    prod_budget_env: "",
  },
  page: ProductivitePage,
  resume: async (jour) => ligneProductivite(
    await alive<Todo>("todos").filter((t) => t.day <= jour && !t.done).toArray(),
    await alive<{ days: number[]; archived?: 0 | 1 }>("prod_habitudes").toArray(),
    new Set((await alive<Coche>("prod_habitudes_log").filter((c) => c.day === jour).toArray()).map((c) => c.id)), // id = `<habitude>:<jour>`
    jour,
  ),
  sections: SECTIONS.map(({ id, label }) => ({ id, label })),
  // palette : le texte tapé devient une tâche du jour
  actions: (q) => [
    ...(q.trim().length < 2 ? [] : [{
      id: "todo-add", label: `Ajouter « ${q.trim()} » à la todo du jour`, group: "Action",
      run: async () => { await save<Todo>("todos", { text: q.trim(), done: 0, day: todayKey(), order: Date.now() }); },
    }]),
    ...filtrer([{ id: "focus", label: "Mode focus", group: "Action", keywords: "concentration minuteur pomodoro", run: () => ouvrirFocus() }], q),
  ],
  service: FocusService,
  tiles: [
    { id: "todo", title: "Todo du jour", size: "tall", component: TodoTile, today: true },
    { id: "habitudes", title: "Habitudes du jour", size: "s", component: HabitudesTile, today: true },
    { id: "notes", title: "Bloc-notes", size: "l", component: NotesTile },
    { id: "shortcuts", title: "Raccourcis", size: "tall", component: ShortcutsTile },
  ],
};
