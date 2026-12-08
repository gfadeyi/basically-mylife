import type { ModuleDefinition } from "../../core/module";
import { EcheancesTile } from "./EcheancesTile";
import { T, TABLES, useRappels } from "./data";
import { alive } from "../../core/db";
import { addDays, type Echeance } from "./revisions";
import { ligneEcole } from "./resume";
import EcolePage, { TABS } from "./EcolePage";
import { CoursDuJourTile, LieuBadge } from "./VieScolaire";

export const ecole: ModuleDefinition = {
  id: "ecole",
  name: "École",
  accent: "var(--color-sky)",
  tables: TABLES,
  tiles: [
    { id: "cours", title: "Cours du jour", size: "s", component: CoursDuJourTile, today: true },
    { id: "echeances", title: "Prochaines échéances", size: "l", component: EcheancesTile, today: true },
  ],
  badge: LieuBadge,
  page: EcolePage,
  sections: TABS.map(({ id, label }) => ({ id, label })),
  service: () => { useRappels(); return null; },
  resume: async (jour) => ligneEcole(await alive<Echeance>(T.echeances).filter((e) => !e.done).toArray(), jour, addDays(jour, 1)),
};
