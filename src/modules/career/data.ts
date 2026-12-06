// Accès données du module Carrière, au-dessus du socle commun (src/core/db.ts).
import { useLiveQuery } from "dexie-react-hooks";
import { alive, patch, save, table } from "../../core/db";
import type { Application, JobOffer, JobSource } from "./types";
import { statusChange } from "./automation";
import { classifyOffer } from "./classify";
import type { ProfileId } from "./profiles";

export const T = {
  apps: "career_applications",
  offers: "career_job_offers",
  sources: "career_job_sources",
} as const;

// Index Dexie déclarés au socle (en plus de id / updatedAt / deleted).
export const TABLES = {
  [T.apps]: "status, profile, nextFollowupAt, offerId, createdAt",
  [T.offers]: "status, profile, score, sourceId, fetchedAt",
  [T.sources]: "adapter",
};

const nowIso = () => new Date().toISOString();

export const useApplications = () =>
  useLiveQuery(() => alive<Application>(T.apps).toArray(), []) ?? [];
export const useOffers = () =>
  useLiveQuery(() => alive<JobOffer>(T.offers).toArray(), []) ?? [];
export const useOffer = (id?: string) =>
  useLiveQuery(() => (id ? table<JobOffer>(T.offers).get(id) : undefined), [id]);
export const useSources = () =>
  useLiveQuery(() => alive<JobSource>(T.sources).toArray(), []) ?? [];

export type NewApplication = Pick<Application, "company" | "position"> & Partial<Application>;

export async function createApplication(input: NewApplication) {
  const guess = classifyOffer({ title: input.position, description: input.notes, location: input.location });
  const base: Application = {
    id: crypto.randomUUID(),
    status: "a_postuler",
    profile: (input.profile ?? guess.profile ?? "dev") as ProfileId,
    events: [{ at: nowIso(), type: "created", detail: "Candidature créée" }],
    cv_status: "a_generer",
    createdAt: nowIso(),
    ...input,
  } as Application;
  base.profile = (input.profile ?? guess.profile ?? "dev") as ProfileId; // un profil undefined ne doit pas écraser le défaut
  // Créer directement en "postulé" applique les mêmes règles de relance.
  const app = input.status && input.status !== "a_postuler"
    ? { ...base, ...statusChange({ ...base, status: "a_postuler" }, input.status) }
    : base;
  await save<Application>(T.apps, app);
  return app;
}

export const updateApplication = (id: string, changes: Partial<Application>) =>
  patch<Application>(T.apps, id, changes);

export async function convertOffer(o: JobOffer) {
  const app = await createApplication({
    company: o.company || "À préciser",
    position: o.title,
    url: o.url,
    location: o.location,
    profile: o.profile,
    offerId: o.id,
  });
  await patch<JobOffer>(T.offers, o.id, { status: "converted" });
  return app;
}
