import type { ComponentType } from "react";
import { SECTIONS } from "./sections";
import { useEffect, useState } from "react";
import { deleteLog, useLogs, type R } from "./data";
import { useCurrent, freeLog, setCurrent } from "./current";
import { BibliothequeTab } from "./BibliothequeTab";
import { ProgrammeTab } from "./ProgrammeTab";
import { ProgressionTab } from "./ProgressionTab";
import { CardioTab, CorpsTab, NutritionTab, OutilsTab } from "./SuiviTabs";
import { Retour, SeanceEnCours } from "./SeanceEnCours";
import { parseDay, type Log } from "./model";

const COMPOSANTS = {
  programme: ProgrammeTab,
  progression: ProgressionTab,
  corps: CorpsTab,
  nutrition: NutritionTab,
  cardio: CardioTab,
  outils: OutilsTab,
  historique: HistoriqueTab,
  exercices: BibliothequeTab,
} satisfies Record<(typeof SECTIONS)[number]["id"], ComponentType>;
export const TABS = SECTIONS.map((s) => ({ ...s, C: COMPOSANTS[s.id] }));

const sub = () => window.location.hash.replace(/^#\/?sport\/?/, "");

/** Page Sport (#/sport, #/sport/<onglet>, #/sport/seance pour la séance en cours). */
export default function SportPage() {
  const [tab, setTab] = useState(sub);
  useEffect(() => {
    const on = () => setTab(sub());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const current = useCurrent();
  if (tab === "seance") return <SeanceEnCours />;
  const active = TABS.find((t) => t.id === tab) ?? TABS[0];

  return (
    <div className="card gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="tabs flex-wrap" role="tablist" aria-label="Sport">
          {TABS.map((t) => (
            <a key={t.id} role="tab" aria-selected={active.id === t.id} href={`#/sport/${t.id}`} className={`tab ${active.id === t.id ? "tab-on" : ""}`}>
              {t.label}
            </a>
          ))}
        </div>
        {current ? (
          <a className="btn-accent" href="#/sport/seance">Reprendre « {current.name} »</a>
        ) : (
          <a className="btn" href="#/sport/seance" onClick={() => setCurrent(freeLog())}>Séance libre</a>
        )}
      </div>
      <div role="tabpanel" aria-label={active.label}>
        <active.C />
      </div>
    </div>
  );
}

function HistoriqueTab() {
  const logs = useLogs();
  const [open, setOpen] = useState<R<Log> | null>(null);
  if (open) return <Retour log={open} onClose={() => setOpen(null)} />;
  if (!logs) return null;
  if (!logs.length) return <p className="py-6 text-sm text-muted">Aucune séance terminée pour l'instant : lance la séance du jour depuis « Mon programme ».</p>;
  return (
    <ul className="flex flex-col gap-1">
      {logs.map((l) => {
        const sets = l.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done && !s.warmup).length, 0);
        return (
          <li key={l.id} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-panel-2">
            <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(l)}>
              <span className="block font-medium">{l.name}</span>
              <span className="block text-sm text-muted">
                {parseDay(l.day).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })} · {sets} séries
                {l.endedAt ? ` · ${Math.round((l.endedAt - l.startedAt) / 60000)} min` : ""}
              </span>
            </button>
            <button className="btn-ghost btn-sm hover:text-coral" onClick={() => confirm("Supprimer cette séance de l'historique ?") && deleteLog(l.id)} aria-label={`Supprimer ${l.name} du ${l.day}`}>
              Supprimer
            </button>
          </li>
        );
      })}
    </ul>
  );
}
