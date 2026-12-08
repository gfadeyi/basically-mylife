import { useState, type FormEvent } from "react";
import { alive, patch, remove, save } from "../../core/db";
import { todayKey } from "../../core/platform";
import { T, fmtJour, useMatieres, useNotes, useSubjects } from "./data";
import { fmtNote, moyenne, moyenneGenerale, noteNecessaire, sur20, type Matiere, type Note } from "./notes";

const num = (s: string) => {
  const v = Number(s.replace(",", "."));
  return s.trim() && Number.isFinite(v) ? v : undefined;
};

/** Notes : moyenne par matière et générale, coefficients, objectif, et « quelle note il me faut ». */
export function Notes() {
  const notes = useNotes() ?? [];
  const matieres = useMatieres() ?? [];
  const subjects = useSubjects();
  const general = moyenneGenerale(notes, matieres);
  const names = [...new Set([...matieres.map((m) => m.name), ...notes.map((n) => n.subject)])].sort((a, b) => a.localeCompare(b));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <p className="flex items-baseline gap-2">
          <span className="text-4xl font-semibold tabular-nums">{fmtNote(general)}</span>
          <span className="text-sm text-muted">/ 20 de moyenne générale</span>
        </p>
        <NoteForm subjects={subjects} />
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {names.map((n) => (
          <MatiereCard key={n} name={n} matiere={matieres.find((m) => m.name === n)} notes={notes.filter((x) => x.subject === n)} />
        ))}
      </div>
      {names.length === 0 && <p className="text-sm text-muted">Aucune note pour l'instant. Ajoute ta première note : la matière se crée toute seule.</p>}
    </div>
  );
}

function NoteForm({ subjects }: { subjects: string[] }) {
  const [f, setF] = useState({ subject: "", value: "", outOf: "20", coef: "1", label: "", date: todayKey() });
  async function submit(e: FormEvent) {
    e.preventDefault();
    const value = num(f.value), outOf = num(f.outOf) ?? 20, coef = num(f.coef) ?? 1;
    if (!f.subject.trim() || value == null || outOf <= 0 || value < 0 || value > outOf || coef <= 0) return;
    setF({ ...f, value: "", label: "" }); // vidé avant l'écriture (une saisie commencée entre-temps n'est pas effacée), remis si elle échoue
    try { await save<Note>(T.notes, { subject: f.subject.trim(), value, outOf, coef, date: f.date, label: f.label.trim() || undefined }); } catch { setF(f); }
  }
  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2" aria-label="Ajouter une note">
      <label className="flex flex-col gap-1"><span className="label">Matière</span>
        <input className="input w-40" required list="notes-matieres" value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></label>
      <datalist id="notes-matieres">{subjects.map((s) => <option key={s} value={s} />)}</datalist>
      <label className="flex flex-col gap-1"><span className="label">Note</span>
        <input className="input w-20" required inputMode="decimal" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} /></label>
      <label className="flex flex-col gap-1"><span className="label">Sur</span>
        <input className="input w-16" inputMode="decimal" value={f.outOf} onChange={(e) => setF({ ...f, outOf: e.target.value })} /></label>
      <label className="flex flex-col gap-1"><span className="label">Coef.</span>
        <input className="input w-16" inputMode="decimal" value={f.coef} onChange={(e) => setF({ ...f, coef: e.target.value })} /></label>
      <label className="flex flex-col gap-1"><span className="label">Intitulé</span>
        <input className="input w-36" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} placeholder="Partiel" /></label>
      <label className="flex flex-col gap-1"><span className="label">Date</span>
        <input className="input" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
      <button className="btn-accent">+ Note</button>
    </form>
  );
}

function MatiereCard({ name, matiere, notes }: { name: string; matiere?: Matiere & { id: string }; notes: (Note & { id: string })[] }) {
  const m = moyenne(notes);
  const [simCoef, setSimCoef] = useState("1");
  const target = matiere?.target;
  const c = num(simCoef);
  const need = target != null ? noteNecessaire(notes, target, c && c > 0 ? c : 1) : null;
  // relu en base : deux champs quittés coup sur coup ne créent pas deux fiches pour la même matière
  const upsert = async (changes: Partial<Matiere>) => {
    const existing = await alive<Matiere>(T.matieres).filter((m) => m.name === name).first();
    if (existing) await patch<Matiere>(T.matieres, existing.id, changes);
    else await save<Matiere>(T.matieres, { name, coef: 1, ...changes });
  };

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-line p-4" aria-label={`Notes de ${name}`}>
      <header className="flex items-baseline justify-between gap-2">
        <h3 className="font-semibold">{name}</h3>
        <p className="tabular-nums">
          <span className={`text-2xl font-semibold ${m != null && target != null ? (m >= target ? "text-lime" : "text-amber") : ""}`}>{fmtNote(m)}</span>
          <span className="text-sm text-muted"> / 20</span>
        </p>
      </header>
      <div className="flex flex-wrap gap-2">
        <label className="flex items-center gap-1.5 text-sm text-muted">Coef. matière
          <input className="input w-16 py-1" inputMode="decimal" key={matiere?.coef} defaultValue={matiere?.coef ?? 1}
            onBlur={(e) => { const v = num(e.target.value); if (v && v > 0 && v !== (matiere?.coef ?? 1)) void upsert({ coef: v }); }} /></label>
        <label className="flex items-center gap-1.5 text-sm text-muted">Objectif
          <input className="input w-16 py-1" inputMode="decimal" key={target} defaultValue={target ?? ""} placeholder="—"
            onBlur={(e) => { const v = num(e.target.value); if (v !== target && (v == null || (v >= 0 && v <= 20))) void upsert({ target: v }); }} /></label>
      </div>
      {target != null && (
        <p className="rounded-lg bg-panel-2/60 px-3 py-2 text-sm">
          Pour viser {fmtNote(target)}, il te faut{" "}
          <strong className={need! > 20 ? "text-coral" : ""}>{need! <= 0 ? "n'importe quelle note" : need! > 20 ? `${fmtNote(need)} (hors d'atteinte)` : `${fmtNote(need)} / 20`}</strong>{" "}
          à la prochaine évaluation de coef.{" "}
          <input className="input inline-block w-14 px-1 py-0.5 text-center" inputMode="decimal" value={simCoef} onChange={(e) => setSimCoef(e.target.value)} aria-label="Coefficient de la prochaine évaluation" />
        </p>
      )}
      <ul className="flex flex-col gap-1 text-sm">
        {[...notes].reverse().map((n) => (
          <li key={n.id} className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate">{n.label ?? "Note"} <span className="text-muted">· {fmtJour(n.date)}{n.coef !== 1 ? ` · coef. ${fmtNote(n.coef)}` : ""}</span></span>
            <span className="flex shrink-0 items-center gap-1 tabular-nums">
              {fmtNote(n.value)}/{fmtNote(n.outOf)}{n.outOf !== 20 && <span className="text-muted">({fmtNote(sur20(n))})</span>}
              <button className="btn-ghost btn-sm" onClick={() => remove(T.notes, n.id)} aria-label={`Supprimer la note ${n.label ?? ""} du ${fmtJour(n.date)}`}>×</button>
            </span>
          </li>
        ))}
        {notes.length === 0 && <li className="text-muted">Pas encore de note.</li>}
      </ul>
    </section>
  );
}
