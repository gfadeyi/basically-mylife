import type { ComponentType } from "react";
import { SECTIONS } from "./sections";
import { useEffect, useState } from "react";
import { TachesTab } from "./TachesTab";
import { NotesTab } from "./NotesTab";
import { RevueTab } from "./RevueTab";
import { ShortcutsTile } from "./ShortcutsTile";
import { HabitudesTab } from "./HabitudesTab";
import { JournalTab } from "./JournalTab";
import { ObjectifsTab } from "./ObjectifsTab";
import { BudgetTab } from "./BudgetTab";

const COMPOSANTS = {
  taches: TachesTab,
  notes: NotesTab,
  habitudes: HabitudesTab,
  journal: JournalTab,
  objectifs: ObjectifsTab,
  budget: BudgetTab,
  revue: RevueTab,
  raccourcis: ShortcutsTile,
} satisfies Record<(typeof SECTIONS)[number]["id"], ComponentType>;
export const TABS = SECTIONS.map((s) => ({ ...s, C: COMPOSANTS[s.id] }));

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
