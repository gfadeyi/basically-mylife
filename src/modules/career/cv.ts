// Offre ajoutée par lien + CV Canva adapté, côté app.
// Flux : lien (ou texte collé) -> offre classée -> candidature « À postuler » -> plan de CV (aperçu)
//        -> bouton « Créer le CV dans Canva » (validation) -> copie adaptée du CV modèle.
import { alive, patch, save, table } from "../../core/db";
import { httpFetch, isDesktop } from "../../core/platform";
import { supabase } from "../../core/supabase";
import { apercu, type PlanCv, type ResultatCanva } from "./cv-canva/index.ts";
import { classifyOffer } from "./classify";
import { createApplication, T } from "./data";
import { offerId } from "./offerId";
import type { ProfileId } from "./profiles";
import type { Application, JobOffer } from "./types";
import { cleanUrl, fetchOfferFromUrl } from "./veille/lien";
import type { RawOffer } from "./veille/adapters";

export const LINK_SOURCE = "lien"; // sourceId des offres ajoutées à la main

const needCloud = () => {
  if (!supabase) throw new Error("Synchro Supabase non configurée (.env) : l'adaptation du CV passe par la fonction cv-adapt.");
  return supabase;
};

async function invoke<T>(fn: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await needCloud().functions.invoke<T>(fn, { body });
  if (error) {
    // le message utile est dans le corps { erreur } renvoyé par nos fonctions
    const ctx = (error as { context?: Response }).context;
    const detail = ctx ? await ctx.json().then((j) => j?.erreur).catch(() => null) : null;
    throw new Error(detail ?? error.message);
  }
  return data as T;
}

/** Lit l'offre derrière un lien : en local dans le .exe (pas de CORS), via la fonction « offre-lien » sur le web. */
export async function readOfferLink(url: string): Promise<RawOffer> {
  if (isDesktop) return fetchOfferFromUrl(url, httpFetch);
  return invoke<RawOffer>("offre-lien", { url });
}

export interface LinkImport { app: Application; offer: JobOffer; detected: boolean }

/**
 * Enregistre l'offre (dédoublonnée par lien) et crée la candidature associée.
 * `text` : texte de l'offre collé à la main, si le site bloque la lecture du lien.
 */
export async function importOffer(input: { url?: string; text?: string }): Promise<LinkImport> {
  const url = input.url?.trim() ? cleanUrl(input.url) : undefined;
  let raw: RawOffer;
  if (input.text?.trim()) {
    const text = input.text.trim();
    raw = { externalId: url ?? `texte:${text.slice(0, 200)}`, url, title: text.split("\n")[0].slice(0, 120), description: text };
  } else if (url) {
    raw = await readOfferLink(url);
  } else {
    throw new Error("Colle un lien ou le texte de l'offre.");
  }

  const id = await offerId(LINK_SOURCE, raw.externalId);
  const existing = await table<JobOffer>(T.offers).get(id);
  const linked = existing && (await alive<Application>(T.apps).filter((a) => a.offerId === id).first());
  if (existing && linked && !existing.deleted) return { app: linked, offer: existing, detected: !!existing.profile };

  const c = classifyOffer(raw);
  const offer = await save<JobOffer>(T.offers, {
    id, sourceId: LINK_SOURCE, ...raw,
    profile: c.profile, matchedKeywords: c.matchedKeywords, score: c.score, inIdf: c.inIdf,
    status: "converted", fetchedAt: new Date().toISOString(),
  });
  const app = await createApplication({
    company: raw.company || "À préciser",
    position: raw.title,
    url: raw.url,
    location: raw.location,
    profile: c.profile,
    offerId: id,
    notes: c.profile ? undefined : "Profil non détecté : choisi par l'IA lors de l'adaptation du CV.",
  });
  return { app, offer, detected: !!c.profile };
}

/** Texte envoyé à l'IA pour adapter le CV. */
const offerText = (o: Pick<JobOffer, "title" | "company" | "location" | "description">) =>
  [`Poste : ${o.title}`, o.company && `Entreprise : ${o.company}`, o.location && `Lieu : ${o.location}`, "", o.description]
    .filter((x): x is string => typeof x === "string").join("\n");

/**
 * Prépare le plan d'adaptation (aucune action dans Canva) et le range dans la candidature.
 * Si le profil n'avait pas été détecté, l'IA le choisit et complète entreprise / poste.
 */
export async function prepareCv(app: Application, offer: JobOffer, detected = true): Promise<PlanCv> {
  try {
    const plan = await invoke<PlanCv>("cv-adapt", { action: "plan", offre: offerText(offer), categorie: detected ? app.profile : undefined });
    const a = plan.adaptation;
    const fill: Partial<Application> = {};
    if (!detected) fill.profile = a.categorie as ProfileId;
    if (app.company === "À préciser" && a.entreprise) fill.company = a.entreprise;
    if (offer.title.length < 8 || !offer.url) fill.position = a.poste || app.position;
    await patch<Application>(T.apps, app.id, { ...fill, cv_plan: plan, cv_status: "apercu_pret" });
    if (!detected) await patch<JobOffer>(T.offers, offer.id, { profile: a.categorie as ProfileId });
    return plan;
  } catch (e) {
    await patch<Application>(T.apps, app.id, { cv_status: "erreur" });
    throw e;
  }
}

/** Relance l'adaptation pour une candidature existante (bouton dans la fiche). */
export async function prepareCvFor(app: Application): Promise<PlanCv> {
  const offer = app.offerId ? await table<JobOffer>(T.offers).get(app.offerId) : undefined;
  const fallback: JobOffer = {
    id: "", sourceId: LINK_SOURCE, externalId: "", title: app.position, company: app.company, location: app.location,
    description: app.notes, matchedKeywords: [], score: 0, inIdf: false, status: "converted", fetchedAt: "",
  };
  const o = offer ?? fallback;
  if (!o.description?.trim()) throw new Error("Pas de description d'offre : ajoute-la via « Ajouter une offre par lien » ou dans les notes.");
  return prepareCv(app, o, true);
}

/** Crée la copie adaptée dans Canva. Appelée uniquement par le bouton de validation, après lecture de l'aperçu. */
export async function createCanvaCv(app: Application): Promise<ResultatCanva> {
  const plan = app.cv_plan as PlanCv | undefined;
  if (!plan) throw new Error("Aucun aperçu à valider.");
  const res = await invoke<ResultatCanva>("cv-adapt", { action: "appliquer", plan, enregistrer: true });
  if (!res.enregistre) {
    await patch<Application>(T.apps, app.id, { cv_status: "erreur", cv_design_id: res.design_id });
    throw new Error(`Copie créée mais non enregistrée : ${res.echecs.join(" ; ") || "raison inconnue"}`);
  }
  await patch<Application>(T.apps, app.id, {
    cv_status: "cree", cv_design_id: res.design_id, cv_url: res.edit_url, cv_generated_at: new Date().toISOString(),
  });
  return res;
}

export const cvPreview = (app: Application) => (app.cv_plan ? apercu(app.cv_plan as PlanCv) : null);
