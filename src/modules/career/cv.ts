// Offre ajoutée par lien + CV adapté, côté app.
// Flux : lien (ou texte collé) -> offre classée -> candidature « À postuler » -> plan de CV (aperçu)
//        -> texte adapté à copier dans une copie du CV modèle Canva.
import { alive, patch, save, table, getVivant } from "../../core/db";
import { httpFetch, isDesktop } from "../../core/platform";
import { supabase } from "../../core/supabase";
import {
  apercu, controler, cvComplet, decouperParTitres, depuisStructure, planCompatible, planDepuisReponse, promptManuel, TEXTE_MAX,
  type Alertes, type Entretien, type Kit, type ModeleCv, type PlanCv, type Structure,
} from "./cv-canva/index.ts";
import { classifyOffer } from "./classify";
import { createApplication, lireModeleCv, T } from "./data";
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

/**
 * CV importé (texte lu dans le fichier) -> brouillon à relire. Gemini range le texte en champs, puis tout ce qu'on ne
 * retrouve pas mot pour mot dans le texte est retiré ; sans IA (hors ligne, pas connecté, quota) : découpage par titres.
 */
export async function analyserCv(texte: string): Promise<{ m: ModeleCv; alertes: Alertes; note: string }> {
  try {
    const s = await invoke<Structure>("cv-adapt", { action: "structurer", texte: texte.slice(0, TEXTE_MAX) });
    const r = depuisStructure(s, texte);
    return { m: r.m, alertes: controler(r.m, r.alertes), note: "Champs rangés par l'IA puis vérifiés : tout ce qui reste vient du texte du CV." };
  } catch (e) {
    const m = decouperParTitres(texte);
    const lu = e instanceof Error ? e.message : String(e);
    // fonction cv-adapt antérieure à l'action « structurer » : elle réclame un CV modèle, ce qui égarerait l'utilisateur
    const raison = /CV modèle manquant/.test(lu) ? "fonction du serveur pas encore à jour" : lu;
    return { m, alertes: controler(m), note: `Sans IA (${raison.replace(/\.$/, "")}) : texte rangé sous les titres reconnus.` };
  }
}

/** CV modèle du compte : indispensable pour toute demande à l'IA (aucun CV n'est écrit en dur). */
async function modeleRequis(): Promise<ModeleCv> {
  const m = await lireModeleCv();
  if (!m) throw new Error("Renseigne d'abord ton CV modèle : Carrière → Mon CV.");
  return m;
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
  const modele = await modeleRequis(); // prérequis manquant : pas un échec de génération
  try {
    const plan = await invoke<PlanCv>("cv-adapt", { action: "plan", offre: offerText(offer), categorie: detected ? app.profile : undefined, modele });
    return await savePlan(app, offer, detected, plan);
  } catch (e) {
    await patch<Application>(T.apps, app.id, { cv_status: "erreur" });
    throw e;
  }
}

/** Range le plan dans la candidature (même suite pour Gemini et pour une réponse collée). */
async function savePlan(app: Application, offer: JobOffer, detected: boolean, plan: PlanCv): Promise<PlanCv> {
  const a = plan.adaptation;
  const fill: Partial<Application> = {};
  if (!detected) fill.profile = a.categorie as ProfileId;
  if (app.company === "À préciser" && a.entreprise) fill.company = a.entreprise;
  if (offer.title.length < 8 || !offer.url) fill.position = a.poste || app.position;
  await patch<Application>(T.apps, app.id, { ...fill, cv_plan: plan, cv_status: "apercu_pret" });
  if (!detected && offer.id) await patch<JobOffer>(T.offers, offer.id, { profile: a.categorie as ProfileId });
  return plan;
}

/** Offre liée à la candidature (ou notes à défaut) et si sa catégorie est déjà connue. */
async function offerFor(app: Application): Promise<{ offer: JobOffer; detected: boolean }> {
  const offer = app.offerId ? await getVivant<JobOffer>(T.offers, app.offerId) : undefined;
  const fallback: JobOffer = {
    id: "", sourceId: LINK_SOURCE, externalId: "", title: app.position, company: app.company, location: app.location,
    description: app.notes, matchedKeywords: [], score: 0, inIdf: false, status: "converted", fetchedAt: "",
  };
  const o = offer ?? fallback;
  if (!o.description?.trim()) throw new Error("Pas de description d'offre : ajoute-la via « Ajouter une offre par lien » ou dans les notes.");
  return { offer: o, detected: !!offer?.profile || !offer };
}

/** Relance l'adaptation pour une candidature existante (bouton dans la fiche). */
export async function prepareCvFor(app: Application): Promise<PlanCv> {
  const { offer, detected } = await offerFor(app);
  return prepareCv(app, offer, detected);
}

/** Mode secours sans API : prompt à coller dans une IA du navigateur. */
export async function cvPromptFor(app: Application): Promise<string> {
  const { offer, detected } = await offerFor(app);
  return promptManuel(offerText(offer), await modeleRequis(), detected ? app.profile : undefined);
}

/** Mode secours : valide la réponse collée (mêmes contrôles que Gemini) et la range comme un plan normal. */
export async function applyCvResponse(app: Application, reponse: string): Promise<PlanCv> {
  const { offer, detected } = await offerFor(app);
  return savePlan(app, offer, detected, planDepuisReponse(reponse, offerText(offer), await modeleRequis()));
}

/** .exe seulement : garde une copie du prompt en .md dans Documents\Basically myLife\cv-prompts. Renvoie le chemin. */
export async function savePromptFile(app: Application, prompt: string): Promise<string | null> {
  if (!isDesktop) return null;
  const { invoke: tauriInvoke } = await import("@tauri-apps/api/core");
  const nom = `${new Date().toISOString().slice(0, 16).replace(/[T:]/g, "-")} ${app.company} - ${app.position}`;
  return tauriInvoke<string>("enregistrer_prompt", { nom, contenu: prompt });
}

/** Erreurs où le mode secours (IA du navigateur) prend le relais : quota ou surcharge de Gemini. */
export const isGeminiUnavailable = (message: string) => /quota|trop de demandes|surcharg/i.test(message);

export const cvPreview = (app: Application) => (app.cv_plan ? apercu(app.cv_plan as PlanCv) : null);

/** Tout le CV adapté (sections du modèle + suggestions marquées), prêt à coller dans une copie du CV modèle Canva. */
export const cvText = (app: Application, m: ModeleCv | null | undefined) =>
  app.cv_plan && m && planCompatible(app.cv_plan as PlanCv, m) ? cvComplet(app.cv_plan as PlanCv, m) : null;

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
  const existing = await getVivant<JobOffer>(T.offers, id);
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
  const offer = app.offerId ? await getVivant<JobOffer>(T.offers, app.offerId) : undefined;
  const page = offer ? offerText(offer) : [app.position, app.company, app.notes].filter(Boolean).join("\n");
  if (page.length < 80) throw new Error("Pas assez d'infos sur l'offre ou l'entreprise pour préparer le kit.");
  const spontaneous = app.kind === "spontanee";
  const kit = await invoke<Kit>("cv-adapt", {
    action: "kit", page, mode: spontaneous ? "spontanee" : "offre", url: app.url,
    categorie: spontaneous && !offer?.profile ? undefined : app.profile, modele: await modeleRequis(),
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
  const offer = app.offerId ? await getVivant<JobOffer>(T.offers, app.offerId) : undefined;
  const page = offer ? offerText(offer) : [app.position, app.company, app.notes].filter(Boolean).join("\n");
  if (page.length < 40) throw new Error("Pas assez d'infos sur l'offre pour préparer l'entretien.");
  const entretien = await invoke<Entretien>("cv-adapt", { action: "entretien", page, categorie: app.profile, modele: await modeleRequis() });
  await patch<Application>(T.apps, app.id, { entretien });
  return entretien;
}
