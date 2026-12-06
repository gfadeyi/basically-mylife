import type { ModuleDefinition } from "../../core/module";
import { Placeholder } from "../../components/Placeholder";

export const gaming: ModuleDefinition = {
  id: "gaming",
  name: "Gaming",
  accent: "var(--color-violet)",
  tables: {},
  tiles: [
    {
      id: "library",
      title: "Guides & builds",
      size: "s",
      component: () => <Placeholder lines={["Guides et wikis par jeu", "Builds favoris", "Checklists de progression"]} />,
    },
  ],
};
