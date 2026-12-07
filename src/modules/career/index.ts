// Module Carrière : tracker de candidatures d'alternance + veille d'offres + profils de CV.
import type { ModuleDefinition } from "../../core/module";
import { TABLES } from "./data";
import CareerPage from "./components/CareerPage";
import { FollowupsTile, OffersTile, StatsTile } from "./components/Tiles";

export const career: ModuleDefinition = {
  id: "career",
  name: "Carrière",
  accent: "var(--color-sky)",
  tables: TABLES,
  tiles: [
    { id: "career-stats", title: "Alternance", size: "wide", component: StatsTile },
    { id: "career-followups", title: "Relances", size: "wide", component: FollowupsTile },
    { id: "career-offers", title: "Veille offres", size: "wide", component: OffersTile },
  ],
  page: CareerPage,
};

export default career;
export { PROFILES, PROFILE_LIST, type ProfileId } from "./profiles";
