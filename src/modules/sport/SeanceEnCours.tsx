import { useEffect, useState } from "react";
import { getVivant } from "../../core/db";
import { finishLog, getCurrent, setCurrent, useCurrent } from "./current";
import { lastFor, setExercises, useCustomExercises, useLogs, type R } from "./data";
import { ExerciseForm } from "./ProgrammeTab";
import {
  FEELING_LABEL, T, deloadAdvice, exportLog, findExercise, nextLoad, type Feeling, type Log, type LogExercise, type LogSet, type Program, type Session,
} from "./model";
import { todayKey } from "../../core/platform";
import { num } from "./importer";

const FEELINGS: Feeling[] = ["facile", "ok", "dur", "echec"];
const kg = (n?: number) => (n == null ? "PDC" : `${String(n).replace(".", ",")} kg`);
/** Champ numérique : on garde le texte tapé (« 62, ») et on n'enregistre le nombre qu'en quittant le champ. */
function NumField(props: { value?: number; onCommit: (v?: number) => void; className: string; label: string; decimal?: boolean; placeholder?: string }) {
  const [raw, setRaw] = useState<string | null>(null);
  const shown = raw ?? (props.value == null ? "" : String(props.value).replace(".", ","));
  const commit = () => {
    if (raw == null) return;
    const v = num(raw);
    if (v !== props.value) props.onCommit(v);
    setRaw(null);
  };
  return (
    <input className={props.className} inputMode={props.decimal ? "decimal" : "numeric"} value={shown} placeholder={props.placeholder} aria-label={props.label}
      onChange={(e) => setRaw(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
  );
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

/** Plein écran pendant la séance : charges précédentes, séries à cocher, minuteur de repos, retour à la fin. */
export function SeanceEnCours() {
  const log = useCurrent();
  const [done, setDone] = useState<R<Log> | null>(null);
  if (done) return <div className="card"><Retour log={done} onClose={() => { setDone(null); location.hash = "#/sport/historique"; }} /></div>;
  if (!log) {
    return (
      <div className="flex flex-col items-start gap-3 py-8">
        <p className="text-lg font-semibold">Aucune séance en cours</p>
        <a className="btn" href="#/sport">Retour au programme</a>
      </div>
    );
  }
  return <Live log={log} onFinished={setDone} />;
}

function Live({ log, onFinished }: { log: Log; onFinished: (l: R<Log>) => void }) {
  const logs = useLogs();
  const custom = useCustomExercises();
  const [restEnd, setRestEnd] = useState<number | null>(null);
  const [restTotal, setRestTotal] = useState(0);
  const [adding, setAdding] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const now = useNow(true);
  const left = restEnd ? Math.max(0, Math.ceil((restEnd - now) / 1000)) : 0;

  useEffect(() => {
    if (restEnd && left === 0) {
      navigator.vibrate?.([250, 120, 250]);
      setRestEnd(null);
    }
  }, [left, restEnd]);

  const fresh = () => getCurrent() ?? log;
  const update = (i: number, ex: LogExercise) => { const cur = fresh(); setCurrent({ ...cur, exercises: cur.exercises.map((e, j) => (j === i ? ex : e)) }); };
  const setSet = (i: number, k: number, s: Partial<LogSet>) => {
    const ex = fresh().exercises[i];
    update(i, { ...ex, sets: ex.sets.map((x, j) => (j === k ? { ...x, ...s } : x)) });
  };

  async function rest(i: number) {
    const plan = log.sessionId ? (await getVivant<Session>(T.sessions, log.sessionId))?.exercises.find((e) => e.id === log.exercises[i].planId) : undefined;
    // dans un superset/circuit, on enchaîne : repos seulement après le dernier exercice du groupe
    const next = log.exercises[i + 1];
    const nextPlan = plan?.group && next ? (await getVivant<Session>(T.sessions, log.sessionId!))?.exercises.find((e) => e.id === next.planId) : undefined;
    if (plan?.group && nextPlan?.group === plan.group) return;
    const secs = plan?.rest ?? 90;
    setRestTotal(secs);
    setRestEnd(Date.now() + secs * 1000);
  }

  const total = log.exercises.reduce((n, e) => n + e.sets.filter((s) => !s.warmup).length, 0);
  const doneN = log.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done && !s.warmup).length, 0);

  return (
    <div data-overlay className="fixed inset-0 z-40 flex flex-col overflow-y-auto bg-ink" role="region" aria-label="Séance en cours">
      <header className="sticky top-0 z-10 border-b border-line bg-ink/95 px-4 py-3 backdrop-blur sm:px-6">
        <div className="mx-auto flex max-w-3xl flex-col gap-2">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-xl font-semibold">{log.name}</h1>
              <p className="text-sm text-muted tabular-nums">
                {mmss(Math.floor((now - log.startedAt) / 1000))} · {doneN}/{total} séries
              </p>
            </div>
            <button className="btn-accent shrink-0" disabled={finishing}
              onClick={async () => { setFinishing(true); try { onFinished(await finishLog(fresh())); } finally { setFinishing(false); } }}>
              Terminer
            </button>
          </div>
          <div className="flex items-center gap-1">
            <label className="mr-auto flex items-center gap-2 text-sm text-muted">
              Sommeil
              <NumField className="input w-16 py-1" decimal placeholder="h" value={log.sleep} label="Heures de sommeil la nuit dernière"
                onCommit={(v) => setCurrent({ ...log, sleep: v })} />
            </label>
            <a className="btn-ghost btn-sm" href="#/sport">Réduire</a>
            <button className="btn-ghost btn-sm" onClick={() => confirm("Abandonner cette séance ? Rien ne sera enregistré.") && (setCurrent(null), (location.hash = "#/sport"))}>
              Abandonner
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-4 pb-32 sm:px-6">
        {log.exercises.map((ex, i) => (
          <ExerciseBlock key={ex.id ?? i} ex={ex} prev={lastFor(logs, ex.name, log.startedAt)?.ex} cues={findExercise(ex.name, custom)?.cues}
            onSet={(k, s) => setSet(i, k, s)}
            onCheck={(k) => { const was = fresh().exercises[i].sets[k].done; setSet(i, k, { done: !was }); if (!was && !ex.sets[k].warmup) void rest(i); }}
            onAddSet={() => update(i, { ...ex, sets: [...ex.sets, { ...ex.sets.filter((s) => !s.warmup).at(-1), done: false, note: undefined, feeling: undefined, rpe: undefined }] })}
            onRemove={() => setCurrent({ ...log, exercises: log.exercises.filter((_, j) => j !== i) })}
          />
        ))}
        {adding ? (
          <ExerciseForm
            onCancel={() => setAdding(false)}
            onSave={(e) => {
              setCurrent({ ...log, exercises: [...log.exercises, { id: crypto.randomUUID(), name: e.name, target: { sets: e.sets, reps: e.reps, load: e.load, rpe: 8 }, sets: Array.from({ length: e.sets }, () => ({ load: e.load, reps: Number(/\d+/.exec(e.reps)?.[0]) || undefined, done: false })) }] });
              setAdding(false);
            }}
          />
        ) : (
          <button className="btn self-start" onClick={() => setAdding(true)}>+ Ajouter un exercice</button>
        )}
        <label className="flex flex-col gap-1">
          <span className="label">Notes de séance</span>
          <textarea className="input min-h-20" value={log.notes ?? ""} onChange={(e) => setCurrent({ ...log, notes: e.target.value || undefined })} />
        </label>
      </main>

      {restEnd && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-panel px-4 py-3" role="timer" aria-live="polite" aria-label="Repos">
          <div className="mx-auto flex max-w-3xl items-center gap-3">
            <span className="text-3xl font-semibold tabular-nums">{mmss(left)}</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-panel-2">
              <div className="h-full bg-[var(--accent)] transition-[width]" style={{ width: `${restTotal ? (left / restTotal) * 100 : 0}%` }} />
            </div>
            <button className="btn btn-sm" onClick={() => setRestEnd((r) => (r ?? Date.now()) - 15_000)}>−15 s</button>
            <button className="btn btn-sm" onClick={() => setRestEnd((r) => (r ?? Date.now()) + 15_000)}>+15 s</button>
            <button className="btn-ghost btn-sm" onClick={() => setRestEnd(null)}>Passer</button>
          </div>
        </div>
      )}
    </div>
  );
}

function ExerciseBlock(props: {
  ex: LogExercise; prev?: LogExercise; cues?: string;
  onSet: (k: number, s: Partial<LogSet>) => void; onCheck: (k: number) => void; onAddSet: () => void; onRemove: () => void;
}) {
  const { ex, prev } = props;
  const [notesOpen, setNotesOpen] = useState<number | null>(null);
  const prevWork = prev?.sets.filter((s) => s.done && !s.warmup) ?? [];
  let n = 0;
  return (
    <section className="card gap-3">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{ex.name}</h2>
          <p className="text-sm text-muted">
            Objectif {ex.target ? `${ex.target.sets} × ${ex.target.reps}${ex.target.load != null ? ` · ${kg(ex.target.load)}` : ""}` : "libre"}
            {prevWork.length > 0 && <> · Dernière fois : {prevWork.map((s) => `${s.reps}×${kg(s.load)}`).join(", ")}</>}
          </p>
          {props.cues && <p className="mt-1 text-xs text-muted">{props.cues}</p>}
        </div>
        <button className="btn-ghost btn-sm" onClick={props.onRemove} aria-label={`Retirer ${ex.name} de la séance`}>−</button>
      </header>
      <ol className="flex flex-col gap-2">
        {ex.sets.map((s, k) => {
          const label = s.warmup ? "Chauffe" : `Série ${++n}`;
          return (
            <li key={k} className={`flex flex-col gap-2 rounded-lg p-2 ${s.done ? "bg-[color-mix(in_oklab,var(--accent)_10%,transparent)]" : "bg-panel-2/60"}`}>
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className={`w-14 shrink-0 text-sm ${s.warmup ? "text-muted" : "font-medium"}`}>{label}</span>
                <label className="flex items-center gap-1 text-xs sm:text-sm">
                  <NumField className="input w-16 px-1 py-1 text-center sm:w-20" decimal value={s.load} label={`${label} : charge en kg`}
                    onCommit={(v) => props.onSet(k, { load: v })} />
                  <span className="text-muted">kg</span>
                </label>
                <label className="flex items-center gap-1 text-xs sm:text-sm">
                  <NumField className="input w-12 px-1 py-1 text-center sm:w-16" value={s.reps} label={`${label} : répétitions`}
                    onCommit={(v) => props.onSet(k, { reps: v })} />
                  <span className="text-muted">reps</span>
                </label>
                <button
                  className={`ml-auto grid h-10 w-10 shrink-0 place-items-center rounded-full border text-lg ${s.done ? "border-transparent bg-[var(--accent)] text-ink" : "border-line"}`}
                  onClick={() => props.onCheck(k)}
                  aria-pressed={s.done}
                  aria-label={`${label} faite`}
                >
                  ✓
                </button>
              </div>
              {!s.warmup && s.done && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {FEELINGS.map((f) => (
                    <button key={f} className={`chip ${s.feeling === f ? "chip-on" : ""}`} aria-pressed={s.feeling === f} onClick={() => props.onSet(k, { feeling: s.feeling === f ? undefined : f })}>
                      {FEELING_LABEL[f]}
                    </button>
                  ))}
                  <select className="rounded-md border border-line bg-panel px-1.5 py-1 text-xs" value={s.rpe ?? ""} aria-label={`${label} : RPE (facultatif)`}
                    onChange={(e) => props.onSet(k, { rpe: e.target.value ? Number(e.target.value) : undefined })}>
                    <option value="">RPE</option>
                    {[6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                  <button className="btn-ghost btn-sm" onClick={() => setNotesOpen(notesOpen === k ? null : k)}>{s.note ? "Note ✎" : "+ Note"}</button>
                </div>
              )}
              {notesOpen === k && (
                <input className="input py-1 text-sm" autoFocus value={s.note ?? ""} placeholder="Ex. douleur épaule, tempo lent" aria-label={`${label} : note`}
                  onChange={(e) => props.onSet(k, { note: e.target.value || undefined })} />
              )}
            </li>
          );
        })}
      </ol>
      <button className="btn-ghost btn-sm self-start" onClick={props.onAddSet}>+ Série</button>
    </section>
  );
}

/** Écran de fin : charges conseillées pour la prochaine fois, alerte deload, export texte du retour. */
export function Retour({ log, onClose }: { log: R<Log>; onClose: () => void }) {
  const logs = useLogs(30);
  const [applied, setApplied] = useState(false);
  const [copied, setCopied] = useState(false);
  const advice = log.exercises.map((ex) => ({ ex, ...nextLoad(ex) }));
  const [deload, setDeload] = useState<ReturnType<typeof deloadAdvice> | null>(null);

  useEffect(() => {
    if (!logs) return;
    void (async () => {
      const prog = log.programId ? await getVivant<Program>(T.programs, log.programId) : undefined;
      setDeload(deloadAdvice(logs, todayKey(), prog?.startedOn));
    })();
  }, [logs, log.programId]);

  async function apply() {
    if (!log.sessionId) return;
    const s = await getVivant<Session>(T.sessions, log.sessionId);
    if (!s) return;
    await setExercises(s, s.exercises.map((e) => {
      const a = advice.find((x) => x.ex.planId === e.id);
      return a?.load != null ? { ...e, load: a.load } : e;
    }));
    setApplied(true);
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Retour de séance · {log.name}</h2>
        <button className="btn" onClick={onClose}>Fermer</button>
      </header>
      {deload && deload.level !== "ok" && (
        <div role="alert" className="rounded-xl border border-amber/60 bg-amber/10 p-4 text-sm">
          <p className="font-medium text-amber">{deload.message}</p>
          <ul className="mt-1 list-disc pl-5 text-muted">{deload.signals.map((s) => <li key={s}>{s}</li>)}</ul>
        </div>
      )}
      <ul className="flex flex-col gap-2">
        {advice.map(({ ex, load, reason }, i) => (
          <li key={i} className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg bg-panel-2/60 px-3 py-2">
            <span className="font-medium">{ex.name}</span>
            <span className="text-sm text-muted">{reason} {load != null && <strong className="text-text">Prochaine fois : {kg(load)}</strong>}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        {log.sessionId && <button className="btn-accent" onClick={apply} disabled={applied}>{applied ? "Charges mises à jour" : "Appliquer au programme"}</button>}
        <button className="btn" onClick={async () => { await navigator.clipboard.writeText(exportLog(log)); setCopied(true); }}>
          {copied ? "Retour copié" : "Copier le retour (texte)"}
        </button>
      </div>
      <pre className="whitespace-pre-wrap rounded-lg bg-panel-2/60 p-3 text-sm text-muted">{exportLog(log)}</pre>
    </div>
  );
}

