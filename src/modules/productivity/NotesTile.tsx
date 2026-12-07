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
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 sm:grid-cols-[minmax(0,11rem)_1fr]">
      <div className="flex max-h-40 min-h-0 flex-col gap-1 overflow-y-auto sm:max-h-none">
        <button className="btn mb-1" onClick={create}>+ Nouvelle note</button>
        {notes?.map((n) => (
          <button
            key={n.id}
            onClick={() => setActiveId(n.id)}
            className={`truncate rounded-lg px-2.5 py-1.5 text-left text-sm transition ${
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
            aria-label="Contenu de la note"
            className="input min-h-48 flex-1 resize-none text-base leading-relaxed"
            value={draft}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Écris ici… (sauvegarde automatique, la 1re ligne sert de titre)"
          />
          <button className="btn-ghost btn-sm self-end hover:text-coral" onClick={() => remove("notes", active.id)}>
            Supprimer la note
          </button>
        </div>
      ) : (
        <p className="self-center text-sm text-muted">Aucune note. Crée la première.</p>
      )}
    </div>
  );
}
