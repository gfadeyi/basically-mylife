import { useEffect, useRef, useState, type FormEvent } from "react";
import { supabase } from "../core/supabase";
import { downloadBackup, importBackup } from "../core/sync";
import { verifierInscription } from "../core/inscription";
import { LAST_EMAIL_KEY, type useSync } from "./useSync";

export const LABEL = {
  local: "Local uniquement",
  "signed-out": "Cloud : non connecté",
  idle: "Synchronisé",
  syncing: "Synchronisation…",
  error: "Erreur de synchro",
  offline: "Hors ligne",
} as const;

/** Bandeau bien visible quand cet appareil n'est pas relié au cloud : ses données ne sont alors pas partagées. */
export function SignedOutBanner(props: { sync: ReturnType<typeof useSync>; onClick: () => void }) {
  const { sync } = props;
  if (!supabase || !sync.ready || sync.session) return null;
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-coral/50 bg-coral/10 px-4 py-3 text-sm"
    >
      <p>
        <strong className="text-coral">{sync.lost ? "Session cloud expirée." : "Cet appareil n'est pas connecté au cloud."}</strong>{" "}
        Ce que tu vois ici n'est pas synchronisé avec tes autres appareils. Connecte-toi : tes données locales seront fusionnées, rien n'est perdu.
      </p>
      <button className="btn btn-sm shrink-0" onClick={props.onClick}>Se connecter</button>
    </div>
  );
}

/** Hors ligne : rassure, rien n'est perdu ; tout part dès le retour du réseau. */
export function OfflineBanner() {
  // suit le réseau directement : utile aussi sans compte cloud (l'appli reste utilisable)
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(navigator.onLine);
    window.addEventListener("online", on);
    window.addEventListener("offline", on);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", on); };
  }, []);
  if (online) return null;
  return (
    <div role="status" className="rounded-2xl border border-line bg-panel-2 px-4 py-3 text-sm">
      <strong>Hors ligne.</strong> Tu peux continuer : tout est gardé sur cet appareil et sera synchronisé dès le retour du réseau.
    </div>
  );
}

export function SyncBadge(props: { sync: ReturnType<typeof useSync>; onClick: () => void }) {
  const { state, lastSync } = props.sync;
  const dot =
    state === "idle" ? "bg-lime" : state === "error" || state === "signed-out" ? "bg-coral" : state === "syncing" ? "bg-sky animate-pulse" : "bg-muted";
  const title = lastSync ? `Dernière synchro : ${lastSync.toLocaleTimeString("fr-FR")}` : undefined;
  return (
    <button className="btn btn-sm shrink-0" onClick={props.onClick} title={title}>
      <span className={`h-2 w-2 rounded-full ${dot}`} />
      {LABEL[state]}
    </button>
  );
}

export function SyncPanel(props: { sync: ReturnType<typeof useSync>; onClose: () => void }) {
  const { sync } = props;
  const [email, setEmail] = useState(() => localStorage.getItem(LAST_EMAIL_KEY) ?? "");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [mode, setMode] = useState<"connexion" | "inscription">("connexion");
  const { onClose } = props;
  useEffect(() => { // Échap ferme, comme les autres fenêtres
    const on = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [onClose]);
  const [code, setCode] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  async function signIn(e: FormEvent) {
    e.preventDefault();
    const { error } = await supabase!.auth.signInWithPassword({ email, password });
    setMsg(error ? error.message : "Connecté. Synchronisation en cours…");
  }

  /** Création de compte avec un code d'invitation (fonction serveur « inscription »), puis connexion. */
  async function inscrire(e: FormEvent) {
    e.preventDefault();
    const mail = email.trim(); // le serveur crée le compte avec l'adresse nettoyée : on se connecte avec la même
    const err = verifierInscription({ email: mail, password, code });
    if (err) { setMsg(err); return; }
    setMsg("Création du compte…");
    const { error } = await supabase!.functions.invoke("inscription", { body: { email: mail, password, code } });
    if (error) {
      let m = "Création du compte impossible : vérifie ta connexion puis réessaie.";
      try { m = ((await (error as { context?: Response }).context?.json()) as { erreur?: string })?.erreur ?? m; } catch { /* message par défaut */ }
      setMsg(m);
      return;
    }
    const r = await supabase!.auth.signInWithPassword({ email: mail, password });
    setMsg(r.error ? "Compte créé. Connecte-toi avec ton e-mail et ton mot de passe." : "Compte créé, bienvenue !");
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
    <div data-overlay className="fixed inset-0 z-50 grid place-items-center bg-ink/70 p-4 backdrop-blur-sm" onClick={props.onClose}>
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
          <h3 className="text-sm font-semibold">Cloud (Supabase)</h3>
          {!supabase && (
            <p className="text-sm text-muted">
              Non configuré : les données restent sur cet appareil. Renseigne <code>.env</code> (voir docs/synchro-et-web.md) pour
              partager les mêmes données entre tous tes appareils.
            </p>
          )}
          {supabase && !sync.session && mode === "connexion" && (
            <form onSubmit={signIn} className="space-y-2" aria-label="Connexion">
              <p className="text-sm text-muted">Une seule fois par appareil : la session reste ensuite ouverte.</p>
              <input className="input" type="email" autoComplete="username" placeholder="E-mail" aria-label="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} />
              <input className="input" type="password" autoComplete="current-password" placeholder="Mot de passe" aria-label="Mot de passe" value={password} onChange={(e) => setPassword(e.target.value)} />
              <button className="btn-accent w-full">Se connecter</button>
              <button type="button" className="btn-ghost w-full" onClick={() => { setMode("inscription"); setMsg(null); }}>J'ai un code d'invitation</button>
            </form>
          )}
          {supabase && !sync.session && mode === "inscription" && (
            <form onSubmit={inscrire} className="space-y-2" aria-label="Créer un compte">
              <p className="text-sm text-muted">Les comptes se créent sur invitation : demande un code à la personne qui t'a fait découvrir l'appli.</p>
              <input className="input uppercase placeholder:normal-case" autoComplete="off" placeholder="Code d'invitation (ex. ABCD-EFGH)" aria-label="Code d'invitation" value={code} onChange={(e) => setCode(e.target.value)} />
              <input className="input" type="email" autoComplete="username" placeholder="E-mail" aria-label="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} />
              <input className="input" type="password" autoComplete="new-password" placeholder="Mot de passe (10 caractères au moins)" aria-label="Mot de passe" value={password} onChange={(e) => setPassword(e.target.value)} />
              <button className="btn-accent w-full">Créer mon compte</button>
              <button type="button" className="btn-ghost w-full" onClick={() => { setMode("connexion"); setMsg(null); }}>J'ai déjà un compte</button>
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
              <p className="text-muted">Automatique : à l'ouverture, à chaque modification et dès qu'un autre appareil change quelque chose.</p>
              <div className="flex flex-wrap gap-2">
                <button className="btn-accent" onClick={sync.run}>Synchroniser maintenant</button>
                <button
                  className="btn"
                  title="Récupère tout le cloud et renvoie toutes les données de cet appareil"
                  onClick={async () => {
                    const ok = await sync.fullResync();
                    setMsg(ok ? "Resynchronisation complète terminée." : "Resynchronisation impossible : vérifie la connexion puis réessaie.");
                  }}
                >
                  Tout resynchroniser
                </button>
                <button className="btn-ghost" onClick={sync.signOut}>Déconnexion</button>
              </div>
            </div>
          )}
        </section>

        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Sauvegarde fichier</h3>
          <p className="text-sm text-muted">Export/import JSON, fusionné sans doublons (la version la plus récente gagne).</p>
          <div className="flex gap-2">
            <button className="btn" onClick={downloadBackup}>Exporter</button>
            <button className="btn" onClick={() => fileRef.current?.click()}>Importer</button>
            <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => onImport(e.target.files?.[0])} />
          </div>
        </section>

        {msg && <p className="text-sm text-lime" role="status">{msg}</p>}
      </div>
    </div>
  );
}
