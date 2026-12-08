import type { ModuleDefinition } from "../../core/module";
import { MeteoTile } from "./MeteoTile";
import { TransportsTile } from "./TransportsTile";

/** Infos pratiques du jour : météo de la ville choisie, prochains passages à l'arrêt choisi (Île-de-France). */
export const infos: ModuleDefinition = {
  id: "infos",
  name: "Infos",
  accent: "var(--color-mint)",
  tables: { infos_lieux: "" }, // « meteo » : ville ; « arret » : arrêt suivi (la clé PRIM reste sur l'appareil)
  tiles: [
    { id: "meteo", title: "Météo", size: "s", component: MeteoTile, today: true },
    { id: "transports", title: "Prochains passages", size: "s", component: TransportsTile, today: true },
  ],
};
