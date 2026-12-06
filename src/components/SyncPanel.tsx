import { useRef, useState, type FormEvent } from "react";
import { supabase } from "../core/supabase";
import { downloadBackup, importBackup } from "../core/sync";
import type { useSync } from "./useSync";

const LABEL = {
  local: "Local uniquement",
  "signed-out": "Cloud : non connecté",
  idle: "Synchronisé",
  syncing: "Synchronisation…",
  error: "Erreur de synchro",
} as const;

export function SyncBadge(props: { sync: ReturnType<typeof useSync>; onClick: () => void }) {
  const { state } = props.sync;
  const dot = state === "idle" ? "bg-lime" : state === "error" ? "bg-coral" : state === "syncing" ? "bg-sky animate-pulse" : "bg-muted";
  return (
    <button className="btn" onClick={props.onClick}>
      <span className={`h-2 w-2 rounded-full ${dot}`} />
      {LABEL[state]}
    </button>
  );
}

export function SyncPanel(props: { sync: ReturnType<typeof useSync>; onClose: () => void }) {
  const { sync } = props;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function signIn(e: FormEvent) {
    e.preventDefault();
    const { error } = await supabase!.auth.signInWithPassword({ email, password });
    setMsg(error ? error.message : "Connecté.");
  }

  async function onImport(file?: File) {
    if (!file) return;
    try {
      setMsg(`${await importBackup(file)} élément(s) importé(s).`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Import impossible");
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/70 p-4 backdrop-blur-sm" onClick={props.onClose}>
      <div
        style={{ "--accent": "var(--color-lime)" } as React.CSSProperties}
        className="w-full max-w-md space-y-5 rounded-2xl border border-line bg-panel p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Données & synchronisation</h2>
          <button className="text-muted hover:text-text" onClick={props.onClose} aria-label="Fermer">×</button>
        </div>

        <section className="space-y-2">
          <h3 className="text-xs uppercase tracking-widest text-muted">Cloud (Supabase)</h3>
          {!supabase && (
            <p className="text-sm text-muted">
              Non configuré : les données restent sur cet appareil. Renseigne <code>.env</code> (voir docs/synchro-et-web.md) pour
              partager les mêmes données entre tous tes appareils.
            </p>
          )}
          {supabase && !sync.session && (
            <form onSubmit={signIn} className="space-y-2">
              <input className="input" type="email" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} />
              <input className="input" type="password" placeholder="Mot de passe" value={password} onChange={(e) => setPassword(e.target.value)} />
              <button className="btn-accent w-full">Se connecter</button>
            </form>
          )}
          {supabase && sync.session && (
            <div className="space-y-2 text-sm">
              <p>
                Connecté : <span className="text-muted">{sync.session.user.email}</span>
              </p>
              <p className="text-muted">
                Dernière synchro : {sync.lastSync ? sync.lastSync.toLocaleTimeString("fr-FR") : "—"}
              </p>
              {sync.error && <p className="text-coral">{sync.error}</p>}
              <div className="flex gap-2">
                <button className="btn-accent" onClick={sync.run}>Synchroniser maintenant</button>
                <button className="btn" onClick={() => supabase!.auth.signOut()}>Déconnexion</button>
              </div>
            </div>
          )}
        </section>

        <section className="space-y-2">
          <h3 className="text-xs uppercase tracking-widest text-muted">Sauvegarde fichier</h3>
          <p className="text-sm text-muted">Export/import JSON, fusionné sans doublons (la version la plus récente gagne).</p>
          <div className="flex gap-2">
            <button className="btn" onClick={downloadBackup}>Exporter</button>
            <button className="btn" onClick={() => fileRef.current?.click()}>Importer</button>
            <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => onImport(e.target.files?.[0])} />
          </div>
        </section>

        {msg && <p className="text-sm text-lime">{msg}</p>}
      </div>
    </div>
  );
}
