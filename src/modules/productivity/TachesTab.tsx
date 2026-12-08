import { useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { alive, db, patch, remove, save, table } from "../../core/db";
import { todayKey } from "../../core/platform";
import type { Todo } from "./types";
import { ouvrirFocus } from "./focusEvent";
import { addDays, libelleRepetition, PRIORITES, prochaine, trier, type Priorite, type Repetition } from "./taches";

/**
 * Coche ou décoche une tâche. Une tâche récurrente cochée crée sa prochaine occurrence, une seule fois
 * (`spawned`), même si on la décoche puis la recoche.
 */
export const basculer = (t: Todo & { id: string }) =>
  db.transaction("rw", "todos", async () => {
    const cur = await table<Todo>("todos").get(t.id);
    if (!cur || cur.deleted) return;
    const done = cur.done ? 0 : 1;
    await patch<Todo>("todos", t.id, { done, doneAt: done ? Date.now() : undefined });
    if (done && cur.repeat && !cur.spawned) {
      await save<Todo>("todos", { text: cur.text, done: 0, day: prochaine(cur.day, cur.repeat, todayKey()), order: Date.now(), priority: cur.priority, repeat: cur.repeat });
      await patch<Todo>("todos", t.id, { spawned: 1 });
    }
  });

export const useTodos = () => useLiveQuery(() => alive<Todo>("todos").sortBy("order"), []);

export function Priorite({ p }: { p?: Priorite }) {
  const x = PRIORITES.find((y) => y.id === p);
  if (!x) return null;
  return <span className="badge shrink-0" style={{ color: x.color, borderColor: x.color }} title={`Priorité ${x.label.toLowerCase()}`}>{x.label}</span>;
}

/** Ligne de tâche commune à la tuile et à la page. */
export function LigneTache({ t, onEdit }: { t: Todo & { id: string }; onEdit?: () => void }) {
  return (
    <li className="group/item flex items-center gap-3 rounded-lg px-1.5 py-1.5 hover:bg-panel-2">
      <input type="checkbox" checked={!!t.done} onChange={() => basculer(t)} className="h-4 w-4 shrink-0 accent-[var(--accent)]" aria-label={`Fait : ${t.text}`} />
      <span className={`min-w-0 flex-1 text-sm ${t.done ? "text-muted line-through" : ""}`}>
        {onEdit ? <button className="text-left hover:underline" onClick={onEdit}>{t.text}</button> : t.text}
        {t.repeat && <span className="ml-2 text-xs text-muted" title={libelleRepetition(t.repeat)}>↻ {libelleRepetition(t.repeat)}</span>}
      </span>
      <Priorite p={t.priority} />
      <button onClick={() => remove("todos", t.id)} aria-label={`Supprimer « ${t.text} »`}
        className="grid h-6 w-6 shrink-0 place-items-center rounded text-base text-muted opacity-0 transition [@media(hover:none)]:opacity-100 group-hover/item:opacity-100 focus:opacity-100 hover:text-coral">×</button>
    </li>
  );
}

const JOURS = [1, 2, 3, 4, 5, 6, 0].map((n) => ({ n, l: ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"][n] }));
type RepId = "" | Repetition["every"];

function Formulaire({ t, onDone }: { t?: Todo & { id: string }; onDone: () => void }) {
  const today = todayKey();
  const [text, setText] = useState(t?.text ?? "");
  const [day, setDay] = useState(t?.day ?? today);
  const [priority, setPriority] = useState<Priorite | 0>(t?.priority ?? 0);
  const [rep, setRep] = useState<RepId>(t?.repeat?.every ?? "");
  const [days, setDays] = useState<number[]>(t?.repeat?.every === "week" ? t.repeat.days : []);
  const [n, setN] = useState(t?.repeat?.every === "ndays" ? t.repeat.n : 2);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim() || !day) return;
    const repeat: Repetition | undefined = !rep ? undefined : rep === "week" ? { every: "week", days } : rep === "ndays" ? { every: "ndays", n: Math.max(1, n || 1) } : { every: rep };
    const fields = { text: text.trim(), day, priority: priority || undefined, repeat };
    if (t) await patch<Todo>("todos", t.id, fields);
    else await save<Todo>("todos", { ...fields, done: 0, order: Date.now() });
    onDone();
  }

  return (
    <form onSubmit={submit} className="panel flex flex-col gap-3 p-4" aria-label={t ? "Modifier la tâche" : "Nouvelle tâche"}>
      <label className="label">Tâche<input className="input" value={text} onChange={(e) => setText(e.target.value)} required autoFocus /></label>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="label">Jour<input type="date" className="input" value={day} onChange={(e) => setDay(e.target.value)} required /></label>
        <label className="label">Priorité
          <select className="input" value={priority} onChange={(e) => setPriority(Number(e.target.value) as Priorite | 0)}>
            <option value={0}>Aucune</option>
            {PRIORITES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>
        <label className="label">Répéter
          <select className="input" value={rep} onChange={(e) => setRep(e.target.value as RepId)}>
            <option value="">Jamais</option>
            <option value="day">Chaque jour</option>
            <option value="weekdays">Jours de semaine (lun. à ven.)</option>
            <option value="week">Certains jours de la semaine</option>
            <option value="ndays">Tous les N jours</option>
            <option value="month">Chaque mois</option>
            <option value="year">Chaque année</option>
          </select>
        </label>
      </div>
      {rep === "week" && (
        <fieldset className="flex flex-wrap gap-1.5">
          <legend className="label mb-1">Jours (aucun = même jour chaque semaine)</legend>
          {JOURS.map(({ n: j, l }) => (
            <label key={j} className={`chip cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--accent)] ${days.includes(j) ? "chip-on" : ""}`}>
              <input type="checkbox" className="sr-only" checked={days.includes(j)} onChange={(e) => { const on = e.target.checked; setDays((x) => (on ? [...x, j] : x.filter((y) => y !== j))); }} />{l}
            </label>
          ))}
        </fieldset>
      )}
      {rep === "ndays" && <label className="label w-40">Tous les … jours<input type="number" min={1} className="input" value={n} onChange={(e) => setN(Number(e.target.value))} /></label>}
      <div className="flex gap-2">
        <button className="btn btn-accent">{t ? "Enregistrer" : "Ajouter"}</button>
        <button type="button" className="btn-ghost" onClick={onDone}>Annuler</button>
      </div>
    </form>
  );
}

const VUES = [
  { id: "jour", label: "Aujourd'hui" },
  { id: "semaine", label: "7 prochains jours" },
  { id: "retard", label: "En retard" },
  { id: "toutes", label: "Toutes" },
] as const;

/** Onglet Tâches : vues, priorités, récurrence, édition. */
export function TachesTab() {
  const today = todayKey();
  const all = useTodos();
  const [vue, setVue] = useState<(typeof VUES)[number]["id"]>("jour");
  const [prio, setPrio] = useState<Priorite | 0>(0);
  const [edit, setEdit] = useState<(Todo & { id: string }) | "new" | null>(null);

  const fin = addDays(today, 6);
  const liste = trier((all ?? []).filter((t) =>
    (vue === "jour" ? t.day === today : vue === "semaine" ? t.day >= today && t.day <= fin : vue === "retard" ? t.day < today && !t.done : true) &&
    (!prio || t.priority === prio)));
  const parJour = new Map<string, typeof liste>();
  for (const t of liste) parJour.set(t.day, [...(parJour.get(t.day) ?? []), t]);
  const jours = [...parJour.keys()].sort();
  const retard = (all ?? []).filter((t) => t.day < today && !t.done);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="tabs" role="group" aria-label="Vue">
          {VUES.map((v) => <button key={v.id} aria-pressed={vue === v.id} className={`tab ${vue === v.id ? "tab-on" : ""}`} onClick={() => setVue(v.id)}>{v.label}{v.id === "retard" && retard.length ? ` (${retard.length})` : ""}</button>)}
        </div>
        <label className="label flex-row items-center gap-2">Priorité
          <select className="input w-auto" value={prio} onChange={(e) => setPrio(Number(e.target.value) as Priorite | 0)}>
            <option value={0}>Toutes</option>
            {PRIORITES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>
        <button className="btn ml-auto" onClick={() => ouvrirFocus()}>Mode focus</button>
        <button className="btn btn-accent" onClick={() => setEdit("new")}>+ Tâche</button>
      </div>
      {edit && <Formulaire key={edit === "new" ? "new" : edit.id} t={edit === "new" ? undefined : edit} onDone={() => setEdit(null)} />}
      {vue === "retard" && retard.length > 0 && (
        <button className="btn self-start" onClick={() => Promise.all(retard.map((t) => patch<Todo>("todos", t.id, { day: today })))}>Tout reporter à aujourd'hui</button>
      )}
      {jours.map((j) => (
        <section key={j} aria-label={j}>
          {vue !== "jour" && <h3 className="mb-1 text-sm font-semibold capitalize text-muted">{j === today ? "Aujourd'hui" : new Date(`${j}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}</h3>}
          <ul className="flex flex-col gap-0.5">{parJour.get(j)!.map((t) => <LigneTache key={t.id} t={t} onEdit={() => setEdit(t)} />)}</ul>
        </section>
      ))}
      {all && !liste.length && <p className="text-sm text-muted">{vue === "retard" ? "Rien en retard." : "Aucune tâche ici. Ajoute-en une avec « + Tâche »."}</p>}
    </div>
  );
}
