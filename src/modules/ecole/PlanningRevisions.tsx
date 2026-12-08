import { useState, type FormEvent } from "react";
import { patch, remove, save, type Rec } from "../../core/db";
import { todayKey } from "../../core/platform";
import { T, fmtJour, useExamens, useSubjects } from "./data";
import { addDays, joursAvant, lireChapitres, planifier, type Examen } from "./revisions";

/** Révisions de tous les examens, par jour : aujourd'hui (et les retards) puis les 14 jours suivants. */
export function AgendaRevisions() {
  const today = todayKey();
  const examens = useExamens() ?? [];
  const rows = examens.flatMap((x) => x.slots.map((s, i) => ({ x, s, i }))).filter(({ s }) => s.date >= today && s.date <= addDays(today, 14));
  const days = [...new Set(rows.map((r) => r.s.date))].sort();
  const toggle = (x: Rec<Examen>, i: number) => patch<Examen>(T.examens, x.id, { slots: x.slots.map((s, k) => (k === i ? { ...s, done: !s.done } : s)) });
  if (!days.length) return <p className="py-4 text-sm text-muted">Aucune révision prévue dans les deux semaines. Ajoute un examen dans l'onglet Examens : les chapitres se répartissent tout seuls.</p>;
  return (
    <ol className="flex flex-col gap-4">
      {days.map((d) => (
        <li key={d}>
          <h3 className={`mb-1 text-sm font-semibold first-letter:uppercase ${d === today ? "text-[var(--accent)]" : ""}`}>{d === today ? "Aujourd'hui" : fmtJour(d, { weekday: "long", day: "numeric", month: "long" })}</h3>
          <ul className="flex flex-col gap-1">
            {rows.filter((r) => r.s.date === d).map(({ x, s, i }) => (
              <li key={`${x.id}-${i}`}>
                <label className="flex items-start gap-3 rounded-lg px-1.5 py-1 hover:bg-panel-2">
                  <input type="checkbox" checked={s.done} onChange={() => toggle(x, i)} className="mt-0.5 h-4 w-4 accent-[var(--accent)]" />
                  <span className={s.done ? "text-muted line-through" : ""}>
                    <span className="font-medium">{x.subject}</span> · {s.review ? "relire " : ""}{s.chapters.join(", ")}
                    <span className="text-muted"> · examen {joursAvant(x.date, today) === 0 ? "aujourd'hui" : `J-${joursAvant(x.date, today)}`}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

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
  const faits = new Set(x.slots.filter((s) => s.done && !s.review).flatMap((s) => s.chapters)).size;
  const j = joursAvant(x.date, today);
  const toggle = (i: number) => patch<Examen>(T.examens, x.id, { slots: x.slots.map((s, k) => (k === i ? { ...s, done: !s.done } : s)) });

  return (
    <section className="panel" aria-label={`Examen de ${x.subject}`}>
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-semibold">{x.subject}{x.coef ? <span className="font-normal text-muted"> · coef. {x.coef}</span> : null}</h3>
          <p className="text-sm text-muted first-letter:uppercase">
            {fmtJour(x.date, { weekday: "long", day: "numeric", month: "long" })}{x.time ? ` à ${x.time}` : ""}
            {x.spaced ? " · révision espacée" : ""}
          </p>
        </div>
        {j >= 0 && (
          <p className={`shrink-0 text-right ${j <= 3 ? "text-coral" : ""}`} aria-label={j === 0 ? "Aujourd'hui" : `Dans ${j} jours`}>
            <span className="block text-3xl font-semibold leading-none tabular-nums">{j === 0 ? "Auj." : `J-${j}`}</span>
          </p>
        )}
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
              <span className={s.done ? "text-muted line-through" : ""}>
                {s.review && <span className="badge mr-1.5">Relecture</span>}
                {s.chapters.join(", ")}
              </span>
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
  const [coef, setCoef] = useState(edit?.coef ? String(edit.coef) : "");
  const [time, setTime] = useState(edit?.time ?? "");
  const [spaced, setSpaced] = useState(edit ? !!edit.spaced : true);
  const subjects = useSubjects();

  async function submit(e: FormEvent) {
    e.preventDefault();
    const chapters = lireChapitres(chapitres);
    if (!subject.trim() || !date || chapters.length === 0) return;
    // modification : les créneaux cochés restent, le reste est réparti à nouveau
    const slots = planifier({ date, chapters, spaced, slots: edit?.slots ?? [] }, todayKey());
    const c = Number(coef.replace(",", "."));
    await save<Examen>(T.examens, { subject: subject.trim(), date, chapters, slots, spaced, time: time || undefined, coef: Number.isFinite(c) && c > 0 ? c : undefined, id: edit?.id });
    setSubject(""); setDate(""); setChapitres(""); setCoef(""); setTime("");
    onDone();
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label={edit ? "Modifier l'examen" : "Ajouter un examen"}>
      <label className="col-span-2 flex flex-col gap-1.5"><span className="label">Matière</span>
        <input className="input" required list="exam-matieres" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Réseaux" /></label>
      <datalist id="exam-matieres">{subjects.map((n) => <option key={n} value={n} />)}</datalist>
      <label className="flex flex-col gap-1.5"><span className="label">Date de l'examen</span>
        <input className="input" type="date" required min={edit ? undefined : todayKey()} value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <label className="flex flex-col gap-1.5"><span className="label">Heure</span>
        <input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
      <label className="flex flex-col gap-1.5"><span className="label">Coefficient</span>
        <input className="input" inputMode="decimal" value={coef} onChange={(e) => setCoef(e.target.value)} placeholder="1" /></label>
      <label className="col-span-2 flex items-center gap-2 self-end pb-2 text-sm md:col-span-3">
        <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={spaced} onChange={(e) => setSpaced(e.target.checked)} />
        Révision espacée : relire chaque chapitre à J+1, J+3 et J+7
      </label>
      <label className="col-span-2 flex flex-col gap-1.5 md:col-span-4"><span className="label">Chapitres (un par ligne)</span>
        <textarea className="input" rows={3} required value={chapitres} onChange={(e) => setChapitres(e.target.value)} placeholder={"VLAN\nRoutage inter-VLAN\nDHCP"} /></label>
      <div className="col-span-2 flex gap-2 md:col-span-4">
        <button className="btn-accent" type="submit">{edit ? "Enregistrer" : "Planifier"}</button>
        {edit && <button className="btn-ghost" type="button" onClick={onDone}>Annuler</button>}
      </div>
    </form>
  );
}
