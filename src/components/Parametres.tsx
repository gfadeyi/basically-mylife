import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type MouseEvent, type ReactNode } from "react";
import { modules } from "../modules/registry";
import { ACCENTS, accentOf, prefsReinitialisees, setPrefs, usePrefs, type Densite, type TailleTexte, type Theme } from "../core/prefs";
import type { ModuleDefinition } from "../core/module";
import type { Profil } from "../core/profil";
import { isDesktop } from "../core/platform";
import { supabase } from "../core/supabase";
import { installerMaj, useMiseAJour, useVersion, verifierMaj, type StatutMaj } from "../core/miseAJour";
import { CLE as CLE_PRIM, lireCle } from "../modules/infos/TransportsTile";
import { DemarrageAuto } from "./Bureau";
import { Donnees } from "./Donnees";
import { Interrupteur } from "./Interrupteur";
import { ReglagesNotifications } from "./Notifications";
import { LIGNES } from "./Palette";
import { CarteCompte, CarteToi, ModulesAffiches, TuilesAccueil } from "./ParametresCompte";
import { LABEL } from "./SyncPanel";
import { Progression } from "./UpdateBanner";
import type { useSync } from "./useSync";

export const SECTIONS_PARAMETRES = [
  { id: "application", label: "Application", keywords: "version mise a jour update installer recharger" },
  { id: "compte", label: "Compte", keywords: "profil prenom nom email synchro deconnexion connexion" },
  { id: "apparence", label: "Apparence", keywords: "theme clair sombre couleur accent densite compact texte taille animations langue" },
  { id: "modules", label: "Modules", keywords: "modules tuiles accueil ordre masquer afficher" },
  { id: "notifications", label: "Notifications", keywords: "rappel relances echeances seances matin heure windows demarrage barre" },
  { id: "donnees", label: "Données", keywords: "corbeille sauvegarde export import journal erreurs" },
  { id: "cles", label: "Clés et intégrations", keywords: "cle prim gemini api integration" },
  { id: "apropos", label: "À propos", keywords: "version raccourcis clavier reinitialiser" },
] as const;
export type SectionParametres = (typeof SECTIONS_PARAMETRES)[number]["id"];

const MODULE_DU_RAPPEL = { echeances: "ecole", relances: "career", seances: "sport" } as const;

const STATUT: Record<StatutMaj, string> = {
  attente: "Pas encore vérifiée", verification: "Vérification…", "a-jour": "À jour", disponible: "Nouvelle version", installation: "Installation…", erreur: "Vérification impossible",
};

type Props = {
  section: SectionParametres | null;
  sync: ReturnType<typeof useSync>;
  profil: Profil & { renommer: (n: string) => Promise<string | null> };
  actifs: ModuleDefinition[];
  ouvrirSync: () => void;
};

/** Page Paramètres (#/parametres/<section>) : tout ce qui se règle, en un seul endroit. */
export function Parametres({ section, sync, profil, actifs, ouvrirSync }: Props) {
  const p = usePrefs();
  const maj = useMiseAJour();
  const [active, setActive] = useState<SectionParametres>(section ?? "application");

  // section demandée (lien, palette, menu de côté ; ancien #/donnees…) : directement à l'ouverture, en glissant ensuite
  const premier = useRef(true);
  useEffect(() => {
    const behavior = premier.current || !p.motion ? "auto" : "smooth";
    premier.current = false;
    if (section) document.getElementById(`params-${section}`)?.scrollIntoView({ behavior, block: "start" });
    else window.scrollTo({ top: 0, behavior });
  }, [section]); // p.motion lu au moment du changement de section

  // section affichée : celle qui passe le haut de l'écran
  useEffect(() => {
    const vues = new IntersectionObserver((es) => {
      const v = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (v) setActive(v.target.id.slice(7) as SectionParametres);
    }, { rootMargin: "-15% 0px -70% 0px" });
    for (const s of SECTIONS_PARAMETRES) { const el = document.getElementById(`params-${s.id}`); if (el) vues.observe(el); }
    return () => vues.disconnect();
  }, []);

  const resume: Record<SectionParametres, string> = {
    application: STATUT[maj.statut],
    compte: LABEL[sync.state],
    apparence: `${THEMES.find((t) => t.id === p.theme)?.label ?? ""} · ${p.densite === "compact" ? "compact" : "confort"}`,
    modules: `${actifs.length} ${actifs.length > 1 ? "modules" : "module"}`,
    notifications: (() => { const n = (p.resume ? 1 : 0) + p.notifs.filter((r) => actifs.some((m) => m.id === MODULE_DU_RAPPEL[r])).length; return n ? `${n} ${n > 1 ? "rappels" : "rappel"}` : "Aucun rappel"; })(),
    donnees: "Corbeille, sauvegardes",
    cles: "PRIM, Gemini",
    apropos: "Raccourcis",
  };
  const iActive = SECTIONS_PARAMETRES.findIndex((s) => s.id === active);

  function aller(e: MouseEvent<HTMLAnchorElement>, id: SectionParametres) {
    e.preventDefault(); // remplace l'adresse sans ajouter d'entrée à l'historique ; la route suit (la page reste montée)
    history.replaceState(null, "", `#/parametres/${id}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    setActive(id);
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <nav aria-label="Sections des paramètres" className="sticky top-0 z-20 -mx-4 bg-ink/90 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 lg:top-6 lg:mx-0 lg:self-start lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
        <h2 className="mb-3 text-xl font-semibold max-lg:sr-only">Paramètres</h2>
        <ul className="relative flex gap-1 overflow-x-auto lg:flex-col lg:gap-0 lg:overflow-visible">
          {/* repère qui glisse jusqu'à la section affichée (grand écran) */}
          <li aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-14 rounded-xl border border-line bg-panel transition-[translate] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] max-lg:hidden"
            style={{ translate: `0 ${iActive * 100}%` } as CSSProperties} />
          {SECTIONS_PARAMETRES.map((s) => (
            <li key={s.id} className="relative shrink-0">
              <a href={`#/parametres/${s.id}`} onClick={(e) => aller(e, s.id)} aria-current={active === s.id ? "true" : undefined}
                className={`tab flex flex-col justify-center lg:h-14 lg:px-4 ${active === s.id ? "tab-on lg:bg-transparent" : ""}`}>
                <span>{s.label}</span>
                <span className={`text-xs font-normal max-lg:hidden ${s.id === "application" && maj.statut === "disponible" ? "text-lime" : "text-muted"}`}>{resume[s.id]}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="flex min-w-0 flex-col gap-10">
        <Bloc id="application" titre="Application"><SectionApplication /></Bloc>
        <Bloc id="compte" titre="Compte">
          <CarteToi profil={profil} session={sync.session} />
          <CarteCompte profil={profil} sync={sync} ouvrirSync={ouvrirSync} />
        </Bloc>
        <Bloc id="apparence" titre="Apparence"><SectionApparence /></Bloc>
        <Bloc id="modules" titre="Modules">
          <ModulesAffiches role={profil.role} />
          <TuilesAccueil actifs={actifs} />
        </Bloc>
        <Bloc id="notifications" titre="Notifications">
          <ReglagesNotifications />
          {isDesktop && <DemarrageAuto />}
        </Bloc>
        <Bloc id="donnees" titre="Données" une><Donnees userId={sync.session?.user.id} /></Bloc>
        <Bloc id="cles" titre="Clés et intégrations">
          <ClePrim />
          <EtatGemini connecte={!!sync.session} />
        </Bloc>
        <Bloc id="apropos" titre="À propos"><SectionAPropos /></Bloc>
      </div>
    </div>
  );
}

/** Une section : titre, puis ses cartes sur deux colonnes en grand écran (une seule si `une`). */
function Bloc({ id, titre, une, children }: { id: SectionParametres; titre: string; une?: boolean; children: ReactNode }) {
  return (
    <div id={`params-${id}`} className="flex scroll-mt-20 flex-col gap-4 lg:scroll-mt-6">
      <h2 className="text-xl font-semibold">{titre}</h2>
      <div className={`grid grid-cols-1 items-start gap-4 ${une ? "" : "xl:grid-cols-2"}`}>{children}</div>
    </div>
  );
}

function SectionApplication() {
  const p = usePrefs();
  const maj = useMiseAJour();
  const version = useVersion();
  const occupe = maj.statut === "verification" || maj.statut === "installation";
  const heure = maj.verifieLe ? new Date(maj.verifieLe).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : null;
  return (
    <>
      <section className="card gap-4" aria-label="Mise à jour" style={{ "--accent": "var(--color-lime)" } as CSSProperties}>
        <div>
          <h3 className="text-base font-semibold">{version}</h3>
          <p className="text-sm text-muted" role="status">
            {maj.statut === "a-jour" ? `À jour${heure ? ` (vérifié à ${heure})` : ""}.`
              : maj.statut === "disponible" ? (isDesktop ? `Version ${maj.nouvelle?.version} disponible.` : "Une nouvelle version est en ligne.")
              : maj.statut === "verification" ? "Recherche d'une mise à jour…"
              : maj.statut === "installation" ? "Installation en cours."
              : maj.statut === "erreur" ? "La dernière vérification a échoué."
              : "Pas encore vérifiée depuis l'ouverture."}
          </p>
        </div>
        {maj.statut === "disponible" && maj.nouvelle?.notes && (
          <div className="panel"><p className="label">Notes de version</p><p className="whitespace-pre-wrap text-muted">{maj.nouvelle.notes}</p></div>
        )}
        {maj.statut === "installation" && <Progression pct={maj.progres ?? 0} />}
        {(maj.erreur || maj.erreurVerif) && <p className="text-sm text-coral" role="alert">{maj.erreur || maj.erreurVerif}</p>}
        <div className="flex flex-wrap gap-2">
          {maj.statut === "disponible" && <button className="btn-accent" onClick={() => void installerMaj()}>{isDesktop ? "Installer et redémarrer" : "Recharger"}</button>}
          <button className="btn" disabled={occupe} onClick={() => void verifierMaj()}>Rechercher une mise à jour</button>
          <a className="btn-ghost" href="#/nouveautes">Notes de version</a>
        </div>
      </section>
      <section className="card gap-3" aria-label="Vérification automatique">
        <h3 className="text-base font-semibold">Vérification</h3>
        <Interrupteur label="Vérifier automatiquement" detail="Au démarrage, puis au retour sur l'appli (au plus toutes les 30 min)."
          checked={p.majAuto} onChange={(on) => void setPrefs(() => ({ majAuto: on }))} />
        <p className="text-xs text-muted">{isDesktop
          ? "L'installation se fait en arrière-plan, puis l'appli redémarre sur la nouvelle version. Tes données ne sont pas touchées."
          : "Sur le web, la nouvelle version arrive au rechargement de la page."}</p>
      </section>
    </>
  );
}

const THEMES: { id: Theme; label: string }[] = [{ id: "sombre", label: "Sombre" }, { id: "clair", label: "Clair" }, { id: "auto", label: "Comme le système" }];
const DENSITES: { id: Densite; label: string }[] = [{ id: "confort", label: "Confort" }, { id: "compact", label: "Compacte" }];
const TEXTES: { id: TailleTexte; label: string }[] = [{ id: "petit", label: "Petit" }, { id: "normal", label: "Normal" }, { id: "grand", label: "Grand" }];

/** Choix exclusif présenté en pastilles (vrais boutons radio : flèches pour changer). */
function Choix<T extends string>({ legende, nom, options, valeur, choisir }: { legende: string; nom: string; options: { id: T; label: string }[]; valeur: T; choisir: (v: T) => void }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="label mb-1">{legende}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={o.id} className={`chip cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--accent)] ${valeur === o.id ? "chip-on" : ""}`}>
            <input type="radio" name={nom} className="sr-only" checked={valeur === o.id} onChange={() => choisir(o.id)} />{o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function SectionApparence() {
  const p = usePrefs();
  return (
    <>
      <section className="card gap-4" aria-label="Affichage">
        <h3 className="text-base font-semibold">Affichage</h3>
        <Choix legende="Thème" nom="theme" options={THEMES} valeur={p.theme} choisir={(theme) => void setPrefs(() => ({ theme }))} />
        <Choix legende="Densité" nom="densite" options={DENSITES} valeur={p.densite} choisir={(densite) => void setPrefs(() => ({ densite }))} />
        <Choix legende="Taille du texte" nom="texte" options={TEXTES} valeur={p.texte} choisir={(texte) => void setPrefs(() => ({ texte }))} />
        <Interrupteur label="Réduire les animations" detail="Toujours réduites si ton système demande moins de mouvement."
          checked={!p.motion} onChange={(reduire) => void setPrefs(() => ({ motion: !reduire }))} />
        <div className="flex items-center justify-between gap-4 text-sm">
          <span>Langue<span className="block text-xs text-muted">Seule langue disponible pour l'instant.</span></span>
          <span className="chip chip-on" lang="fr">Français</span>
        </div>
      </section>

      <section className="card gap-4" aria-label="Couleurs des modules">
        <h3 className="text-base font-semibold">Couleur d'accent de chaque module</h3>
        <ul className="flex flex-col gap-3">
          {modules.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-3">
              <span className="w-28 text-sm">{m.name}</span>
              <fieldset className="flex gap-1.5">
                <legend className="sr-only">Couleur de {m.name}</legend>
                {ACCENTS.map((a) => {
                  const on = accentOf(m, p) === a.id;
                  return (
                    <label key={a.id} title={a.label} className={`h-7 w-7 cursor-pointer rounded-full border-2 transition-transform duration-150 hover:scale-110 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-text has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-panel ${on ? "border-text" : "border-transparent"}`} style={{ background: a.id } as CSSProperties}>
                      <input type="radio" name={`accent-${m.id}`} className="sr-only" checked={on} aria-label={a.label}
                        onChange={() => setPrefs((x) => ({ accents: { ...x.accents, [m.id]: a.id } }))} />
                    </label>
                  );
                })}
              </fieldset>
              {p.accents[m.id] && <button className="btn-ghost btn-sm" onClick={() => setPrefs((x) => { const { [m.id]: _, ...rest } = x.accents; return { accents: rest }; })}>Par défaut</button>}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

/** Clé PRIM : propre à l'appareil, jamais affichée (champ masqué pour la remplacer). */
function ClePrim() {
  const [cle, setCle] = useState(lireCle);
  const [saisie, setSaisie] = useState("");
  const [msg, setMsg] = useState("");
  function enregistrer(e: FormEvent) {
    e.preventDefault();
    const v = saisie.trim();
    if (!v) return;
    try { localStorage.setItem(CLE_PRIM, v); setCle(v); setSaisie(""); setMsg("Clé enregistrée sur cet appareil."); }
    catch { setMsg("Impossible d'enregistrer la clé sur cet appareil."); }
  }
  function retirer() {
    try { localStorage.removeItem(CLE_PRIM); } catch { /* rien */ }
    setCle(""); setMsg("Clé retirée de cet appareil.");
  }
  return (
    <section className="card gap-3" aria-label="Clé PRIM">
      <h3 className="text-base font-semibold">Clé PRIM <span className="text-xs font-normal text-muted">· cet appareil</span></h3>
      <p className="flex items-center gap-2 text-sm">
        <span className={`size-2 rounded-full ${cle ? "bg-lime" : "bg-muted"}`} aria-hidden="true" />
        {cle ? "Enregistrée sur cet appareil." : "Aucune clé sur cet appareil."}
      </p>
      <form onSubmit={enregistrer} className="flex flex-wrap gap-2">
        <input className="input min-w-0 flex-1" type="password" autoComplete="off" spellCheck={false} aria-label={cle ? "Nouvelle clé PRIM" : "Clé PRIM"}
          placeholder={cle ? "Remplacer par une nouvelle clé" : "Colle ta clé PRIM"} value={saisie} onChange={(e) => setSaisie(e.target.value)} />
        <button className="btn" disabled={!saisie.trim()}>{cle ? "Remplacer" : "Enregistrer"}</button>
        {cle && <button type="button" className="btn-ghost hover:text-coral" onClick={retirer}>Retirer</button>}
      </form>
      {msg && <p className="text-sm text-muted" role="status">{msg}</p>}
      <p className="text-xs text-muted">Pour les passages en temps réel (tuile Transports). Elle n'est ni synchronisée, ni exportée, ni affichée. Clé gratuite sur <a className="underline" href="https://prim.iledefrance-mobilites.fr/" target="_blank" rel="noreferrer">prim.iledefrance-mobilites.fr</a>.</p>
    </section>
  );
}

type Gemini = { gemini: boolean; modele?: string };

/** Clé Gemini : gardée côté serveur (secret Supabase) ; on ne demande que sa présence. */
function EtatGemini({ connecte }: { connecte: boolean }) {
  const [etat, setEtat] = useState<Gemini | null>(null);
  const [err, setErr] = useState("");
  const [enCours, setEnCours] = useState(false);
  async function verifier() {
    if (!supabase) return;
    setEnCours(true); setErr("");
    try {
      const { data, error } = await supabase.functions.invoke<Gemini>("cv-adapt", { body: { action: "etat" } });
      if (error || typeof data?.gemini !== "boolean") throw error ?? new Error("réponse");
      setEtat(data);
    } catch { setEtat(null); setErr("État indisponible : serveur injoignable ou fonction cv-adapt à mettre à jour."); }
    finally { setEnCours(false); }
  }
  useEffect(() => { if (connecte) void verifier(); }, [connecte]);
  return (
    <section className="card gap-3" aria-label="Gemini">
      <h3 className="text-base font-semibold">Gemini <span className="text-xs font-normal text-muted">· serveur</span></h3>
      {!supabase ? <p className="text-sm text-muted">Synchro non configurée : l'adaptation du CV passe par le serveur.</p>
        : !connecte ? <p className="text-sm text-muted">Connecte-toi pour vérifier la clé du serveur.</p>
        : (
          <p className="flex items-center gap-2 text-sm" role="status">
            <span className={`size-2 rounded-full ${etat?.gemini ? "bg-lime" : etat ? "bg-coral" : "bg-muted"}`} aria-hidden="true" />
            {enCours ? "Vérification…" : etat ? (etat.gemini ? `Clé configurée sur le serveur${etat.modele ? ` (modèle ${etat.modele})` : ""}.` : "Aucune clé sur le serveur : ajoute le secret GEMINI_API_KEY dans Supabase.") : "—"}
          </p>
        )}
      {err && <p className="text-sm text-coral" role="alert">{err}</p>}
      {connecte && supabase && <button className="btn btn-sm self-start" disabled={enCours} onClick={() => void verifier()}>Vérifier</button>}
      <p className="text-xs text-muted">Sert à adapter le CV et préparer les candidatures. La clé reste sur le serveur : l'appli ne la voit jamais.</p>
    </section>
  );
}

function SectionAPropos() {
  const version = useVersion();
  const [confirmer, setConfirmer] = useState(false);
  const [msg, setMsg] = useState("");
  return (
    <>
      <section className="card gap-3" aria-label="Raccourcis clavier">
        <h3 className="text-base font-semibold">Raccourcis clavier</h3>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          {LIGNES.map(([k, v]) => (
            <div key={k} className="contents">
              <dt><kbd className="rounded border border-line bg-panel-2 px-1.5 py-0.5 font-mono text-xs whitespace-nowrap">{k}</kbd></dt>
              <dd className="text-muted">{v}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="card gap-3" aria-label="Basically myLife">
        <h3 className="text-base font-semibold">Basically myLife</h3>
        <p className="text-sm text-muted">{version}. Tes données restent sur tes appareils et sur ton compte.</p>
        <a className="btn self-start" href="#/nouveautes">Nouveautés</a>
        <div className="mt-2 flex flex-col gap-2 border-t border-line pt-4">
          <p className="text-sm">Réinitialiser les préférences<span className="block text-xs text-muted">Thème, densité, couleurs, disposition, modules et rappels reviennent par défaut sur tous tes appareils. Tes données ne sont pas touchées.</span></p>
          <div className="flex flex-wrap gap-2">
            {confirmer ? (
              <>
                <button className="btn border-coral text-coral" onClick={() => void setPrefs(prefsReinitialisees).then(() => { setConfirmer(false); setMsg("Préférences réinitialisées."); })}>Confirmer la réinitialisation</button>
                <button className="btn-ghost" onClick={() => setConfirmer(false)}>Annuler</button>
              </>
            ) : <button className="btn" onClick={() => { setConfirmer(true); setMsg(""); }}>Réinitialiser…</button>}
          </div>
          {msg && <p className="text-sm text-lime" role="status">{msg}</p>}
        </div>
      </section>
    </>
  );
}
