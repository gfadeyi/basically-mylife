// Module Carrière : tracker de candidatures d'alternance + veille d'offres + profils de CV.
import type { ModuleDefinition } from "../../core/module";
import { TABLES } from "./data";
import CareerPage, { TABS } from "./components/CareerPage";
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
  sections: TABS.map(({ id, label }) => ({ id, label })),
};

export default career;
export { PROFILES, PROFILE_LIST, type ProfileId } from "./profiles";
