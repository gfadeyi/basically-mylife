import { useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { modules } from "../modules/registry";
import { setPrefs, usePrefs } from "../core/prefs";
import { modulesActifs, OBLIGATOIRES_PROPRIO, type Profil } from "../core/profil";

/** Page « Mon profil » (#/profil) : prénom, nom visible des autres, compte, modules affichés. */
export function MonProfil({ profil, session }: { profil: Profil & { renommer: (n: string) => Promise<string | null> }; session: Session | null }) {
  const p = usePrefs();
  const [prenom, setPrenom] = useState<string | null>(null);
  const [visible, setVisible] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const proprio = profil.role === "owner";
  const actifs = modulesActifs(modules, p.modulesOff, profil.role);

  async function nommer(e: FormEvent) {
    e.preventDefault();
    if (visible == null) return;
    const err = await profil.renommer(visible);
    setMsg(err ?? "Nom enregistré.");
    if (!err) setVisible(null);
  }
  function basculer(id: string, on: boolean) {
    void setPrefs((x) => ({ modulesOff: on ? x.modulesOff.filter((m) => m !== id) : [...new Set([...x.modulesOff, id])] }));
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <section className="card gap-4" aria-label="Toi">
        <h2 className="text-base font-semibold">Toi</h2>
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

      <section className="card gap-3" aria-label="Compte">
        <h2 className="text-base font-semibold">Compte</h2>
        {session ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted">E-mail</dt><dd className="min-w-0 truncate">{session.user.email}</dd>
            <dt className="text-muted">Rôle</dt><dd>{proprio ? <>Propriétaire · <a className="underline" href="#/admin">Administration (invitations, comptes)</a></> : profil.role === "user" ? "Membre" : "…"}</dd>
          </dl>
        ) : (
          <p className="text-sm text-muted">Pas connecté : tes données restent sur cet appareil. « Cloud » en haut de page pour te connecter ou créer un compte avec un code d'invitation.</p>
        )}
      </section>

      <section className="card gap-3 lg:col-span-2" aria-label="Modules affichés">
        <h2 className="text-base font-semibold">Modules affichés</h2>
        <p className="text-sm text-muted">Un module retiré disparaît des menus, de l'accueil et de la recherche. Ses données restent, intactes : il suffit de le remettre.</p>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((m) => {
            const impose = proprio && OBLIGATOIRES_PROPRIO.includes(m.id);
            const on = actifs.some((x) => x.id === m.id);
            const dernier = on && actifs.length === 1;
            return (
              <li key={m.id}>
                <label className="flex items-center gap-3 rounded-lg border border-line px-3 py-2 text-sm">
                  <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={on} disabled={impose || dernier}
                    onChange={(e) => basculer(m.id, e.target.checked)} />
                  <span className="flex-1">{m.name}</span>
                  {impose && <span className="text-xs text-muted">toujours actif</span>}
                  {dernier && <span className="text-xs text-muted">au moins un</span>}
                </label>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
