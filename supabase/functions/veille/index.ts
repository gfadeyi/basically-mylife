// Supabase Edge Function « veille » : recherche automatique d'offres d'alternance.
// Appelée deux modes :
//  - par le cron Postgres (supabase/cron.sql) avec  Authorization: Bearer <VEILLE_CRON_SECRET>  -> tous les utilisateurs ;
//  - par l'app (bouton « Lancer la veille ») avec le jeton de l'utilisateur connecté -> ses sources uniquement.
// Lit les sources (table career_job_sources dans `records`), exécute les mêmes adaptateurs que l'app,
// classe les offres et écrit les nouvelles dans `records` (career_job_offers). La synchro les amène sur chaque appareil.
// Déployer avec : supabase functions deploy veille --no-verify-jwt   (le contrôle d'accès est fait ici)
// Secrets : VEILLE_CRON_SECRET (SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY sont fournis par Supabase).
import { createClient } from "@supabase/supabase-js";
import { ADAPTERS } from "../../../src/modules/career/veille/adapters.ts";
import { classifyOffer } from "../../../src/modules/career/classify.ts";
import { offerId } from "../../../src/modules/career/offerId.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const SOURCES = "career_job_sources";
const OFFERS = "career_job_offers";
// L'adaptateur « demo » ne sert qu'à essayer l'app : jamais exécuté par le serveur.
const SERVER_ADAPTERS = new Set(["rss", "labonnealternance"]);

interface SourceRow { user_id: string; id: string; data: { id: string; name: string; adapter: string; config?: Record<string, string>; enabled: boolean } & Record<string, unknown> }

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erreur: "POST uniquement" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const auth = req.headers.get("Authorization") ?? "";
  const cronSecret = Deno.env.get("VEILLE_CRON_SECRET");

  // Qui appelle ? Le cron (tous les utilisateurs) ou un utilisateur connecté (lui seul).
  let onlyUser: string | null = null;
  if (!(cronSecret && auth === `Bearer ${cronSecret}`)) {
    const { data, error } = await admin.auth.getUser(auth.replace(/^Bearer /, ""));
    if (error || !data.user) return json({ erreur: "Non autorisé" }, 401);
    onlyUser = data.user.id;
  }

  let q = admin.from("records").select("user_id,id,data").eq("table_name", SOURCES).eq("deleted", 0);
  if (onlyUser) q = q.eq("user_id", onlyUser);
  const { data: sources, error } = await q;
  if (error) return json({ erreur: error.message }, 500);

  const results = [];
  for (const s of (sources ?? []) as SourceRow[]) {
    const src = s.data;
    if (!src.enabled || !SERVER_ADAPTERS.has(src.adapter)) continue;
    const now = Date.now();
    let fetched = 0, added = 0, lastError: string | undefined;
    try {
      const raw = await ADAPTERS[src.adapter].fetch(src.config ?? {}, fetch);
      fetched = raw.length;
      const withIds = await Promise.all(raw.map(async (r) => ({ r, id: await offerId(src.id, r.externalId) })));

      // Offres déjà connues de cet utilisateur : on ne touche pas à leur statut (gardée, ignorée…).
      const known = new Set<string>();
      for (let i = 0; i < withIds.length; i += 200) {
        const { data, error } = await admin.from("records").select("id")
          .eq("user_id", s.user_id).eq("table_name", OFFERS).in("id", withIds.slice(i, i + 200).map((x) => x.id));
        if (error) throw error;
        for (const row of data ?? []) known.add(row.id);
      }

      const rows = withIds.filter(({ id }) => !known.has(id)).map(({ r, id }) => {
        const c = classifyOffer(r);
        const rec = {
          id, sourceId: src.id, ...r,
          profile: c.profile, matchedKeywords: c.matchedKeywords, score: c.score, inIdf: c.inIdf,
          status: "new", fetchedAt: new Date(now).toISOString(), updatedAt: now, deleted: 0,
        };
        return { user_id: s.user_id, table_name: OFFERS, id, updated_at: now, deleted: 0, data: rec };
      });
      for (let i = 0; i < rows.length; i += 500) {
        const { error } = await admin.from("records")
          .upsert(rows.slice(i, i + 500), { onConflict: "user_id,table_name,id", ignoreDuplicates: true });
        if (error) throw error;
      }
      added = rows.length;
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
    }
    // Trace sur la source (visible dans l'app : « dernière exécution », erreur éventuelle).
    const data = { ...src, lastRunAt: new Date(now).toISOString(), lastError, updatedAt: now };
    await admin.from("records").update({ data, updated_at: now })
      .eq("user_id", s.user_id).eq("table_name", SOURCES).eq("id", s.id);
    results.push({ source: src.name, fetched, added, ...(lastError ? { error: lastError } : {}) });
  }
  return json({ results });
});
