// Accès données du module Carrière, au-dessus du socle commun (src/core/db.ts).
import { useLiveQuery } from "dexie-react-hooks";
import { alive, patch, save, table, getVivant } from "../../core/db";
import type { Application, JobOffer, JobSource } from "./types";
import { statusChange } from "./automation";
import { classifyOffer } from "./classify";
import type { ProfileId } from "./profiles";
import { MODELES_DEFAUT, type Modele } from "./suivi";
import { ModeleCvSchema, type ModeleCv } from "./cv-canva/index.ts";

export const T = {
  apps: "career_applications",
  offers: "career_job_offers",
  sources: "career_job_sources",
  contacts: "career_contacts",
  companies: "career_companies",
  schools: "career_schools",
  templates: "career_templates",
  settings: "career_settings",
  answers: "career_answers",
  timeline: "career_timeline",
  portfolio: "career_portfolio",
  skills: "career_skills",
} as const;

// Index Dexie déclarés au socle (en plus de id / updatedAt / deleted).
export const TABLES = {
  [T.apps]: "status, profile, nextFollowupAt, offerId, createdAt",
  [T.offers]: "status, profile, score, sourceId, fetchedAt",
  [T.sources]: "adapter",
  [T.contacts]: "company, nextContact",
  [T.companies]: "name",
  [T.schools]: "deadline",
  [T.templates]: "kind",
  [T.settings]: "",
  [T.answers]: "",
  [T.timeline]: "date",
  [T.portfolio]: "date",
  [T.skills]: "kind, expiresAt",
};

export const useListe = <R,>(t: string) => useLiveQuery(() => alive<R>(t).toArray(), [t]) ?? [];

export interface Contact { name: string; company?: string; role?: string; email?: string; phone?: string; linkedin?: string; notes?: string; lastContact?: string; nextContact?: string }
export interface Company { name: string; website?: string; sector?: string; size?: string; notes?: string; rating?: number }
export type SchoolStatus = "a_faire" | "envoye" | "entretien" | "admis" | "refuse";
export interface School { name: string; program: string; url?: string; deadline?: string; status: SchoolStatus; rhythm?: string; notes?: string }
export interface Objectif { weeklyGoal: number }

export const useContacts = () => useLiveQuery(() => alive<Contact>(T.contacts).sortBy("name"), []) ?? [];
export const useCompanies = () => useLiveQuery(() => alive<Company>(T.companies).sortBy("name"), []) ?? [];
export const useSchools = () => useLiveQuery(() => alive<School>(T.schools).toArray(), []) ?? [];
export const useObjectif = () => useLiveQuery(async () => (await table<Objectif>(T.settings).get("objectif"))?.weeklyGoal ?? 0, []) ?? 0;
/** CV modèle du compte (null tant qu'il n'est pas saisi ou importé). */
const CV_MODELE = "cv-modele";
const lireModele = (r: unknown): ModeleCv | null => { const x = ModeleCvSchema.safeParse(r); return x.success ? x.data : null; };
export const lireModeleCv = async () => lireModele(await getVivant(T.settings, CV_MODELE));
/** undefined : encore en lecture ; null : pas de CV modèle. */
export const useModeleCv = () => useLiveQuery(lireModeleCv, []);
export const enregistrerModeleCv = (m: ModeleCv) => save(T.settings, { ...m, id: CV_MODELE });

/** Un import remplace tout le CV : l'ancien est gardé à part, restaurable (une seule sauvegarde, la dernière). */
const CV_SAUVEGARDE = "cv-modele-avant-import";
export async function remplacerModeleCv(m: ModeleCv) {
  const r = await getVivant<{ importeLe?: string }>(T.settings, CV_MODELE);
  const avant = lireModele(r);
  const sauvegarde = lireModele(await getVivant(T.settings, CV_SAUVEGARDE));
  // CV actuel = import pas encore retouché : on garde la sauvegarde d'avant (deux imports de suite ne la perdent pas)
  if (avant && !(r?.importeLe && sauvegarde)) await save(T.settings, { ...avant, id: CV_SAUVEGARDE, sauvegardeLe: new Date().toISOString() });
  await save(T.settings, { ...m, id: CV_MODELE, importeLe: new Date().toISOString() }); // un enregistrement à la main efface la marque
}
export const useSauvegardeCv = () => useLiveQuery(async () => {
  const r = await getVivant<{ sauvegardeLe?: string }>(T.settings, CV_SAUVEGARDE);
  const m = lireModele(r);
  return m ? { m, le: r?.sauvegardeLe } : null;
}, []);
/** Remet le CV sauvegardé ; le CV actuel prend sa place (restaurer deux fois revient au point de départ). */
export async function restaurerModeleCv() {
  const r = await getVivant<{ sauvegardeLe?: string }>(T.settings, CV_SAUVEGARDE);
  const ancien = lireModele(r);
  if (!ancien) return;
  const actuel = await lireModeleCv();
  if (actuel) await save(T.settings, { ...actuel, id: CV_SAUVEGARDE, sauvegardeLe: new Date().toISOString() });
  await enregistrerModeleCv(ancien);
}

export const setObjectif = (weeklyGoal: number) => save<Objectif & { id: string }>(T.settings, { id: "objectif", weeklyGoal });

/** Modèles en vigueur : ceux par défaut (remplacés par la version modifiée, même id) puis ceux créés. */
export async function modeles(): Promise<(Modele & { id: string; custom: boolean })[]> {
  const mine = await alive<Modele>(T.templates).toArray();
  const byId = new Map(mine.map((m) => [m.id, m]));
  return [
    ...MODELES_DEFAUT.map((m, i) => ({ ...(byId.get(`defaut-${i}`) ?? m), id: `defaut-${i}`, custom: false })),
    ...mine.filter((m) => !m.id.startsWith("defaut-")).map((m) => ({ ...m, custom: true })),
  ];
}
export const useModeles = () => useLiveQuery(modeles, []) ?? [];

const nowIso = () => new Date().toISOString();

export const useApplications = () =>
  useLiveQuery(() => alive<Application>(T.apps).toArray(), []) ?? [];
export const useOffers = () =>
  useLiveQuery(() => alive<JobOffer>(T.offers).toArray(), []) ?? [];
export const useOffer = (id?: string) =>
  useLiveQuery(() => (id ? getVivant<JobOffer>(T.offers, id) : undefined), [id]);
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
