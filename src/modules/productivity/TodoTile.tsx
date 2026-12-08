import { useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { alive, patch, remove, save } from "../../core/db";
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
        {todays.map((t) => (
          <li key={t.id} className="group/item flex items-center gap-3 rounded-lg px-1.5 py-1.5 hover:bg-panel-2">
            <input
              type="checkbox"
              checked={!!t.done}
              onChange={() => patch<Todo>("todos", t.id, { done: t.done ? 0 : 1 })}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            <span className={`flex-1 text-sm ${t.done ? "text-muted line-through" : ""}`}>{t.text}</span>
            <button
              onClick={() => remove("todos", t.id)}
              className="grid h-6 w-6 place-items-center rounded text-base text-muted opacity-0 transition [@media(hover:none)]:opacity-100 group-hover/item:opacity-100 focus:opacity-100 hover:text-coral"
              aria-label={`Supprimer « ${t.text} »`}
            >
              ×
            </button>
          </li>
        ))}
        {!todays.length && <li className="text-sm text-muted">Rien de prévu. Ajoute ta première tâche.</li>}
      </ul>

      <form onSubmit={add}>
        <input className="input" placeholder="Nouvelle tâche + Entrée" value={text} onChange={(e) => setText(e.target.value)} />
      </form>
    </div>
  );
}
