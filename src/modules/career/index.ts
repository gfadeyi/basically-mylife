// Module Carrière : tracker de candidatures d'alternance + veille d'offres + profils de CV.
import type { ModuleDefinition } from "../../core/module";
import { TABLES, T } from "./data";
import { alive } from "../../core/db";
import { ligneRelances } from "./automation";
import type { Application } from "./types";
import { paresseux } from "../../core/paresseux";
import { SECTIONS } from "./components/sections";

// page chargée à la demande (préchargée ensuite en arrière-plan) : l'ouverture de l'appli reste légère
const CareerPage = paresseux(() => import("./components/CareerPage"));
import { OffersTile, TodayTile, StatsTile } from "./components/Tiles";

export const career: ModuleDefinition = {
  id: "career",
  name: "Carrière",
  accent: "var(--color-sky)",
  tables: TABLES,
  tiles: [
    { id: "career-stats", title: "Alternance", size: "wide", component: StatsTile },
    { id: "career-followups", title: "À faire aujourd'hui", size: "wide", component: TodayTile, today: true },
    { id: "career-offers", title: "Veille offres", size: "wide", component: OffersTile },
  ],
  page: CareerPage,
  sections: SECTIONS.map(({ id, label }) => ({ id, label })),
  rappel: { id: "relances", titre: "Relances", texte: async (jour) => ligneRelances(await alive<Application>(T.apps).toArray(), jour) },
};

export default career;
export { PROFILES, PROFILE_LIST, type ProfileId } from "./profiles";
