import type { ModuleDefinition } from "../../core/module";
import { EcheancesTile } from "./EcheancesTile";
import { TABLES, useRappels } from "./data";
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
};
