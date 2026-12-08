import { useEffect, useState } from "react";
import { Devoirs } from "./Devoirs";
import { AgendaRevisions, Revisions } from "./PlanningRevisions";
import { Notes } from "./NotesTab";
import { AlternanceTab, EdtTab } from "./EdtTab";
import { AbsencesTab, ProjetsTab } from "./VieScolaire";
import { EtudeTab } from "./EtudeTab";

export const TABS = [
  { id: "devoirs", label: "Devoirs", C: Devoirs },
  { id: "examens", label: "Examens", C: Revisions },
  { id: "revisions", label: "Révisions", C: AgendaRevisions },
  { id: "notes", label: "Notes", C: Notes },
  { id: "etude", label: "Étude", C: EtudeTab },
  { id: "edt", label: "Emploi du temps", C: EdtTab },
  { id: "alternance", label: "Alternance", C: AlternanceTab },
  { id: "absences", label: "Absences", C: AbsencesTab },
  { id: "projets", label: "Projets", C: ProjetsTab },
];

const sub = () => window.location.hash.replace(/^#\/?ecole\/?/, "");

/** Page École (#/ecole/<onglet>). */
export default function EcolePage() {
  const [tab, setTab] = useState(sub);
  useEffect(() => {
    const on = () => setTab(sub());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const active = TABS.find((t) => t.id === tab) ?? TABS[0];
  return (
    <div className="card gap-4">
      <div className="tabs flex-wrap" role="tablist" aria-label="École">
        {TABS.map((t) => (
          <a key={t.id} role="tab" aria-selected={active.id === t.id} href={`#/ecole/${t.id}`} className={`tab ${active.id === t.id ? "tab-on" : ""}`}>{t.label}</a>
        ))}
      </div>
      <div role="tabpanel" aria-label={active.label}>
        <active.C />
      </div>
    </div>
  );
}
