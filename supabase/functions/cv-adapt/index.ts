// Supabase Edge Function « cv-adapt » (Deno).
// Chaque demande porte aussi « modele: ModeleCv » : le CV modèle du compte (validé ici, voir cv-canva/modele.ts) ; sans lui : 400.
// POST { action: "plan", offre: string, categorie?: Categorie }           -> PlanCv (aucune action Canva)
// POST { action: "kit", page: string, mode: "offre"|"spontanee", categorie?, url? } -> Kit (message, lettre, contacts…)
// POST { action: "entretien", page: string, categorie? }                -> Entretien (pitch, questions, réponses)
// POST { action: "structurer", texte: string } (sans modele)             -> Structure (CV importé rangé en champs, à contrôler côté appli)
// Secrets : GEMINI_API_KEY, GEMINI_MODEL (facultatif, gemini-3.5-flash-lite par défaut).
// HYPOTHÈSE : la CLI Supabase embarque les imports relatifs hors de supabase/functions (à vérifier au 1er déploiement ;
// sinon déplacer src/modules/career/cv-canva/ dans supabase/functions/_shared/ et l'importer depuis l'app par alias).
import { planifierCv, PlanInvalideError, preparerEntretien, preparerKit, QuotaGeminiError, structurerCv, TEXTE_MAX } from "../../../src/modules/career/cv-canva/server.ts";
import { ModeleCvSchema, type Categorie, type KitMode } from "../../../src/modules/career/cv-canva/index.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

type Requete =
  | { action: "plan"; offre: string; categorie?: Categorie }
  | { action: "kit"; page: string; mode: KitMode; categorie?: Categorie; url?: string }
  | { action: "entretien"; page: string; categorie?: Categorie }
  | { action: "structurer"; texte: string }
  | { action: "etat" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erreur: "POST uniquement" }, 405);

  let body: Requete & { modele?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ erreur: "JSON invalide" }, 400);
  }
  if (!body || typeof body !== "object") return json({ erreur: "JSON invalide" }, 400);
  // Paramètres → Clés : présence de la clé seulement, jamais sa valeur
  if (body.action === "etat") return json({ gemini: !!Deno.env.get("GEMINI_API_KEY"), modele: Deno.env.get("GEMINI_MODEL") || "gemini-3.5-flash-lite" });
  // import d'un CV dans Mon CV : pas encore de modèle, c'est justement ce qu'on construit
  if (body.action === "structurer") {
    if (typeof body.texte !== "string" || !body.texte.trim()) return json({ erreur: "texte vide" }, 400);
    if (body.texte.length > TEXTE_MAX) return json({ erreur: "CV trop long" }, 413);
    try { return json(await structurerCv(body.texte)); }
    catch (e) { return json({ erreur: e instanceof Error ? e.message : String(e) }, e instanceof QuotaGeminiError ? 429 : 500); }
  }
  const lu = ModeleCvSchema.safeParse(body.modele);
  if (!lu.success) return json({ erreur: "CV modèle manquant ou invalide : complète-le dans Carrière → Mon CV." }, 400);
  const m = lu.data;

  try {
    if (body.action === "plan") {
      if (!body.offre?.trim()) return json({ erreur: "offre vide" }, 400);
      return json(await planifierCv(body.offre, m, { categorie: body.categorie }));
    }
    if (body.action === "kit") {
      if (!body.page?.trim()) return json({ erreur: "page vide" }, 400);
      return json(await preparerKit(body.page, m, { mode: body.mode === "spontanee" ? "spontanee" : "offre", categorie: body.categorie, url: body.url }));
    }
    if (body.action === "entretien") {
      if (!body.page?.trim()) return json({ erreur: "page vide" }, 400);
      return json(await preparerEntretien(body.page, m, { categorie: body.categorie }));
    }
    return json({ erreur: "action inconnue" }, 400);
  } catch (e) {
    const status = e instanceof QuotaGeminiError ? 429 : e instanceof PlanInvalideError ? 422 : 500;
    return json({ erreur: e instanceof Error ? e.message : String(e) }, status);
  }
});
