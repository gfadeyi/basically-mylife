import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../core/supabase";
import { afficherCode, nouveauCode } from "../core/inscription";
import type { Role } from "../core/modulesActifs";

interface Invitation { code: string; created_at: string; expires_at: string; used_by: string | null; used_at: string | null }
interface Compte { user_id: string; display_name: string; role: Role; created_at: string }

const jour = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
// utilisée : used_at fait foi (used_by redevient null si le compte invité est supprimé)
const etat = (i: Invitation, now: number) => (i.used_at || i.used_by ? "utilisée" : Date.parse(i.expires_at) <= now ? "expirée" : "valable");

/**
 * Page Administration (#/admin), réservée au propriétaire : invitations (créer, copier, retirer) et comptes.
 * Les droits sont tenus par la base (RLS de supabase/comptes.sql) : cette page ne fait qu'afficher ce qu'elle autorise.
 */
export function Admin({ role, session }: { role: Role | null; session: Session | null }) {
  const [invitations, setInvitations] = useState<Invitation[] | null>(null);
  const [comptes, setComptes] = useState<Compte[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [occupe, setOccupe] = useState(false);
  const uid = session?.user.id;
  const proprio = role === "owner" && !!uid && !!supabase;

  const demande = useRef(0);
  const charger = useCallback(async () => {
    if (!supabase) return;
    const n = ++demande.current; // une réponse plus ancienne n'écrase jamais une plus récente
    const [inv, prof] = await Promise.all([
      supabase.from("invitations").select("code, created_at, expires_at, used_by, used_at").order("created_at", { ascending: false }),
      supabase.from("profiles").select("user_id, display_name, role, created_at").order("created_at"),
    ]);
    if (n !== demande.current) return;
    if (inv.error || prof.error) {
      setMsg({ ok: false, t: `Lecture ${inv.error ? "des invitations" : "des comptes"} impossible : vérifie la connexion (et que comptes.sql a été exécuté).` });
      return; // on garde ce qui était affiché plutôt que des listes vides trompeuses
    }
    setInvitations(inv.data as Invitation[]);
    setComptes(prof.data as Compte[]);
  }, []);
  useEffect(() => { if (proprio) void charger(); }, [proprio, charger]);

  if (!proprio) {
    return <p className="card max-w-xl text-sm">{!uid ? "Connecte-toi pour accéder à l'administration." : role === null ? "Lecture du rôle…" : "Réservé au propriétaire de l'instance."}</p>;
  }

  async function creer() {
    setOccupe(true); setMsg(null);
    try {
      for (let essai = 0; essai < 3; essai++) { // code déjà pris (très improbable) : on en tire un autre
        const code = nouveauCode();
        const { error } = await supabase!.from("invitations").insert({ code, created_by: uid });
        if (!error) { setMsg({ ok: true, t: `Invitation créée : ${afficherCode(code)}. Valable 30 jours, une seule fois.` }); await charger(); return; }
        if (error.code !== "23505") break;
      }
      setMsg({ ok: false, t: "Création impossible : réessaie plus tard." });
    } finally { setOccupe(false); }
  }
  async function retirer(code: string) {
    setOccupe(true); setMsg(null);
    try {
      const { data, error } = await supabase!.from("invitations").delete().eq("code", code).is("used_at", null).select("code");
      setMsg(error ? { ok: false, t: "Retrait impossible : vérifie la connexion." }
        : !data?.length ? { ok: false, t: "Retrait impossible : invitation déjà utilisée." }
        : { ok: true, t: `Invitation ${afficherCode(code)} retirée.` });
      await charger();
    } finally { setOccupe(false); }
  }
  async function copier(i: Invitation) {
    const code = i.code;
    if (etat(i, Date.now()) !== "valable") { setMsg({ ok: false, t: `Le code ${afficherCode(code)} vient d'expirer.` }); await charger(); return; }
    try { await navigator.clipboard.writeText(afficherCode(code)); setMsg({ ok: true, t: `Code ${afficherCode(code)} copié.` }); }
    catch { setMsg({ ok: false, t: "Copie impossible : recopie le code à la main." }); }
  }

  const now = Date.now();
  const nomDe = (id: string | null) => comptes.find((c) => c.user_id === id)?.display_name || "un compte";
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[3fr_2fr]">
      <section className="card gap-3" aria-label="Invitations">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Invitations</h2>
          <button className="btn-accent" disabled={occupe} onClick={() => void creer()}>Créer une invitation</button>
        </header>
        <p className="text-sm text-muted">Donne le code à la personne : dans « Cloud », elle choisit « J'ai un code d'invitation ». Un code sert une fois, pendant 30 jours.</p>
        {msg && <p className={`text-sm ${msg.ok ? "text-lime" : "text-coral"}`} role={msg.ok ? "status" : "alert"}>{msg.t}</p>}
        {invitations === null ? <p className="text-sm text-muted">Chargement…</p> : invitations.length === 0 ? <p className="text-sm text-muted">Aucune invitation pour l'instant.</p> : (
          <ul className="flex flex-col divide-y divide-line">
            {invitations.map((i) => {
              const e = etat(i, now);
              return (
                <li key={i.code} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                  <code className="font-semibold tracking-wider">{afficherCode(i.code)}</code>
                  <span className={e === "valable" ? "text-lime" : "text-muted"}>{e}</span>
                  <span className="text-muted">{e === "utilisée" ? `par ${nomDe(i.used_by)}${i.used_at ? `, le ${jour(i.used_at)}` : ""}` : `créée le ${jour(i.created_at)}, jusqu'au ${jour(i.expires_at)}`}</span>
                  {e === "valable" && (
                    <span className="ml-auto flex gap-2">
                      <button className="btn btn-sm" onClick={() => void copier(i)} aria-label={`Copier le code ${afficherCode(i.code)}`}>Copier</button>
                      <button className="btn btn-sm" disabled={occupe} onClick={() => void retirer(i.code)} aria-label={`Retirer l'invitation ${afficherCode(i.code)}`}>Retirer</button>
                    </span>
                  )}
                  {e === "expirée" && <button className="btn btn-sm ml-auto" disabled={occupe} onClick={() => void retirer(i.code)} aria-label={`Retirer l'invitation ${afficherCode(i.code)}`}>Retirer</button>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section className="card gap-3" aria-label="Comptes">
        <h2 className="text-base font-semibold">Comptes ({comptes.length})</h2>
        <p className="text-sm text-muted">Seul le nom visible est affiché : jamais les e-mails ni les données des comptes.</p>
        <ul className="flex flex-col divide-y divide-line text-sm">
          {comptes.map((c) => (
            <li key={c.user_id} className="flex items-center gap-3 py-2">
              <span className="flex-1 truncate">{c.display_name || <span className="text-muted">sans nom</span>}{c.user_id === uid && <span className="text-muted"> (toi)</span>}</span>
              <span className="text-muted">{c.role === "owner" ? "Propriétaire" : "Membre"} · depuis le {jour(c.created_at)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
