import { useState, type FormEvent } from "react";
import { patch, remove, save, type Rec } from "../../../core/db";
import { todayKey } from "../../../core/platform";
import { T, fmtJour, useExamens } from "./data";
import { lireChapitres, planifier, type Examen } from "./revisions";

const joursAvant = (date: string, today: string) => Math.round((Date.parse(date) - Date.parse(today)) / 86400000);

/** Planning de révisions : un examen, ses chapitres, des créneaux répartis jusqu'à la veille. */
export function Revisions() {
  const today = todayKey();
  const examens = useExamens();
  const [edit, setEdit] = useState<Rec<Examen> | null>(null);

  const aVenir = (examens ?? []).filter((x) => x.date >= today);
  const passes = (examens ?? []).filter((x) => x.date < today).reverse();

  return (
    <div className="flex flex-col gap-4">
      <ExamenForm key={edit?.id ?? "nouveau"} edit={edit} onDone={() => setEdit(null)} />
      {aVenir.length === 0 && <p className="text-sm text-muted">Aucun examen à venir. Saisis-en un : les révisions se répartissent jusqu'à la veille.</p>}
      <div className="grid gap-3 lg:grid-cols-2">
        {aVenir.map((x) => <ExamenCard key={x.id} x={x} today={today} onEdit={() => setEdit(x)} />)}
      </div>
      {passes.length > 0 && (
        <details className="more">
          <summary>Examens passés ({passes.length})</summary>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            {passes.map((x) => <ExamenCard key={x.id} x={x} today={today} onEdit={() => setEdit(x)} />)}
          </div>
        </details>
      )}
    </div>
  );
}

function ExamenCard({ x, today, onEdit }: { x: Rec<Examen>; today: string; onEdit: () => void }) {
  const faits = x.slots.filter((s) => s.done).flatMap((s) => s.chapters).length;
  const j = joursAvant(x.date, today);
  const toggle = (i: number) => patch<Examen>(T.examens, x.id, { slots: x.slots.map((s, k) => (k === i ? { ...s, done: !s.done } : s)) });

  return (
    <section className="panel" aria-label={`Examen de ${x.subject}`}>
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold">{x.subject}</h3>
        <p className="text-muted">
          {fmtJour(x.date, { weekday: "long", day: "numeric", month: "long" })}
          {j >= 0 && <span className={j <= 3 ? " font-medium text-coral" : ""}>{j === 0 ? " · aujourd'hui" : ` · J-${j}`}</span>}
        </p>
      </header>
      <div className="flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
          <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${x.chapters.length ? (faits / x.chapters.length) * 100 : 0}%` }} />
        </div>
        <span className="text-xs tabular-nums text-muted">{faits}/{x.chapters.length} chapitres</span>
      </div>
      <ul className="space-y-1">
        {x.slots.map((s, i) => (
          <li key={`${s.date}-${i}`}>
            <label className="flex items-start gap-3 rounded-lg px-1.5 py-1 hover:bg-panel-2">
              <input type="checkbox" checked={s.done} onChange={() => toggle(i)} className="mt-0.5 h-4 w-4 accent-[var(--accent)]" />
              <span className={`w-24 shrink-0 first-letter:uppercase ${s.date === today ? "font-medium text-[var(--accent)]" : "text-muted"}`}>
                {s.date === today ? "Aujourd'hui" : fmtJour(s.date)}
              </span>
              <span className={s.done ? "text-muted line-through" : ""}>{s.chapters.join(", ")}</span>
            </label>
          </li>
        ))}
        {x.slots.length === 0 && <li className="text-muted">Pas de créneau : l'examen est trop proche ou tous les chapitres sont révisés.</li>}
      </ul>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-sm" onClick={() => patch<Examen>(T.examens, x.id, { slots: planifier(x, today) })}
          title="Répartit à nouveau les chapitres non cochés à partir d'aujourd'hui">Replanifier</button>
        <button className="btn btn-sm" onClick={onEdit}>Modifier</button>
        <button className="btn-ghost btn-sm ml-auto hover:text-coral" onClick={() => remove(T.examens, x.id)}>Supprimer</button>
      </div>
    </section>
  );
}

function ExamenForm({ edit, onDone }: { edit: Rec<Examen> | null; onDone: () => void }) {
  const [subject, setSubject] = useState(edit?.subject ?? "");
  const [date, setDate] = useState(edit?.date ?? "");
  const [chapitres, setChapitres] = useState(edit?.chapters.join("\n") ?? "");

  async function submit(e: FormEvent) {
    e.preventDefault();
    const chapters = lireChapitres(chapitres);
    if (!subject.trim() || !date || chapters.length === 0) return;
    // modification : les créneaux cochés restent, le reste est réparti à nouveau
    const slots = planifier({ date, chapters, slots: edit?.slots ?? [] }, todayKey());
    await save<Examen>(T.examens, { subject: subject.trim(), date, chapters, slots, id: edit?.id });
    setSubject(""); setDate(""); setChapitres("");
    onDone();
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-2 gap-3 md:grid-cols-[2fr_1fr]" aria-label={edit ? "Modifier l'examen" : "Ajouter un examen"}>
      <label className="flex flex-col gap-1.5"><span className="label">Matière</span>
        <input className="input" required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Réseaux" /></label>
      <label className="flex flex-col gap-1.5"><span className="label">Date de l'examen</span>
        <input className="input" type="date" required min={edit ? undefined : todayKey()} value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <label className="col-span-2 flex flex-col gap-1.5"><span className="label">Chapitres (un par ligne)</span>
        <textarea className="input" rows={3} required value={chapitres} onChange={(e) => setChapitres(e.target.value)} placeholder={"VLAN\nRoutage inter-VLAN\nDHCP"} /></label>
      <div className="col-span-2 flex gap-2">
        <button className="btn-accent" type="submit">{edit ? "Enregistrer" : "Planifier"}</button>
        {edit && <button className="btn-ghost" type="button" onClick={onDone}>Annuler</button>}
      </div>
    </form>
  );
}
