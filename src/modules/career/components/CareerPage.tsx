import { useEffect, useState } from "react";
import { autoVeille } from "../veille/run";
import { useApplications } from "../data";
import type { Application } from "../types";
import { ApplicationDrawer } from "./ApplicationDrawer";
import { OffersPanel } from "./OffersPanel";
import { Pipeline } from "./Pipeline";
import { FollowupsTile, StatsTile, useCareerStats } from "./Tiles";
import { Card } from "./ui";
import { LinkImport } from "./LinkImport";

type View = "pipeline" | "offres" | "lien" | "spontanee";
const VIEWS: [View, string][] = [
  ["pipeline", "Candidatures"],
  ["lien", "J'ai trouvé une offre"],
  ["offres", "Offres trouvées"],
  ["spontanee", "Candidature spontanée"],
];

/** Vue plein écran du module (#/career) : grille Bento. */
export default function CareerPage() {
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

      <Card title="Relances à faire"><FollowupsTile /></Card>

      <Card title="Par profil">
        <div className="space-y-3">
          {byProfile.map(({ p, n }) => (
            <div key={p.id} className="space-y-1 text-sm">
              <p className="flex justify-between gap-3"><span className="truncate" title={p.label}>{p.short}</span><span className="tabular-nums text-muted">{n}</span></p>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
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
