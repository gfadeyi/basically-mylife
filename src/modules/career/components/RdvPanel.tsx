import { useEffect, useRef, useState } from "react";
import type { Application, RdvEntretien } from "../types";
import { updateApplication } from "../data";
import { Field, Input, Textarea } from "./ui";

/** Fiche d'entretien saisie à la main : date et heure, questions préparées, notes après coup. */
export function RdvPanel({ app }: { app: Application }) {
  const [r, setR] = useState<RdvEntretien>(app.rdv ?? {});
  const [saved, setSaved] = useState(false);
  const prev = useRef(app.rdv);
  // relit la fiche si elle change ailleurs (synchro, autre onglet)
  // (sans écraser une saisie en cours : seul le débrief, enregistré à côté, est repris)
  useEffect(() => {
    setR((cur) => {
      const dirtyNow = JSON.stringify({ ...cur, debrief: undefined }) !== JSON.stringify({ ...(prev.current ?? {}), debrief: undefined });
      prev.current = app.rdv;
      return dirtyNow ? { ...cur, debrief: app.rdv?.debrief } : app.rdv ?? {};
    });
  }, [app.rdv]);
  const set = (k: keyof RdvEntretien, v: string) => { setR((x) => ({ ...x, [k]: v || undefined })); setSaved(false); };
  const dirty = JSON.stringify(r) !== JSON.stringify(app.rdv ?? {});
  const empty = !r.at && !r.questions && !r.notes && !r.debrief;

  async function save() {
    await updateApplication(app.id, { rdv: empty ? undefined : r });
    setSaved(true);
  }

  return (
    <section className="panel" aria-label="Fiche d'entretien">
      <h3 className="text-base font-semibold">Fiche d'entretien</h3>
      <Field label="Date et heure"><Input type="datetime-local" value={r.at ?? ""} onChange={(e) => set("at", e.target.value)} /></Field>
      <Field label="Questions préparées"><Textarea rows={3} value={r.questions ?? ""} onChange={(e) => set("questions", e.target.value)}
        placeholder="Ce que je veux demander ou bien répondre" /></Field>
      <Field label="Notes après l'entretien"><Textarea rows={3} value={r.notes ?? ""} onChange={(e) => set("notes", e.target.value)}
        placeholder="Qui j'ai vu, ce qui a été dit, suite prévue" /></Field>
      <div className="flex items-center gap-3">
        <button type="button" className="btn" disabled={!dirty} onClick={save}>Enregistrer la fiche</button>
        {saved && !dirty && <span className="text-sm text-muted" role="status">Fiche enregistrée.</span>}
        {app.rdv && (
          <button type="button" className="btn-ghost ml-auto hover:text-coral"
            onClick={async () => { const keep = app.rdv?.debrief ? { debrief: app.rdv.debrief } : undefined; await updateApplication(app.id, { rdv: keep }); setR(keep ?? {}); }}>
            Effacer
          </button>
        )}
      </div>
    </section>
  );
}
