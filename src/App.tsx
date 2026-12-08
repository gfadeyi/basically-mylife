import { Suspense, useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { modules } from "./modules/registry";
import { Tile } from "./components/Tile";
import { OfflineBanner, SignedOutBanner, SyncBadge, SyncPanel } from "./components/SyncPanel";
import { useEntretienDonnees } from "./core/donnees";
import { useSync } from "./components/useSync";
import { Parametres, SECTIONS_PARAMETRES, type SectionParametres } from "./components/Parametres";
import { accentOf, appliquerTheme, arrange, deplacer, ordonner, setPrefs, usePrefs, type Prefs } from "./core/prefs";
import type { ModuleDefinition, TileDefinition, TileSize } from "./core/module";
import { ALLER, dansUnChamp, fenetreOuverte, filtrer, type Commande } from "./core/commands";
import { AideRaccourcis, Palette } from "./components/Palette";
import { Nouveautes, nonVues } from "./components/Nouveautes";
import { usePaletteBureau } from "./components/Bureau";
import { useResumeQuotidien } from "./components/Notifications";
import { Accueil, useAccueil } from "./components/Accueil";
import { modulesActifs, useProfil } from "./core/profil";
import { Admin } from "./components/Admin";
import { Amis } from "./components/Amis";
import { Erreur, Plantage } from "./components/Erreur";
import { usePartageAuto } from "./core/social";
import { prechargerTout } from "./core/paresseux";

/** Pages et onglets des modules actifs, pour la palette. */
const commandesDe = (actifs: ModuleDefinition[]): Commande[] => [
  { id: "p-auj", label: "Aujourd'hui", group: "Aller à", href: "#/aujourdhui" },
  { id: "p-tout", label: "Accueil (toutes les tuiles)", group: "Aller à", href: "#/", keywords: "tout hub" },
  { id: "p-amis", label: "Amis et classement", group: "Aller à", href: "#/amis", keywords: "social ami code partage classement semaine" },
  { id: "p-param", label: "Paramètres", group: "Aller à", href: "#/parametres", keywords: "reglages preferences options engrenage" },
  ...SECTIONS_PARAMETRES.map((s) => ({ id: `p-param-${s.id}`, label: `Paramètres : ${s.label}`, group: "Aller à", href: `#/parametres/${s.id}`, keywords: `reglages ${s.keywords}` })),
  { id: "p-new", label: "Nouveautés", group: "Aller à", href: "#/nouveautes", keywords: "version changements" },
  ...actifs.flatMap((m) => [
    { id: `m-${m.id}`, label: m.name, group: "Module", href: `#/${m.id}` },
    ...(m.sections ?? []).map((s) => ({ id: `m-${m.id}-${s.id}`, label: `${m.name} : ${s.label}`, group: "Onglet", href: `#/${m.id}/${s.id}` })),
  ]),
];

/** Raccourcis globaux : Ctrl+K ou / (palette), Ctrl+, (paramètres), ? (aide), « g » puis une lettre (aller à une page). */
function useRaccourcis(open: { palette: () => void; aide: () => void }) {
  useEffect(() => {
    let g = 0;
    const on = (e: KeyboardEvent) => {
      const ctrlK = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k";
      // Ctrl+K referme aussi la palette (elle gère sa propre touche) ; ailleurs, une fenêtre ouverte bloque tout
      if (ctrlK && document.querySelector('[aria-label="Palette de commandes"]')) return;
      if (fenetreOuverte()) return;
      if (ctrlK) { e.preventDefault(); open.palette(); return; }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key === ",") { if (!dansUnChamp(e.target)) { e.preventDefault(); window.location.hash = "/parametres"; } return; }
      if (e.ctrlKey || e.metaKey || e.altKey || dansUnChamp(e.target)) return;
      const armed = Date.now() - g < 1200;
      g = 0; // n'importe quelle autre touche désarme « g »
      if (e.key === "/") { e.preventDefault(); open.palette(); }
      else if (e.key === "?") { e.preventDefault(); open.aide(); }
      else if (e.key === "g") g = Date.now();
      else if (armed && ALLER[e.key]) { e.preventDefault(); window.location.hash = ALLER[e.key].href.slice(1); }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [open]);
}

function useHashRoute() {
  const read = () => window.location.hash.replace(/^#\/?/, "") || null;
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

function greeting(h: number) {
  if (h < 5) return "Encore debout";
  if (h < 12) return "Bonjour";
  if (h < 18) return "Bon après-midi";
  return "Bonsoir";
}

/** Thème (clair, sombre, selon le système) et animations appliqués à la page entière. */
function useApplyPrefs(p: Prefs) {
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const apply = () => appliquerTheme(p);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [p.theme, p.motion, p.densite, p.texte]);
}

/** Entrée des tuiles seulement au chargement : déplacer une tuile ensuite ne rejoue pas l'animation. */
function useIntro() {
  const [intro, setIntro] = useState(true);
  useEffect(() => { const t = setTimeout(() => setIntro(false), 1500); return () => clearTimeout(t); }, []);
  return intro;
}

/** Paramètres et anciennes adresses (liens enregistrés, habitudes) : section ouverte par chacune. */
const ANCIENNES: Record<string, SectionParametres | null> = { parametres: null, reglages: "apparence", profil: "compte", donnees: "donnees" };

type Placed = { key: string; m: ModuleDefinition; t: TileDefinition };
const tuilesDe = (actifs: ModuleDefinition[]): Placed[] => actifs.flatMap((m) => m.tiles.map((t) => ({ key: `${m.id}.${t.id}`, m, t })));

const SIZES: { id: TileSize; label: string }[] = [
  { id: "s", label: "Petite" }, { id: "wide", label: "Large" }, { id: "tall", label: "Haute" }, { id: "l", label: "Grande" },
];

export default function App() {
  const route = useHashRoute();
  const now = useClock();
  const sync = useSync();
  useEntretienDonnees();
  // pages des modules préchargées une fois l'appli affichée (cache hors ligne, déploiement pendant l'usage)
  useEffect(() => { const t = window.setTimeout(() => void prechargerTout(), 2000); return () => window.clearTimeout(t); }, []);
  const prefs = usePrefs();
  useApplyPrefs(prefs);
  const profil = useProfil(sync.session?.user.id, sync.ready);
  usePartageAuto(sync.session?.user.id, prefs.partage);
  // modules désactivés : ni page, ni tuile, ni palette, ni service (leurs données restent, intactes)
  const ordre = prefs.modulesOrdre.join(","); // valeur stable : le tableau change à chaque lecture des réglages
  const actifs = useMemo(() => ordonner(modulesActifs(modules, prefs.modulesOff, profil.role), ordre ? ordre.split(",") : []), [prefs.modulesOff, profil.role, ordre]);
  const allTiles = useMemo(() => tuilesDe(actifs), [actifs]);
  const COMMANDES = useMemo(() => commandesDe(actifs), [actifs]);
  const [syncOpen, setSyncOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const intro = useIntro();
  const [palette, setPalette] = useState(false);
  const [aide, setAide] = useState(false);
  const [nouveau, setNouveau] = useState(nonVues);
  const openers = useMemo(() => ({ palette: () => setPalette((x) => !x), aide: () => setAide(true) }), []);
  useRaccourcis(openers);
  useResumeQuotidien();
  // réglages du compte arrivés : sans cloud, ou session lue sans compte, ou première synchro faite
  const accueillir = useAccueil(prefs, sync.ready && (!sync.session || !!sync.lastSync));
  usePaletteBureau(useCallback(() => setPalette(true), []));
  const seen = useCallback(() => setNouveau(false), []);
  const actions = useCallback((q: string) => [
    ...actifs.flatMap((m) => m.actions?.(q) ?? []),
    ...filtrer([
      { id: "a-clair", label: "Passer en thème clair", group: "Action", keywords: "theme jour", run: () => setPrefs(() => ({ theme: "clair" })) },
      { id: "a-sombre", label: "Passer en thème sombre", group: "Action", keywords: "theme nuit", run: () => setPrefs(() => ({ theme: "sombre" })) },
      { id: "a-perso", label: "Personnaliser l'accueil", group: "Action", keywords: "tuiles disposition", href: "#/", run: () => setEditing(true) },
      { id: "a-sync", label: "Synchronisation", group: "Action", keywords: "cloud compte connexion", run: () => setSyncOpen(true) },
      { id: "a-aide", label: "Raccourcis clavier", group: "Action", keywords: "aide clavier", run: () => setAide(true) },
    ], q),
  ], [actifs]);

  const head = route?.split("/")[0] ?? "";
  // test de l'écran d'erreur pleine page (l'appli entière plante) : développement seulement
  if (import.meta.env.DEV && head === "__plantage-appli") throw new Error("Plantage volontaire de l'appli (test)");
  const current = actifs.find((m) => m.id === head) ?? null; // #/sport/seance -> module sport
  const special = head === "aujourdhui" || head === "nouveautes" || head === "admin" || head === "amis" || Object.hasOwn(ANCIENNES, head) ? head : null;
  const reglages = special != null && Object.hasOwn(ANCIENNES, special); // Paramètres, ou une ancienne adresse qui y mène
  const sousSection = route?.split("/")[1];
  const sectionParams = (SECTIONS_PARAMETRES.some((s) => s.id === sousSection) ? sousSection : ANCIENNES[head]) as SectionParametres | null;
  const Page = current?.page;
  // sur la page d'un module, toutes ses tuiles s'affichent (le masquage ne vaut que pour l'accueil, où on peut l'annuler)
  const { shown, hidden } = arrange(current ? allTiles.filter((x) => x.m === current) : allTiles, current ? { ...prefs, hidden: [] } : prefs);

  const nav = [
    { href: "#/aujourdhui", label: "Aujourd'hui", on: special === "aujourdhui", accent: "var(--color-text)" },
    { href: "#/", label: "Tout", on: !current && !special, accent: "var(--color-text)" },
    ...actifs.map((m) => ({ href: `#/${m.id}`, label: m.name, on: current?.id === m.id, accent: accentOf(m, prefs) })),
  ];

  return (
    <div className="mx-auto flex min-h-full max-w-[1440px] flex-col gap-6 px-4 pt-6 pb-28 sm:px-6 md:pb-6 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <a href="#/" className="flex items-center gap-2 text-sm font-medium text-muted hover:text-text">
            <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" className="h-5 w-5" />
            Basically myLife
          </a>
          <h1 className="mt-1 flex items-baseline gap-3 text-3xl font-semibold tracking-tight">
            {greeting(now.getHours())}{prefs.name ? `, ${prefs.name}` : ""}.
            <span className="text-xl font-medium text-muted tabular-nums">
              {now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
            </span>
          </h1>
        </div>
        <nav aria-label="Modules" className="flex flex-wrap items-center gap-2">
          {nav.map((n) => (
            <a key={n.href} href={n.href} aria-current={n.on ? "page" : undefined} className={`chip max-md:hidden ${n.on ? "chip-on" : ""}`} style={{ "--accent": n.accent } as CSSProperties}>{n.label}</a>
          ))}
          {actifs.map((m) => m.badge && <m.badge key={`badge-${m.id}`} />)}
          {nouveau && <a href="#/nouveautes" className="chip chip-on" style={{ "--accent": "var(--color-lime)" } as CSSProperties}>Nouveautés</a>}
          <button className="chip" onClick={() => setPalette(true)} aria-label="Palette de commandes (Ctrl + K)" title="Ctrl + K">
            Rechercher <kbd className="ml-1.5 font-sans text-muted max-md:hidden">Ctrl K</kbd>
          </button>
          <SyncBadge sync={sync} onClick={() => setSyncOpen(true)} />
          <a href="#/parametres" className={`chip ${reglages ? "chip-on" : ""}`} aria-current={reglages ? "page" : undefined} aria-label="Paramètres (Ctrl + ,)" title="Paramètres (Ctrl + ,)">
            <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="10" cy="10" r="2.6" /><path d="M10 1.8v2.4M10 15.8v2.4M18.2 10h-2.4M4.2 10H1.8M15.8 4.2l-1.7 1.7M5.9 14.1l-1.7 1.7M15.8 15.8l-1.7-1.7M5.9 5.9 4.2 4.2" /></svg>
          </a>
        </nav>
      </header>

      <SignedOutBanner sync={sync} onClick={() => setSyncOpen(true)} />
      <OfflineBanner />

      {/* écran d'erreur : un écran qui plante laisse la navigation en place ; changer d'écran repart d'un écran neuf */}
      <Erreur key={reglages ? "parametres" : route} zone={head || "accueil"}>
      {reglages ? (
        <main className="flex-1"><Parametres section={sectionParams} sync={sync} profil={profil} actifs={actifs} ouvrirSync={() => setSyncOpen(true)} /></main>
      ) : special === "nouveautes" ? (
        <main className="flex-1"><Nouveautes onSeen={seen} /></main>
      ) : !current && modules.some((m) => m.id === head) ? (
        <main className="flex-1">
          <p className="card max-w-xl text-sm">Le module « {modules.find((m) => m.id === head)!.name} » est retiré de ton affichage. Ses données sont intactes : <a className="underline" href="#/parametres/modules">remets-le dans Paramètres</a>.</p>
        </main>
      ) : special === "amis" ? (
        <main className="flex-1"><Amis session={sync.session} nom={profil.displayName} /></main>
      ) : special === "admin" ? (
        <main className="flex-1"><Admin role={profil.role} session={sync.session} /></main>
      ) : special === "aujourdhui" ? (
        <main className="flex-1">
          <h2 className="mb-4 text-xl font-semibold first-letter:uppercase">{now.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {allTiles.filter((x) => x.t.today).map(({ key, m, t }, i) => (
              <Tile key={key} title={t.title} module={m.name} accent={accentOf(m, prefs)} size="s" index={intro ? i : undefined}><t.component /></Tile>
            ))}
          </div>
        </main>
      ) : import.meta.env.DEV && head === "__plantage" ? (
        <main className="flex-1">{route === "__plantage/ok" ? <p>Écran de test sans problème.</p> : <Plantage />}</main>
      ) : Page ? (
        <main style={{ "--accent": accentOf(current, prefs) } as CSSProperties} className="flex-1">
          <Suspense fallback={<p className="text-sm text-muted" role="status">Chargement…</p>}><Page /></Suspense>
        </main>
      ) : (
        <main className="flex flex-1 flex-col gap-4">
          {!current && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {editing && hidden.length > 0 && (
                <span className="mr-auto flex flex-wrap items-center gap-1.5 text-sm text-muted">Masquées :
                  {hidden.map((x) => (
                    <button key={x.key} className="chip" onClick={() => setPrefs((p) => ({ hidden: p.hidden.filter((k) => k !== x.key) }))}>+ {x.t.title}</button>
                  ))}
                </span>
              )}
              {editing && <button className="btn-ghost btn-sm" onClick={() => setPrefs(() => ({ order: [], hidden: [], sizes: {} }))}>Disposition d'origine</button>}
              <button className={editing ? "btn-accent btn-sm" : "btn btn-sm"} aria-pressed={editing} onClick={() => setEditing(!editing)}>{editing ? "Terminer" : "Personnaliser"}</button>
            </div>
          )}
          <div className="grid flex-1 grid-flow-dense grid-cols-1 gap-4 md:auto-rows-[minmax(13rem,auto)] md:grid-cols-2 xl:grid-cols-4">
            {shown.map(({ key, m, t }, i) => (
              <Tile key={key} title={t.title} module={m.name} accent={accentOf(m, prefs)} size={prefs.sizes[key] ?? t.size} index={intro ? i : undefined}
                controls={editing && !current ? <TileControls k={key} title={t.title} size={prefs.sizes[key] ?? t.size} keys={shown.map((x) => x.key)} first={i === 0} last={i === shown.length - 1} /> : undefined}>
                <t.component />
              </Tile>
            ))}
            {shown.length === 0 && <p className="text-sm text-muted">Toutes les tuiles sont masquées : « Personnaliser » pour en réafficher.</p>}
          </div>
        </main>
      )}
      </Erreur>

      {/* Barre du bas sur téléphone, comme une appli : accès direct sans remonter en haut */}
      <nav aria-label="Navigation principale" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <ul className="flex overflow-x-auto px-1">
          {nav.map((n) => (
            <li key={n.href} className="min-w-[4.5rem] flex-1">
              <a href={n.href} aria-current={n.on ? "page" : undefined} style={{ "--accent": n.accent } as CSSProperties}
                className={`flex flex-col items-center gap-1 px-1 py-2.5 text-xs ${n.on ? "font-semibold text-[var(--accent)]" : "text-muted"}`}>
                <span className={`h-1 w-5 rounded-full ${n.on ? "bg-[var(--accent)]" : "bg-transparent"}`} aria-hidden="true" />
                {n.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {actifs.map((m) => m.service && <m.service key={m.id} />)}
      {syncOpen && <SyncPanel sync={sync} onClose={() => setSyncOpen(false)} />}
      {palette && <Palette commandes={COMMANDES} actions={actions} onClose={() => setPalette(false)} />}
      {aide && <AideRaccourcis onClose={() => setAide(false)} />}
      {accueillir && <Accueil themeActuel={prefs.theme} role={profil.role} />}
    </div>
  );
}

function TileControls({ k, title, size, keys, first, last }: { k: string; title: string; size: TileSize; keys: string[]; first: boolean; last: boolean }) {
  // l'ordre enregistré reprend toutes les tuiles visibles : un déplacement est stable même si d'autres tuiles arrivent
  const move = (dir: -1 | 1) => setPrefs((p) => ({ order: [...deplacer(keys, k, dir), ...p.order.filter((x) => !keys.includes(x))] }));
  return (
    <>
      <button className="btn btn-sm" disabled={first} onClick={() => move(-1)} aria-label={`Avancer ${title}`}>←</button>
      <button className="btn btn-sm" disabled={last} onClick={() => move(1)} aria-label={`Reculer ${title}`}>→</button>
      <select className="rounded-md border border-line bg-panel px-1.5 py-1 text-xs" value={size} aria-label={`Taille de ${title}`}
        onChange={(e) => { const v = e.target.value as TileSize; void setPrefs((p) => ({ sizes: { ...p.sizes, [k]: v } })); }}>
        {SIZES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select>
      <button className="btn-ghost btn-sm ml-auto" onClick={() => setPrefs((p) => ({ hidden: [...p.hidden, k] }))} aria-label={`Masquer ${title}`}>Masquer</button>
    </>
  );
}
