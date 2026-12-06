import { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { alive, patch, remove, save } from "../../core/db";
import type { Note } from "./types";

export function NotesTile() {
  const notes = useLiveQuery(() => alive<Note>("notes").reverse().sortBy("updatedAt"), []);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const timer = useRef<number | undefined>(undefined);

  const active = notes?.find((n) => n.id === activeId) ?? notes?.[0];

  // Charge le contenu quand on change de note (pas à chaque frappe, pour ne pas perdre le curseur).
  useEffect(() => {
    setDraft(active?.content ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id]);

  function onChange(value: string) {
    setDraft(value);
    if (!active) return;
    window.clearTimeout(timer.current);
    const id = active.id;
    timer.current = window.setTimeout(() => {
      const title = value.split("\n")[0].trim().slice(0, 40) || "Sans titre";
      patch<Note>("notes", id, { content: value, title });
    }, 400);
  }

  async function create() {
    const n = await save<Note>("notes", { title: "Nouvelle note", content: "" });
    setActiveId(n.id);
  }

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,10rem)_1fr] gap-3">
      <div className="flex min-h-0 flex-col gap-1 overflow-y-auto">
        <button className="btn-accent mb-1" onClick={create}>+ Note</button>
        {notes?.map((n) => (
          <button
            key={n.id}
            onClick={() => setActiveId(n.id)}
            className={`truncate rounded-md px-2 py-1.5 text-left text-sm transition ${
              n.id === active?.id ? "bg-panel-2 text-text" : "text-muted hover:text-text"
            }`}
          >
            {n.title}
          </button>
        ))}
      </div>
      {active ? (
        <div className="flex min-h-0 flex-col gap-2">
          <textarea
            className="input min-h-0 flex-1 resize-none font-mono leading-relaxed"
            value={draft}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Écris ici… (sauvegarde automatique, la 1re ligne sert de titre)"
          />
          <button className="self-end text-xs text-muted hover:text-coral" onClick={() => remove("notes", active.id)}>
            Supprimer la note
          </button>
        </div>
      ) : (
        <p className="self-center text-sm text-muted">Aucune note. Crée la première.</p>
      )}
    </div>
  );
}
