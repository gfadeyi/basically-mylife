import { useEffect, useState } from "react";
import { autoVeille } from "../veille/run";
import { useApplications } from "../data";
import type { Application } from "../types";
import { ApplicationDrawer } from "./ApplicationDrawer";
import { OffersPanel } from "./OffersPanel";
import { Pipeline } from "./Pipeline";
import { StatsTile, TodayTile, useCareerStats } from "./Tiles";
import { Card } from "./ui";
import { LinkImport } from "./LinkImport";
import { StatsPanel } from "./StatsPanel";
import { ReseauPanel } from "./ReseauPanel";
import { EcolesPanel } from "./EcolesPanel";
import { ModelesPanel } from "./ModelesPanel";
import { MonCvPanel } from "./MonCvPanel";
import { EntretiensPanel } from "./EntretiensPanel";
import { ParcoursPanel } from "./ParcoursPanel";

type View = "pipeline" | "offres" | "lien" | "spontanee";
const VIEWS: [View, string][] = [
  ["pipeline", "Candidatures"],
  ["lien", "J'ai trouvé une offre"],
  ["offres", "Offres trouvées"],
  ["spontanee", "Candidature spontanée"],
];

export const TABS = [
  { id: "suivi", label: "Candidatures", C: Suivi },
  { id: "stats", label: "Statistiques", C: StatsPanel },
  { id: "reseau", label: "Contacts et entreprises", C: ReseauPanel },
  { id: "ecoles", label: "Écoles", C: EcolesPanel },
  { id: "moncv", label: "Mon CV", C: MonCvPanel },
  { id: "modeles", label: "Modèles", C: ModelesPanel },
  { id: "entretiens", label: "Entretiens", C: EntretiensPanel },
  { id: "parcours", label: "Parcours", C: ParcoursPanel },
];
const sub = () => window.location.hash.replace(/^#\/?career\/?/, "");

/** Vue plein écran du module (#/career/<onglet>). */
export default function CareerPage() {
  const [tab, setTab] = useState(sub);
  useEffect(() => {
    const on = () => setTab(sub());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const active = TABS.find((t) => t.id === tab) ?? TABS[0];
  return (
    <div className="flex flex-col gap-4">
      <nav className="tabs flex-wrap" role="tablist" aria-label="Carrière">
        {TABS.map((t) => (
          <a key={t.id} role="tab" aria-selected={active.id === t.id} href={`#/career/${t.id}`} className={`tab ${active.id === t.id ? "tab-on" : ""}`}>{t.label}</a>
        ))}
      </nav>
      <div role="tabpanel" aria-label={active.label}><active.C /></div>
    </div>
  );
}

/** Onglet Candidatures : grille Bento. */
function Suivi() {
  const apps = useApplications();
  const { byProfile, total } = useCareerStats();
  const [drawer, setDrawer] = useState<{ open: boolean; app: Application | null }>({ open: false, app: null });
  const [view, setView] = useState<View>("pipeline");
  useEffect(() => { void autoVeille(); }, []);
  // relit la version à jour de la candidature ouverte (live query)
  const current = drawer.app ? apps.find((a) => a.id === drawer.app!.id) ?? null : null;

  return (
    <div className="grid grid-flow-dense grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
      <Card title="Alternance" className="md:col-span-2"><StatsTile /></Card>

      <Card title="À faire aujourd'hui"><TodayTile /></Card>

      <Card title="Par profil">
        <div className="space-y-3">
          {byProfile.map(({ p, n }) => (
            <div key={p.id} className="space-y-1 text-sm">
              <p className="flex justify-between gap-3"><span className="truncate" title={p.label}>{p.short}</span><span className="tabular-nums text-muted">{n}</span></p>
              <div className="h-1.5 overflow-hidden rounded-full bg-line/60">
                <div className="h-full rounded-full" style={{ background: p.color, width: `${total ? (n / total) * 100 : 0}%` }} />
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card className="md:col-span-2 xl:col-span-4"
        title={
          <span className="tabs" role="tablist">
            {VIEWS.map(([v, label]) => (
              <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} className={`tab ${view === v ? "tab-on" : ""}`}>
                {label}
              </button>
            ))}
          </span>
        }
        action={view === "pipeline" && <button className="btn-accent" onClick={() => setDrawer({ open: true, app: null })}>+ Saisie manuelle</button>}>
        {view === "pipeline" && <Pipeline apps={apps} onOpen={(app) => setDrawer({ open: true, app })} />}
        {view === "offres" && <OffersPanel />}
        {view === "lien" && <LinkImport key="offre" mode="offre" />}
        {view === "spontanee" && <LinkImport key="spontanee" mode="spontanee" />}
      </Card>

      <ApplicationDrawer open={drawer.open} app={current} onClose={() => setDrawer({ open: false, app: null })} />
    </div>
  );
}
