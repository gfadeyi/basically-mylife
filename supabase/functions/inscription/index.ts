// Supabase Edge Function « inscription » : crée un compte seulement avec un code d'invitation valable.
// POST { email, password, code } -> { ok: true } (le client se connecte ensuite avec signInWithPassword).
// Publique (--no-verify-jwt) : un visiteur n'a pas encore de compte. Les inscriptions libres sont coupées dans
// Supabase (Auth > « Allow new users to sign up » désactivé), cette fonction passe par la clé service.
// Déploiement : supabase functions deploy inscription --no-verify-jwt
import { createClient } from "@supabase/supabase-js";
import { normaliserCode, verifierInscription } from "../../../src/core/inscription.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// Même message pour un code inconnu, expiré ou déjà pris : rien à apprendre en essayant.
const CODE_REFUSE = "Code d'invitation inconnu, expiré ou déjà utilisé.";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erreur: "POST uniquement" }, 405);
  let d: { email?: unknown; password?: unknown; code?: unknown };
  try { d = await req.json(); } catch { return json({ erreur: "Requête illisible." }, 400); }
  if (!d || typeof d !== "object") return json({ erreur: "Requête illisible." }, 400);
  const erreur = verifierInscription(d as Record<string, string>);
  if (erreur) return json({ erreur }, 400);
  const email = String(d.email).trim().toLowerCase(), password = String(d.password), code = normaliserCode(String(d.code))!;

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: valable, error: e1 } = await admin.rpc("invitation_valable", { p_code: code });
  if (e1) return json({ erreur: "Service indisponible, réessaie plus tard." }, 503);
  if (!valable) return json({ erreur: CODE_REFUSE }, 403);

  const { data: cree, error: e2 } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (e2 || !cree.user) {
    const deja = /already|registered|exists/i.test(e2?.message ?? "");
    return json({ erreur: deja ? "Un compte existe déjà avec cette adresse : connecte-toi." : "Création du compte impossible, réessaie plus tard." }, deja ? 409 : 500);
  }
  // Le code est pris au même moment par une autre inscription : on annule ce compte.
  const { data: pris, error: e3 } = await admin.rpc("utiliser_invitation", { p_code: code, p_user: cree.user.id });
  if (e3 || !pris) {
    await admin.auth.admin.deleteUser(cree.user.id);
    return json({ erreur: CODE_REFUSE }, 403);
  }
  return json({ ok: true });
});
