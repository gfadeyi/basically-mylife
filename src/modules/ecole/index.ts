import type { ModuleDefinition } from "../../core/module";
import { EcheancesTile } from "./EcheancesTile";
import { TABLES, useRappels } from "./data";
import EcolePage from "./EcolePage";
import { CoursDuJourTile, LieuBadge } from "./VieScolaire";

export const ecole: ModuleDefinition = {
  id: "ecole",
  name: "École",
  accent: "var(--color-sky)",
  tables: TABLES,
  tiles: [
    { id: "cours", title: "Cours du jour", size: "s", component: CoursDuJourTile },
    { id: "echeances", title: "Prochaines échéances", size: "l", component: EcheancesTile },
  ],
  badge: LieuBadge,
  page: EcolePage,
  service: () => { useRappels(); return null; },
};
