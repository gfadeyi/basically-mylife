import { useId, useState, type CSSProperties, type FormEvent } from "react";
import { patch, remove, save } from "../../core/db";
import { activate, deleteProgram, duplicateProgram, newId, setExercises, useActiveProgram, useCustomExercises, usePrograms, useSessions, type R } from "./data";
import { setCurrent, startLog, useCurrent } from "./current";
import { ImportDialog } from "./ImportDialog";
import { num, parseRest } from "./importer";
import {
  KIND_LABEL, LIBRARY, T, WEEKDAYS, findExercise, weekdayOf, type BlockKind, type PlanExercise, type Program, type Session,
} from "./model";

const fmtRest = (s?: number) => (s == null ? "" : s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60}` : ""}` : `${s} s`);
const fmtKg = (n?: number) => (n == null ? "" : `${String(n).replace(".", ",")} kg`);

/** Onglet « Mon programme » : semaine en cours, séance du jour, édition des séances et exercices. */
export function ProgrammeTab() {
  const programs = usePrograms();
  const active = useActiveProgram();
  const [shownId, setShownId] = useState<string | null>(null);
  const program = programs?.find((p) => p.id === shownId) ?? active ?? null;
  const sessions = useSessions(program?.id);
  const [importing, setImporting] = useState(false);
  const today = weekdayOf();
  const current = useCurrent();

  if (programs === undefined) return null;

  if (!program) {
    return (
      <div className="flex flex-col items-start gap-3 py-6">
        <p className="text-lg font-semibold">Pas encore de programme</p>
        <p className="max-w-prose text-sm text-muted">
          Importe le tien (texte, tableau, JSON ou réponse de ton IA) ou pars d'un modèle : tu pourras tout modifier ensuite.
        </p>
        <button className="btn-accent" onClick={() => setImporting(true)}>Importer ou choisir un modèle</button>
        {importing && <ImportDialog onClose={() => setImporting(false)} />}
      </div>
    );
  }

  const todays = sessions?.filter((s) => s.weekday === today) ?? [];

  return (
    <div className="flex flex-col gap-5">
      <ProgramBar programs={programs} program={program} onShow={setShownId} onImport={() => setImporting(true)} />

      {program.active === 1 && (
        <section aria-labelledby="today-h" className="rounded-xl border border-[color-mix(in_oklab,var(--accent)_45%,var(--color-line))] p-4">
          <h3 id="today-h" className="mb-3 text-base font-semibold">Séance du jour · {WEEKDAYS[today]}</h3>
          {todays.length === 0 && <p className="text-sm text-muted">Repos aujourd'hui. Tu peux quand même lancer une séance plus bas.</p>}
          {todays.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-3">
              <p>
                <span className="font-medium">{s.name}</span>
                <span className="text-sm text-muted"> · {s.exercises.length} exercices</span>
              </p>
              {current?.sessionId === s.id ? (
                <a className="btn-accent" href="#/sport/seance">Reprendre la séance</a>
              ) : (
                <a className="btn-accent" href="#/sport/seance" onClick={() => !current && setCurrent(startLog(s))}>
                  Commencer
                </a>
              )}
            </div>
          ))}
        </section>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {sessions?.map((s) => <SessionCard key={s.id} s={s} isToday={s.weekday === today && program.active === 1} />)}
        <AddSession programId={program.id} count={sessions?.length ?? 0} />
      </div>

      {importing && <ImportDialog onClose={() => setImporting(false)} />}
    </div>
  );
}

function ProgramBar(props: { programs: R<Program>[]; program: R<Program>; onShow: (id: string) => void; onImport: () => void }) {
  const { program } = props;
  const [name, setName] = useState(program.name);
  const [prev, setPrev] = useState(program.id);
  if (prev !== program.id) { setPrev(program.id); setName(program.name); }
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="flex min-w-[12rem] flex-1 flex-col gap-1">
        <span className="label">Programme</span>
        <select className="input" value={program.id} onChange={(e) => props.onShow(e.target.value)}>
          {props.programs.map((p) => (
            <option key={p.id} value={p.id}>{p.name}{p.active ? " (actif)" : p.archived ? " (archivé)" : ""}</option>
          ))}
        </select>
      </label>
      <label className="flex min-w-[12rem] flex-1 flex-col gap-1">
        <span className="label">Nom</span>
        <input
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name.trim() && name !== program.name && patch<Program>(T.programs, program.id, { name: name.trim() })}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        {program.active !== 1 && <button className="btn-accent" onClick={() => activate(program.id)}>Rendre actif</button>}
        <button className="btn" onClick={props.onImport}>Importer / modèle</button>
        <button className="btn" onClick={() => duplicateProgram(program.id)}>Dupliquer</button>
        {program.active !== 1 && !program.archived && (
          <button className="btn" onClick={() => patch<Program>(T.programs, program.id, { archived: true })}>Archiver</button>
        )}
        {program.active === 1 && (
          <button className="btn" onClick={() => patch<Program>(T.programs, program.id, { active: 0, archived: true })}>Archiver</button>
        )}
        <button
          className="btn-ghost"
          onClick={() => confirm(`Supprimer « ${program.name} » et ses séances ?`) && deleteProgram(program.id)}
        >
          Supprimer
        </button>
      </div>
    </div>
  );
}

function AddSession(props: { programId: string; count: number }) {
  const [name, setName] = useState("");
  const [day, setDay] = useState(weekdayOf());
  async function add(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    await save<Session>(T.sessions, { programId: props.programId, name: name.trim(), weekday: day, order: props.count, exercises: [] });
    setName("");
  }
  return (
    <form onSubmit={add} className="flex flex-col gap-2 self-start rounded-xl border border-dashed border-line p-4">
      <p className="text-sm font-medium">Ajouter une séance</p>
      <input className="input" placeholder="Nom (ex. Push)" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nom de la séance" />
      <div className="flex gap-2">
        <select className="input" value={day} onChange={(e) => setDay(+e.target.value)} aria-label="Jour">
          {WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
        </select>
        <button className="btn shrink-0">+ Ajouter</button>
      </div>
    </form>
  );
}

function SessionCard({ s, isToday }: { s: R<Session>; isToday: boolean }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const current = useCurrent();
  const move = (i: number, d: number) => {
    const list = [...s.exercises];
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    void setExercises(s, list);
  };
  async function duplicate() {
    await save<Session>(T.sessions, {
      programId: s.programId, name: `${s.name} (copie)`, weekday: s.weekday, order: s.order + 0.5,
      exercises: s.exercises.map((e) => ({ ...e, id: newId() })),
    });
  }
  return (
    <article className={`flex flex-col gap-3 rounded-xl border p-4 ${isToday ? "border-[var(--accent)]" : "border-line"} bg-panel-2/40`}>
      <header className="flex flex-wrap items-center gap-2">
        <input
          className="min-w-0 flex-1 rounded-md bg-transparent px-1 py-0.5 font-semibold outline-none focus:bg-ink/60"
          defaultValue={s.name}
          key={s.id}
          aria-label="Nom de la séance"
          onBlur={(e) => e.target.value.trim() && e.target.value !== s.name && patch<Session>(T.sessions, s.id, { name: e.target.value.trim() })}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
        <select
          className="rounded-md border border-line bg-panel px-2 py-1 text-xs"
          value={s.weekday}
          onChange={(e) => patch<Session>(T.sessions, s.id, { weekday: +e.target.value })}
          aria-label={`Déplacer « ${s.name} » à un autre jour`}
        >
          {WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
        </select>
      </header>

      <ol className="flex flex-col gap-1">
        {s.exercises.map((e, i) =>
          editing === e.id ? (
            <li key={e.id}>
              <ExerciseForm
                initial={e}
                onCancel={() => setEditing(null)}
                onSave={(x) => { void setExercises(s, s.exercises.map((y) => (y.id === e.id ? x : y))); setEditing(null); }}
              />
            </li>
          ) : (
            <li key={e.id} className="group flex items-center gap-2 rounded-lg px-1 py-1 hover:bg-panel-2">
              {e.group && <span className="badge" style={{ "--tint": "var(--color-violet)" } as CSSProperties} title={KIND_LABEL[e.kind ?? "superset"]}>{e.group}</span>}
              <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(e.id)} aria-label={`Modifier ${e.name}`}>
                <span className="block truncate text-sm">{e.name}</span>
                <span className="block text-xs text-muted tabular-nums">
                  {e.sets} × {e.reps}{e.load != null ? ` · ${fmtKg(e.load)}` : ""}{e.rest ? ` · repos ${fmtRest(e.rest)}` : ""}
                  {e.kind && e.kind !== "normal" ? ` · ${KIND_LABEL[e.kind]}` : ""}{e.warmup ? " · échauffement" : ""}
                </span>
              </button>
              <span className="flex shrink-0 items-center">
                <button className="btn-ghost btn-sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Monter ${e.name}`}>↑</button>
                <button className="btn-ghost btn-sm" onClick={() => move(i, 1)} disabled={i === s.exercises.length - 1} aria-label={`Descendre ${e.name}`}>↓</button>
                <button className="btn-ghost btn-sm hover:text-coral" onClick={() => setExercises(s, s.exercises.filter((y) => y.id !== e.id))} aria-label={`Retirer ${e.name}`}>−</button>
              </span>
            </li>
          ),
        )}
        {s.exercises.length === 0 && editing !== "new" && <li className="text-sm text-muted">Aucun exercice : ajoute le premier.</li>}
      </ol>

      {editing === "new" ? (
        <ExerciseForm onCancel={() => setEditing(null)} onSave={(x) => { void setExercises(s, [...s.exercises, x]); setEditing(null); }} />
      ) : (
        <div className="mt-auto flex flex-wrap gap-2">
          <button className="btn btn-sm" onClick={() => setEditing("new")}>+ Exercice</button>
          <a className="btn btn-sm" href="#/sport/seance" onClick={() => !current && setCurrent(startLog(s))}>Lancer</a>
          <button className="btn-ghost btn-sm" onClick={duplicate}>Dupliquer</button>
          <button
            className="btn-ghost btn-sm hover:text-coral"
            onClick={() => confirm(`Retirer la séance « ${s.name} » ?`) && remove(T.sessions, s.id)}
            aria-label={`Retirer la séance ${s.name}`}
          >
            − Retirer
          </button>
        </div>
      )}
    </article>
  );
}

export function ExerciseForm(props: { initial?: PlanExercise; onSave: (e: PlanExercise) => void; onCancel: () => void }) {
  const i = props.initial;
  const custom = useCustomExercises();
  const formId = useId();
  const [f, setF] = useState({
    name: i?.name ?? "", sets: String(i?.sets ?? 3), reps: i?.reps ?? "10", load: i?.load == null ? "" : String(i.load),
    rest: i?.rest == null ? "90" : String(i.rest), kind: i?.kind ?? "normal", group: i?.group ?? "", warmup: !!i?.warmup, notes: i?.notes ?? "",
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const known = findExercise(f.name, custom);
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!f.name.trim()) return;
    props.onSave({
      id: i?.id ?? newId(),
      name: f.name.trim(),
      sets: Math.max(1, Math.round(num(f.sets) ?? 1)),
      reps: f.reps.trim() || "10",
      load: num(f.load),
      rest: parseRest(f.rest),
      kind: f.kind === "normal" ? undefined : (f.kind as BlockKind),
      group: f.group.trim().toUpperCase() || undefined,
      warmup: f.warmup || undefined,
      notes: f.notes.trim() || undefined,
      rpe: i?.rpe,
    });
  }
  return (
    <form onSubmit={submit} className="grid grid-cols-2 gap-2 rounded-lg border border-line bg-panel p-3 sm:grid-cols-4">
      <div className="col-span-2 flex flex-col gap-1 sm:col-span-4">
        <label className="flex flex-col gap-1">
          <span className="label">Exercice</span>
          <input className="input" list="sport-exos" value={f.name} onChange={set("name")} required autoFocus aria-describedby={known?.cues ? `${formId}-cues` : undefined} />
        </label>
        {known?.cues && <span id={`${formId}-cues`} className="text-xs text-muted">{known.cues}</span>}
      </div>
      <label className="flex flex-col gap-1"><span className="label">Séries</span><input className="input" inputMode="numeric" value={f.sets} onChange={set("sets")} /></label>
      <label className="flex flex-col gap-1"><span className="label">Reps</span><input className="input" value={f.reps} onChange={set("reps")} /></label>
      <label className="flex flex-col gap-1"><span className="label">Charge (kg)</span><input className="input" inputMode="decimal" value={f.load} onChange={set("load")} /></label>
      <label className="flex flex-col gap-1"><span className="label">Repos (s)</span><input className="input" inputMode="numeric" value={f.rest} onChange={set("rest")} /></label>
      <label className="flex flex-col gap-1">
        <span className="label">Type</span>
        <select className="input" value={f.kind} onChange={set("kind")}>
          {Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="label">Groupe (A, B…)</span>
        <input className="input" maxLength={2} value={f.group} onChange={set("group")} placeholder="—" />
      </label>
      <label className="col-span-2 flex items-center gap-2 self-end pb-2 text-sm">
        <input type="checkbox" checked={f.warmup} onChange={(e) => setF({ ...f, warmup: e.target.checked })} />
        Séries d'échauffement calculées
      </label>
      <label className="col-span-2 flex flex-col gap-1 sm:col-span-4"><span className="label">Notes</span><input className="input" value={f.notes} onChange={set("notes")} /></label>
      <div className="col-span-2 flex gap-2 sm:col-span-4">
        <button className="btn-accent">Enregistrer</button>
        <button type="button" className="btn-ghost" onClick={props.onCancel}>Annuler</button>
      </div>
      <datalist id="sport-exos">
        {[...(custom ?? []), ...LIBRARY].map((x) => <option key={x.name} value={x.name} />)}
      </datalist>
    </form>
  );
}
