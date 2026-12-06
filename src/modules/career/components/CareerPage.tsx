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
    <div className="grid auto-rows-[minmax(9rem,auto)] grid-cols-1 gap-4 md:grid-cols-4">
      <Card title="Alternance" className="md:col-span-1"><StatsTile /></Card>

      <Card title="Répartition par profil" className="md:col-span-2">
        <div className="space-y-2.5">
          {byProfile.map(({ p, n }) => (
            <div key={p.id} className="flex items-center gap-3 text-sm">
              <span className="w-60 shrink-0 truncate text-text">{p.label}</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/5">
                <div className="h-full rounded-full" style={{ background: p.color, width: `${total ? (n / total) * 100 : 0}%` }} />
              </div>
              <span className="w-6 text-right text-muted">{n}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Relances à faire" className="md:row-span-2"><FollowupsTile /></Card>

      <Card className="md:col-span-3"
        title={
          <span className="flex gap-1">
            {VIEWS.map(([v, label]) => (
              <button key={v} onClick={() => setView(v)}
                className={`rounded-full px-3 py-1 text-xs ${view === v ? "bg-[color-mix(in_oklab,var(--accent)_18%,transparent)] text-[var(--accent)]" : "text-muted hover:text-text"}`}>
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
