import { useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { alive, patch, save } from "../../core/db";
import { trier } from "./taches";
import { LigneTache } from "./TachesTab";
import { todayKey } from "../../core/platform";
import type { Todo } from "./types";

export function TodoTile() {
  const today = todayKey();
  const all = useLiveQuery(() => alive<Todo>("todos").sortBy("order"), []);
  const [text, setText] = useState("");

  const todays = all?.filter((t) => t.day === today) ?? [];
  const overdue = all?.filter((t) => t.day < today && !t.done) ?? [];
  const doneCount = todays.filter((t) => t.done).length;

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    await save<Todo>("todos", { text: text.trim(), done: 0, day: today, order: Date.now() });
    setText("");
  }

  const carryOver = () => Promise.all(overdue.map((t) => patch<Todo>("todos", t.id, { day: today })));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <p className="text-3xl font-semibold tabular-nums">
          {doneCount}
          <span className="text-muted">/{todays.length}</span>
        </p>
        <p className="text-sm capitalize text-muted">
          {new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}
        </p>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-line">
        <div
          className="h-full bg-[var(--accent)] transition-all"
          style={{ width: `${todays.length ? (doneCount / todays.length) * 100 : 0}%` }}
        />
      </div>

      {overdue.length > 0 && (
        <button onClick={carryOver} className="rounded-lg border border-dashed border-coral/50 px-3 py-2 text-left text-sm text-coral">
          {overdue.length} tâche(s) non faite(s) les jours précédents. Reporter à aujourd'hui
        </button>
      )}

      <ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
        {trier(todays).map((t) => <LigneTache key={t.id} t={t} />)}
        {!todays.length && <li className="text-sm text-muted">Rien de prévu. Ajoute ta première tâche.</li>}
      </ul>
      <a href="#/productivity/taches" className="text-xs text-muted hover:text-text">Priorités, répétitions et semaine : toutes les tâches</a>

      <form onSubmit={add}>
        <input className="input" placeholder="Nouvelle tâche + Entrée" value={text} onChange={(e) => setText(e.target.value)} />
      </form>
    </div>
  );
}
