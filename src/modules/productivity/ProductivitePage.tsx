import { useEffect, useState } from "react";
import { TachesTab } from "./TachesTab";
import { NotesTab } from "./NotesTab";
import { RevueTab } from "./RevueTab";
import { ShortcutsTile } from "./ShortcutsTile";
import { HabitudesTab } from "./HabitudesTab";
import { JournalTab } from "./JournalTab";
import { ObjectifsTab } from "./ObjectifsTab";
import { BudgetTab } from "./BudgetTab";

export const TABS = [
  { id: "taches", label: "Tâches", C: TachesTab },
  { id: "notes", label: "Notes", C: NotesTab },
  { id: "habitudes", label: "Habitudes", C: HabitudesTab },
  { id: "journal", label: "Journal", C: JournalTab },
  { id: "objectifs", label: "Objectifs de l'année", C: ObjectifsTab },
  { id: "budget", label: "Budget", C: BudgetTab },
  { id: "revue", label: "Revue de la semaine", C: RevueTab },
  { id: "raccourcis", label: "Raccourcis", C: ShortcutsTile },
];

const sub = () => window.location.hash.replace(/^#\/?productivity\/?/, "");

/** Page Productivité (#/productivity/<onglet>). */
export default function ProductivitePage() {
  const [tab, setTab] = useState(sub);
  useEffect(() => {
    const on = () => setTab(sub());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const active = TABS.find((t) => t.id === tab) ?? TABS[0];
  return (
    <div className="card gap-4">
      <div className="tabs flex-wrap" role="tablist" aria-label="Productivité">
        {TABS.map((t) => (
          <a key={t.id} role="tab" aria-selected={active.id === t.id} href={`#/productivity/${t.id}`} className={`tab ${active.id === t.id ? "tab-on" : ""}`}>{t.label}</a>
        ))}
      </div>
      <div role="tabpanel" aria-label={active.label}>
        <active.C />
      </div>
    </div>
  );
}
