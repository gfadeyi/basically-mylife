import type { ModuleDefinition } from "../../core/module";
import { EcheancesTile } from "./EcheancesTile";
import { TABLES, useRappels } from "./data";
import EcolePage from "./EcolePage";

export const ecole: ModuleDefinition = {
  id: "ecole",
  name: "École",
  accent: "var(--color-sky)",
  tables: TABLES,
  tiles: [{ id: "echeances", title: "Prochaines échéances", size: "l", component: EcheancesTile }],
  page: EcolePage,
  service: () => { useRappels(); return null; },
};
