import { useState, type CSSProperties, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { alive, remove, save } from "../../core/db";
import { todayKey } from "../../core/platform";
import { useCustomExercises, useLogs } from "./data";
import { BodyMap } from "./BodyMap";
import { Bars, LineChart } from "./charts";
import { MUSCLES, T, mondayOf, norm, parseDay, shiftDay } from "./model";
import { e1rmSeries, muscleSets, records, weekStreak } from "./stats";

export interface Goal {
  label: string;
  kind: "e1rm" | "poids" | "seances";
  exercise?: string;
  target: number;
  start?: number; // poids au moment de créer l'objectif
}
interface BodyEntry { day: string; weight?: number }
interface Workout { day: string }

const fmt = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");

/** Progression : carte du corps, volume par muscle, courbes, records, objectifs, série de semaines, régularité. */
export function ProgressionTab() {
  const logs = useLogs();
  const custom = useCustomExercises();
  const days = useLiveQuery(async () => (await alive<Workout>(T.workouts).toArray()).map((w) => w.day), []);
  const body = useLiveQuery(async () => (await alive<BodyEntry>(T.body).toArray()).filter((b) => b.weight).sort((a, b) => a.day.localeCompare(b.day)), []);
  const goals = useLiveQuery(() => alive<Goal>(T.goals).toArray(), []);
  const today = todayKey();
  const monday = mondayOf(today);
  const sets = muscleSets(logs ?? [], monday, shiftDay(monday, 6), custom);
  const recs = records(logs ?? []);
  const names = recs.map((r) => r.name);
  const [ex, setEx] = useState<string>("");
  const shown = ex || names[0] || "";
  const streak = weekStreak(days ?? [], today);
  const lastWeight = body?.at(-1)?.weight;
  const monthCount = (days ?? []).filter((d) => d.slice(0, 7) === today.slice(0, 7)).length;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <section className="flex flex-col gap-3 rounded-xl border border-line p-4">
        <h3 className="font-semibold">Muscles travaillés cette semaine</h3>
        <BodyMap sets={sets} />
      </section>

      <section className="flex flex-col gap-3 rounded-xl border border-line p-4">
        <h3 className="font-semibold">Volume de la semaine par muscle</h3>
        <Bars unit="séries" rows={MUSCLES.map((m) => ({ label: m, value: sets.get(m) ?? 0 })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value)} />
        {sets.size === 0 && <p className="text-sm text-muted">Aucune série cette semaine.</p>}
        <p className="mt-auto text-xs text-muted">Un exercice compte entier pour son muscle principal, à moitié pour les muscles secondaires.</p>
      </section>

      <section className="flex flex-col gap-3 rounded-xl border border-line p-4 lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">1RM estimé · {shown || "—"}</h3>
          {names.length > 0 && (
            <select className="input w-auto" value={shown} onChange={(e) => setEx(e.target.value)} aria-label="Exercice affiché">
              {names.map((n) => <option key={n}>{n}</option>)}
            </select>
          )}
        </div>
        <LineChart points={shown ? e1rmSeries(logs ?? [], shown) : []} unit="kg" label={`1RM estimé, ${shown}`} />
      </section>

      <section className="flex flex-col gap-3 rounded-xl border border-line p-4">
        <h3 className="font-semibold">Records</h3>
        <ul className="flex flex-col gap-1">
          {recs.slice(0, 12).map((r) => (
            <li key={r.name} className="flex items-center justify-between gap-2 text-sm">
              <span className="truncate">{r.name}</span>
              <span className="flex shrink-0 items-center gap-2">
                {r.day >= shiftDay(today, -7) && r.beaten && <span className="badge" style={{ "--tint": "var(--color-amber)" } as CSSProperties}>Nouveau record</span>}
                <span className="tabular-nums">{fmt(r.value)} kg</span>
              </span>
            </li>
          ))}
          {recs.length === 0 && <li className="text-sm text-muted">Tes records apparaîtront après ta première séance.</li>}
        </ul>
      </section>

      <section className="flex flex-col gap-3 rounded-xl border border-line p-4">
        <h3 className="font-semibold">Régularité</h3>
        <p className="flex items-baseline gap-2">
          <span className="text-3xl font-semibold tabular-nums">{streak}</span>
          <span className="text-sm text-muted">semaine(s) d'affilée avec au moins une séance</span>
        </p>
        <Calendar days={new Set(days ?? [])} today={today} />
      </section>

      <section className="flex flex-col gap-3 rounded-xl border border-line p-4 lg:col-span-2">
        <h3 className="font-semibold">Objectifs</h3>
        <ul className="flex flex-col gap-3">
          {goals?.map((g) => {
            const best = g.kind === "e1rm" ? recs.find((r) => norm(r.name) === norm(g.exercise ?? ""))?.value ?? 0 : 0;
            // poids : sans point de départ, on prend la première pesée faite après la création de l'objectif
            const start = g.start ?? body?.find((b) => b.updatedAt >= g.updatedAt - 1)?.weight ?? body?.[0]?.weight;
            const cur = g.kind === "e1rm" ? best : g.kind === "poids" ? lastWeight ?? g.start ?? 0 : monthCount;
            const pct = g.kind === "poids"
              ? start != null && start !== g.target ? ((start - cur) / (start - g.target)) * 100 : cur === g.target ? 100 : 0
              : (cur / g.target) * 100;
            const p = Math.max(0, Math.min(100, pct));
            return (
              <li key={g.id} className="flex flex-col gap-1">
                <p className="flex items-baseline justify-between gap-2 text-sm">
                  <span>{g.label}</span>
                  <span className="flex items-center gap-2 tabular-nums text-muted">
                    {fmt(cur)} / {fmt(g.target)} {g.kind === "seances" ? "séances ce mois" : "kg"}
                    <button className="btn-ghost btn-sm" onClick={() => remove(T.goals, g.id)} aria-label={`Supprimer l'objectif ${g.label}`}>×</button>
                  </span>
                </p>
                <div className="h-2.5 overflow-hidden rounded-full bg-panel-2" role="progressbar" aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100} aria-label={g.label}>
                  <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${p}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
        <GoalForm names={names} weight={lastWeight} />
      </section>
    </div>
  );
}

function Calendar({ days, today }: { days: Set<string>; today: string }) {
  const start = shiftDay(mondayOf(today), -7 * 15);
  const weeks = Array.from({ length: 16 }, (_, w) => Array.from({ length: 7 }, (_, d) => shiftDay(start, w * 7 + d)));
  return (
    <div className="flex flex-col gap-1">
      <div className="grid grid-flow-col grid-cols-[repeat(16,1.125rem)] grid-rows-[repeat(7,1.125rem)] gap-1" role="img" aria-label={`${[...days].filter((d) => d >= start).length} jours d'entraînement sur les 16 dernières semaines`}>
        {weeks.flat().map((d) => (
          <span
            key={d}
            title={`${parseDay(d).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })}${days.has(d) ? " : séance" : ""}`}
            className={`rounded-sm ${d > today ? "opacity-0" : days.has(d) ? "bg-[var(--accent)]" : "bg-panel-2"}`}
          />
        ))}
      </div>
      <p className="text-xs text-muted">16 dernières semaines, une colonne par semaine (lundi en haut).</p>
    </div>
  );
}

function GoalForm({ names, weight }: { names: string[]; weight?: number }) {
  const [kind, setKind] = useState<Goal["kind"]>("e1rm");
  const [exercise, setExercise] = useState("");
  const [target, setTarget] = useState("");
  async function add(e: FormEvent) {
    e.preventDefault();
    const t = Number(target.replace(",", "."));
    if (!t) return;
    const ex = (exercise || names[0] || "").trim();
    if (kind === "e1rm" && !ex) return;
    const label = kind === "e1rm" ? `${ex} à ${fmt(t)} kg` : kind === "poids" ? `Poids de corps : ${fmt(t)} kg` : `${t} séances par mois`;
    await save<Goal>(T.goals, { label, kind, target: t, exercise: kind === "e1rm" ? ex : undefined, start: kind === "poids" ? weight : undefined });
    setTarget("");
  }
  return (
    <form onSubmit={add} className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1">
        <span className="label">Type</span>
        <select className="input" value={kind} onChange={(e) => setKind(e.target.value as Goal["kind"])}>
          <option value="e1rm">1RM sur un exercice</option>
          <option value="poids">Poids de corps</option>
          <option value="seances">Séances par mois</option>
        </select>
      </label>
      {kind === "e1rm" && (
        <label className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="label">Exercice</span>
          <input className="input" list="goal-exos" value={exercise} onChange={(e) => setExercise(e.target.value)} placeholder={names[0] ?? "Développé couché"} />
          <datalist id="goal-exos">{names.map((n) => <option key={n} value={n} />)}</datalist>
        </label>
      )}
      <label className="flex w-28 flex-col gap-1">
        <span className="label">Cible</span>
        <input className="input" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} />
      </label>
      <button className="btn">+ Objectif</button>
    </form>
  );
}
