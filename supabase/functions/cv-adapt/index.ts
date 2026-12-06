// Supabase Edge Function « cv-adapt » (Deno).
// POST { action: "plan", offre: string, categorie?: Categorie }           -> PlanCv (aucune action Canva)
// POST { action: "appliquer", plan: PlanCv, enregistrer: boolean }      -> ResultatCanva (copie + adaptation dans Canva)
// Secrets : ANTHROPIC_API_KEY, CANVA_MCP_TOKEN (jeton OAuth Canva), CANVA_MCP_URL (optionnel).
// HYPOTHÈSE : la CLI Supabase embarque les imports relatifs hors de supabase/functions (à vérifier au 1er déploiement ;
// sinon déplacer src/modules/career/cv-canva/ dans supabase/functions/_shared/ et l'importer depuis l'app par alias).
import { appliquerDansCanva, planifierCv, PlanInvalideError } from "../../../src/modules/career/cv-canva/server.ts";
import type { Categorie, PlanCv } from "../../../src/modules/career/cv-canva/index.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

type Requete =
  | { action: "plan"; offre: string; categorie?: Categorie }
  | { action: "appliquer"; plan: PlanCv; enregistrer: boolean };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erreur: "POST uniquement" }, 405);

  let body: Requete;
  try {
    body = await req.json();
  } catch {
    return json({ erreur: "JSON invalide" }, 400);
  }

  try {
    if (body.action === "plan") {
      if (!body.offre?.trim()) return json({ erreur: "offre vide" }, 400);
      return json(await planifierCv(body.offre, { categorie: body.categorie }));
    }
    if (body.action === "appliquer") {
      const token = Deno.env.get("CANVA_MCP_TOKEN");
      if (!token) return json({ erreur: "CANVA_MCP_TOKEN non configuré" }, 500);
      const resultat = await appliquerDansCanva(body.plan, token, {
        enregistrer: body.enregistrer === true,
        mcpUrl: Deno.env.get("CANVA_MCP_URL") ?? undefined,
      });
      return json(resultat);
    }
    return json({ erreur: "action inconnue" }, 400);
  } catch (e) {
    const status = e instanceof PlanInvalideError ? 422 : 500;
    return json({ erreur: e instanceof Error ? e.message : String(e) }, status);
  }
});
