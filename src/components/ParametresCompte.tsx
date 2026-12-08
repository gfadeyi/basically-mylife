import { useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { modules } from "../modules/registry";
import { arrange, deplacer, ordonner, setPrefs, usePrefs } from "../core/prefs";
import { modulesActifs, OBLIGATOIRES_PROPRIO, type Profil } from "../core/profil";
import type { ModuleDefinition } from "../core/module";
import { LABEL } from "./SyncPanel";
import type { useSync } from "./useSync";

type ProfilComplet = Profil & { renommer: (n: string) => Promise<string | null> };

/** Prénom (bonjour) et nom visible des autres comptes. */
export function CarteToi({ profil, session }: { profil: ProfilComplet; session: Session | null }) {
  const p = usePrefs();
  const [prenom, setPrenom] = useState<string | null>(null);
  const [visible, setVisible] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  async function nommer(e: FormEvent) {
    e.preventDefault();
    if (visible == null) return;
    const err = await profil.renommer(visible);
    setMsg(err ?? "Nom enregistré.");
    if (!err) setVisible(null);
  }
  return (
    <section className="card gap-4" aria-label="Toi">
      <h3 className="text-base font-semibold">Profil</h3>
      <label className="flex flex-col gap-1"><span className="label">Prénom ou surnom (affiché dans le bonjour)</span>
        <input className="input max-w-xs" maxLength={40} value={prenom ?? p.name ?? ""} onChange={(e) => setPrenom(e.target.value)}
          onBlur={() => { if (prenom != null) { const n = prenom.trim(); void setPrefs(() => ({ name: n || undefined })).then(() => setPrenom(null)); } }} /></label>
      {session && (
        <form onSubmit={nommer} className="flex flex-col gap-1" aria-label="Nom visible des autres">
          <label className="flex flex-col gap-1"><span className="label">Nom visible des autres (amis, classements)</span>
            <span className="flex flex-wrap gap-2">
              <input className="input max-w-xs" maxLength={40} value={visible ?? profil.displayName} onChange={(e) => setVisible(e.target.value)} placeholder="Ex. Sam B." />
              <button className="btn" disabled={visible == null}>Enregistrer</button>
            </span>
          </label>
          <p className="text-xs text-muted">Seul ce nom est montré aux autres comptes : jamais ton e-mail ni tes données. <a className="underline" href="#/amis">Amis et classement</a></p>
        </form>
      )}
      {msg && <p className="text-sm text-lime" role="status">{msg}</p>}
    </section>
  );
}

const quand = (d: Date | null) => (d ? d.toLocaleString("fr-FR", { weekday: "short", hour: "2-digit", minute: "2-digit" }) : "pas encore");

/** Compte : e-mail, rôle, état de la synchro, synchro forcée, déconnexion. */
export function CarteCompte({ profil, sync, ouvrirSync }: { profil: ProfilComplet; sync: ReturnType<typeof useSync>; ouvrirSync: () => void }) {
  const [msg, setMsg] = useState("");
  const [occupe, setOccupe] = useState(false);
  const { session } = sync;
  const proprio = profil.role === "owner";
  async function faire(f: () => Promise<boolean | void>, ok: string) {
    setOccupe(true); setMsg("");
    try { setMsg((await f()) === false ? "La synchro n'a pas abouti : réessaie dans un instant." : ok); }
    catch { setMsg("La synchro n'a pas abouti : réessaie dans un instant."); }
    finally { setOccupe(false); }
  }
  return (
    <section className="card gap-4" aria-label="Compte">
      <h3 className="text-base font-semibold">Compte et synchro</h3>
      {session ? (
        <>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted">E-mail</dt><dd className="min-w-0 truncate">{session.user.email}</dd>
            <dt className="text-muted">Rôle</dt><dd>{proprio ? <>Propriétaire · <a className="underline" href="#/admin">Administration (invitations, comptes)</a></> : profil.role === "user" ? "Membre" : "…"}</dd>
            <dt className="text-muted">Synchro</dt><dd>{LABEL[sync.state]}</dd>
            <dt className="text-muted">Dernière</dt><dd>{quand(sync.lastSync)}</dd>
          </dl>
          <div className="flex flex-wrap gap-2">
            <button className="btn" disabled={occupe} onClick={() => void faire(sync.run, "Synchronisé.")}>Synchroniser maintenant</button>
            <button className="btn-ghost" disabled={occupe} onClick={() => void faire(sync.fullResync, "Tout a été récupéré et renvoyé.")}>Tout resynchroniser</button>
            <button className="btn-ghost ml-auto hover:text-coral" disabled={occupe} onClick={() => void sync.signOut()}>Se déconnecter</button>
          </div>
        </>
      ) : sync.state === "local" ? (
        <p className="text-sm text-muted">Synchro non configurée sur cette version : tes données restent sur cet appareil.</p>
      ) : (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted">Pas connecté : tes données restent sur cet appareil. Connecte-toi pour les retrouver partout, ou crée un compte avec un code d'invitation.</p>
          <button className="btn-accent" onClick={ouvrirSync}>Se connecter</button>
        </div>
      )}
      {(msg || sync.error) && <p className="text-sm text-muted" role="status">{msg || sync.error}</p>}
    </section>
  );
}

/** Flèches d'ordre (un cran vers le haut ou le bas). */
function Ordre({ nom, premier, dernier, bouger }: { nom: string; premier: boolean; dernier: boolean; bouger: (d: -1 | 1) => void }) {
  return (
    <span className="flex gap-1">
      <button className="btn btn-sm" disabled={premier} onClick={() => bouger(-1)} aria-label={`Monter ${nom}`}>↑</button>
      <button className="btn btn-sm" disabled={dernier} onClick={() => bouger(1)} aria-label={`Descendre ${nom}`}>↓</button>
    </span>
  );
}

/** Modules affichés et leur ordre (navigation, accueil). Le propriétaire garde ses modules obligatoires. */
export function ModulesAffiches({ role }: { role: Profil["role"] }) {
  const p = usePrefs();
  const proprio = role === "owner";
  const actifs = modulesActifs(modules, p.modulesOff, role);
  const tous = ordonner(modules, p.modulesOrdre);
  const basculer = (id: string, on: boolean) =>
    void setPrefs((x) => ({ modulesOff: on ? x.modulesOff.filter((m) => m !== id) : [...new Set([...x.modulesOff, id])] }));
  const bouger = (id: string, d: -1 | 1) => void setPrefs((x) => ({ modulesOrdre: deplacer(ordonner(modules, x.modulesOrdre).map((m) => m.id), id, d) }));
  return (
    <section className="card gap-3" aria-label="Modules affichés">
      <h3 className="text-base font-semibold">Modules</h3>
      <p className="text-sm text-muted">Un module retiré disparaît des menus, de l'accueil et de la recherche. Ses données restent, intactes.</p>
      <ul className="flex flex-col gap-2">
        {tous.map((m, i) => {
          const impose = proprio && OBLIGATOIRES_PROPRIO.includes(m.id);
          const on = actifs.some((x) => x.id === m.id);
          const dernier = on && actifs.length === 1;
          return (
            <li key={m.id} className="flex items-center gap-3 rounded-lg border border-line px-3 py-2 text-sm">
              <label className="flex flex-1 items-center gap-3">
                <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={on} disabled={impose || dernier}
                  onChange={(e) => basculer(m.id, e.target.checked)} />
                <span className="flex-1">{m.name}</span>
                {impose && <span className="text-xs text-muted">toujours actif</span>}
                {dernier && <span className="text-xs text-muted">au moins un</span>}
              </label>
              <Ordre nom={m.name} premier={i === 0} dernier={i === tous.length - 1} bouger={(d) => bouger(m.id, d)} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Tuiles de l'accueil : affichées ou non, et leur ordre (comme « Personnaliser » sur l'accueil). */
export function TuilesAccueil({ actifs }: { actifs: ModuleDefinition[] }) {
  const p = usePrefs();
  const tuiles = actifs.flatMap((m) => m.tiles.map((t) => ({ key: `${m.id}.${t.id}`, m, t })));
  const { shown, hidden } = arrange(tuiles, p);
  const bouger = (k: string, d: -1 | 1) => void setPrefs((x) => {
    const vues = arrange(tuiles, x).shown.map((t) => t.key); // relu à l'écriture : deux clics rapides font deux crans
    return { order: [...deplacer(vues, k, d), ...x.order.filter((o) => !vues.includes(o))] };
  });
  return (
    <section className="card gap-3" aria-label="Tuiles de l'accueil">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-semibold">Tuiles de l'accueil</h3>
        <button className="btn-ghost btn-sm" onClick={() => void setPrefs(() => ({ order: [], hidden: [], sizes: {} }))}>Disposition d'origine</button>
      </div>
      <ul className="flex flex-col gap-2">
        {[...shown, ...hidden].map(({ key, m, t }, i) => {
          const vue = i < shown.length;
          return (
            <li key={key} className="flex items-center gap-3 rounded-lg border border-line px-3 py-2 text-sm">
              <label className="flex min-w-0 flex-1 items-center gap-3">
                <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={vue}
                  onChange={(e) => { const on = e.target.checked; void setPrefs((x) => ({ hidden: on ? x.hidden.filter((h) => h !== key) : [...x.hidden, key] })); }} />
                <span className="min-w-0 flex-1 truncate">{t.title} <span className="text-muted">· {m.name}</span></span>
              </label>
              {vue && <Ordre nom={t.title} premier={i === 0} dernier={i === shown.length - 1} bouger={(d) => bouger(key, d)} />}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
