// Offre ajoutée par lien + CV Canva adapté, côté app.
// Flux : lien (ou texte collé) -> offre classée -> candidature « À postuler » -> plan de CV (aperçu)
//        -> bouton « Créer le CV dans Canva » (validation) -> copie adaptée du CV modèle.
import { alive, patch, save, table } from "../../core/db";
import { httpFetch, isDesktop, openExternal } from "../../core/platform";
import { supabase } from "../../core/supabase";
import { apercu, type Entretien, type Kit, type PlanCv, type ResultatCanva } from "./cv-canva/index.ts";
import { classifyOffer } from "./classify";
import { createApplication, T } from "./data";
import { offerId } from "./offerId";
import type { ProfileId } from "./profiles";
import type { Application, JobOffer } from "./types";
import { cleanUrl, fetchCompanyFromUrl, fetchOfferFromUrl, type CompanyPage } from "./veille/lien";
import type { RawOffer } from "./veille/adapters";

export const LINK_SOURCE = "lien"; // sourceId des offres ajoutées à la main
export const SPONTANEOUS_SOURCE = "spontanee"; // pages d'entreprise (candidatures spontanées)
export const MANUAL_SOURCES = [LINK_SOURCE, SPONTANEOUS_SOURCE];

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
  return prepareCv(app, o, !!offer?.profile || !offer);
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
    ...(res.pdf_url ? { cv_pdf_url: res.pdf_url, cv_pdf_at: new Date().toISOString() } : {}),
  });
  return res;
}

export const cvPreview = (app: Application) => (app.cv_plan ? apercu(app.cv_plan as PlanCv) : null);

/** Télécharge le PDF du CV adapté (export Canva ; lien régénéré s'il a plus d'une heure). */
export async function downloadCvPdf(app: Application): Promise<void> {
  if (!app.cv_design_id) throw new Error("Crée d'abord le CV dans Canva.");
  let url = app.cv_pdf_url;
  if (!url || !app.cv_pdf_at || Date.now() - Date.parse(app.cv_pdf_at) > 3_600_000) {
    url = (await invoke<{ pdf_url: string }>("cv-adapt", { action: "pdf", design_id: app.cv_design_id })).pdf_url;
    await patch<Application>(T.apps, app.id, { cv_pdf_url: url, cv_pdf_at: new Date().toISOString() });
  }
  await openExternal(url);
}

/** Offre trouvée par la veille -> candidature (sans rien générer : le CV est proposé ensuite). */
export async function applicationForOffer(o: JobOffer): Promise<Application> {
  const existing = await alive<Application>(T.apps).filter((a) => a.offerId === o.id).first();
  if (existing) return existing;
  const app = await createApplication({
    company: o.company || "À préciser", position: o.title, url: o.url, location: o.location, profile: o.profile, offerId: o.id,
  });
  await patch<JobOffer>(T.offers, o.id, { status: "converted" });
  return app;
}

/** Lit la page d'une entreprise (site, Welcome to the Jungle, LinkedIn…). */
export async function readCompanyLink(url: string): Promise<CompanyPage> {
  if (isDesktop) return fetchCompanyFromUrl(url, httpFetch);
  return invoke<CompanyPage>("offre-lien", { url, mode: "entreprise" });
}

/** Candidature spontanée : page d'entreprise (ou texte collé) -> fiche entreprise + candidature. */
export async function importCompany(input: { url?: string; text?: string }): Promise<LinkImport> {
  const url = input.url?.trim() ? cleanUrl(input.url) : undefined;
  let page: CompanyPage;
  if (input.text?.trim()) {
    const text = input.text.trim();
    page = { url: url ?? "", name: url ? new URL(url).hostname.replace(/^www\./, "").split(".")[0] : "À préciser", text, emails: [] };
  } else if (url) {
    page = await readCompanyLink(url);
  } else throw new Error("Colle le lien de l'entreprise ou sa présentation.");

  const externalId = url ?? `texte:${page.text.slice(0, 200)}`;
  const id = await offerId(SPONTANEOUS_SOURCE, externalId);
  const linked = await alive<Application>(T.apps).filter((a) => a.offerId === id).first();
  const existing = await table<JobOffer>(T.offers).get(id);
  if (linked && existing) return { app: linked, offer: existing, detected: true };

  const c = classifyOffer({ title: page.name, description: page.text, location: page.location });
  const description = [page.description, page.emails.length ? `Contacts visibles : ${page.emails.join(", ")}` : "", page.text]
    .filter(Boolean).join("\n\n");
  const offer = await save<JobOffer>(T.offers, {
    id, sourceId: SPONTANEOUS_SOURCE, externalId, url, title: `Candidature spontanée – ${page.name}`, company: page.name,
    location: page.location, description, profile: c.profile, matchedKeywords: c.matchedKeywords, score: c.score,
    inIdf: c.inIdf, status: "converted", fetchedAt: new Date().toISOString(),
  });
  const app = await createApplication({
    company: page.name, position: "Candidature spontanée", url, location: page.location,
    profile: c.profile, offerId: id, kind: "spontanee",
    contactEmail: page.emails[0], notes: page.description,
  });
  return { app, offer, detected: !!c.profile };
}

/** Prépare message, lettre, réponses aux questions et contacts ; complète la fiche (entreprise, poste, lieu). */
export async function prepareKit(app: Application): Promise<Kit> {
  const offer = app.offerId ? await table<JobOffer>(T.offers).get(app.offerId) : undefined;
  const page = offer ? offerText(offer) : [app.position, app.company, app.notes].filter(Boolean).join("\n");
  if (page.length < 80) throw new Error("Pas assez d'infos sur l'offre ou l'entreprise pour préparer le kit.");
  const spontaneous = app.kind === "spontanee";
  const kit = await invoke<Kit>("cv-adapt", {
    action: "kit", page, mode: spontaneous ? "spontanee" : "offre", url: app.url,
    categorie: spontaneous && !offer?.profile ? undefined : app.profile,
  });
  const fill: Partial<Application> = { kit };
  if (kit.entreprise && (app.company === "À préciser" || spontaneous)) fill.company = kit.entreprise;
  if (spontaneous && kit.poste) fill.position = `${kit.poste} (spontanée)`;
  if (!app.location && kit.lieu) fill.location = kit.lieu;
  if (spontaneous && !offer?.profile) fill.profile = kit.categorie as ProfileId;
  const named = kit.contacts.find((c) => c.source === "page" && c.nom);
  if (named && !app.contactName) { fill.contactName = `${named.nom} (${named.role})`; if (named.email) fill.contactEmail = named.email; }
  await patch<Application>(T.apps, app.id, fill);
  return kit;
}

/** Recherche LinkedIn (ouverte dans le navigateur, aucune collecte automatique). */
export const linkedinSearch = (keywords: string) =>
  `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(keywords)}`;

/** Préparation d'entretien : pitch, questions probables avec réponses, questions à poser, notions à réviser. */
export async function prepareInterview(app: Application): Promise<Entretien> {
  const offer = app.offerId ? await table<JobOffer>(T.offers).get(app.offerId) : undefined;
  const page = offer ? offerText(offer) : [app.position, app.company, app.notes].filter(Boolean).join("\n");
  if (page.length < 40) throw new Error("Pas assez d'infos sur l'offre pour préparer l'entretien.");
  const entretien = await invoke<Entretien>("cv-adapt", { action: "entretien", page, categorie: app.profile });
  await patch<Application>(T.apps, app.id, { entretien });
  return entretien;
}
