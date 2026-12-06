// Supabase Edge Function « offre-lien » : lit la page d'une offre à partir de son lien (le navigateur ne peut pas,
// à cause du CORS). POST { url } -> RawOffer { title, company, location, description, url, ... }.
// POST { url, mode: "entreprise" } -> CompanyPage (candidature spontanée).
// Réservée aux utilisateurs connectés (vérification JWT par défaut de Supabase).
import { fetchCompanyFromUrl, fetchOfferFromUrl } from "../../../src/modules/career/veille/lien.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erreur: "POST uniquement" }, 405);
  try {
    const { url, mode } = await req.json();
    if (typeof url !== "string" || !url.trim()) return json({ erreur: "url manquante" }, 400);
    return json(mode === "entreprise" ? await fetchCompanyFromUrl(url) : await fetchOfferFromUrl(url));
  } catch (e) {
    return json({ erreur: e instanceof Error ? e.message : String(e) }, 422);
  }
});
