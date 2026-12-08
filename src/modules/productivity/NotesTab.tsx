import { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { alive, patch, remove, save } from "../../core/db";
import { Markdown } from "../../components/Markdown";
import type { Note } from "./types";

export const titreDe = (s: string) => s.split("\n")[0].replace(/^#+\s*/, "").trim().slice(0, 60) || "Sans titre";

/** Notes en Markdown, rangées en dossiers, avec aperçu et recherche. Sauvegarde automatique. */
export function NotesTab() {
  const notes = useLiveQuery(() => alive<Note>("notes").reverse().sortBy("updatedAt"), []);
  const [dossier, setDossier] = useState<string | null>(null); // null = toutes
  const [q, setQ] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [apercu, setApercu] = useState(false);

  // chaque niveau d'un chemin est un dossier : « Cours/BDD » donne « Cours » et « Cours/BDD »
  const dossiers = [...new Set((notes ?? []).flatMap((n) => (n.folder ?? "").split("/").map((_, i, a) => a.slice(0, i + 1).join("/"))).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
  const qn = q.trim().toLowerCase();
  const visibles = (notes ?? [])
    .filter((n) => dossier === null || (n.folder ?? "") === dossier || (n.folder ?? "").startsWith(`${dossier}/`))
    .filter((n) => !qn || `${n.title}\n${n.content}`.toLowerCase().includes(qn))
    .sort((a, b) => (b.pinned ?? 0) - (a.pinned ?? 0));
  const active = visibles.find((n) => n.id === activeId) ?? visibles[0];

  async function creer() {
    const n = await save<Note>("notes", { title: "Nouvelle note", content: "", folder: dossier ?? undefined });
    setActiveId(n.id);
    setApercu(false);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[13rem_16rem_1fr]">
      <nav aria-label="Dossiers" className="flex flex-col gap-1">
        <button className={`rounded-lg px-2.5 py-1.5 text-left text-sm ${dossier === null ? "bg-panel-2 text-text" : "text-muted hover:text-text"}`} aria-pressed={dossier === null} onClick={() => setDossier(null)}>Toutes les notes ({notes?.length ?? 0})</button>
        <button className={`rounded-lg px-2.5 py-1.5 text-left text-sm ${dossier === "" ? "bg-panel-2 text-text" : "text-muted hover:text-text"}`} aria-pressed={dossier === ""} onClick={() => setDossier("")}>Sans dossier</button>
        {dossiers.map((f) => (
          <button key={f} aria-pressed={dossier === f} onClick={() => setDossier(f)} style={{ paddingLeft: `${0.625 + (f.split("/").length - 1) * 0.75}rem` }}
            className={`truncate rounded-lg px-2.5 py-1.5 text-left text-sm ${dossier === f ? "bg-panel-2 text-text" : "text-muted hover:text-text"}`}>📁 {f.split("/").pop()}</button>
        ))}
      </nav>
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex gap-2">
          <input className="input" type="search" placeholder="Rechercher" aria-label="Rechercher dans les notes" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn shrink-0" onClick={creer}>+ Note</button>
        </div>
        <ul className="flex max-h-[60vh] flex-col gap-1 overflow-y-auto" aria-label="Notes">
          {visibles.map((n) => (
            <li key={n.id}>
              <button onClick={() => setActiveId(n.id)} aria-current={n.id === active?.id}
                className={`w-full rounded-lg px-2.5 py-2 text-left text-sm ${n.id === active?.id ? "bg-panel-2 text-text" : "text-muted hover:text-text"}`}>
                <span className="block truncate font-medium">{n.pinned ? "📌 " : ""}{n.title}</span>
                <span className="block truncate text-xs text-muted">{n.folder || "Sans dossier"} · {new Date(n.updatedAt).toLocaleDateString("fr-FR")}</span>
              </button>
            </li>
          ))}
          {notes && !visibles.length && <li className="px-2.5 text-sm text-muted">{q ? "Aucune note ne contient ce texte." : "Aucune note ici. Crée la première avec « + Note »."}</li>}
        </ul>
      </div>
      {active ? <Editeur key={active.id} note={active} apercu={apercu} setApercu={setApercu} dossiers={dossiers} /> : <p className="text-sm text-muted">Sélectionne ou crée une note.</p>}
    </div>
  );
}

function Editeur({ note, apercu, setApercu, dossiers }: { note: Note & { id: string }; apercu: boolean; setApercu: (b: boolean) => void; dossiers: string[] }) {
  const [draft, setDraft] = useState(note.content);
  const pending = useRef<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  // sauvegarde différée ; forcée en quittant la note ou la page, pour ne rien perdre
  const flush = () => {
    window.clearTimeout(timer.current);
    if (pending.current == null) return;
    const v = pending.current;
    pending.current = null;
    void patch<Note>("notes", note.id, { content: v, title: titreDe(v) });
  };
  // modification reçue d'un autre appareil : affichée si rien n'est en attente d'enregistrement ici
  useEffect(() => {
    if (pending.current == null) setDraft(note.content);
  }, [note.content]);
  useEffect(() => {
    window.addEventListener("pagehide", flush);
    return () => { window.removeEventListener("pagehide", flush); flush(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function onChange(v: string) {
    setDraft(v);
    pending.current = v;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 600);
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <label className="label flex-1 flex-row items-center gap-2">Dossier
          <input className="input" list="dossiers-notes" defaultValue={note.folder ?? ""} placeholder="ex. Cours/Maths"
            onBlur={(e) => { const f = e.target.value.trim().replace(/\/+$/, "") || undefined; if (f !== note.folder) void patch<Note>("notes", note.id, { folder: f }); }} />
        </label>
        <datalist id="dossiers-notes">{dossiers.map((f) => <option key={f} value={f} />)}</datalist>
        <div className="tabs" role="group" aria-label="Mode">
          <button className={`tab ${!apercu ? "tab-on" : ""}`} aria-pressed={!apercu} onClick={() => setApercu(false)}>Écrire</button>
          <button className={`tab ${apercu ? "tab-on" : ""}`} aria-pressed={apercu} onClick={() => { flush(); setApercu(true); }}>Aperçu</button>
        </div>
      </div>
      {apercu
        ? <div className="panel min-h-72 p-4"><Markdown text={draft} /></div>
        : <textarea aria-label="Contenu de la note" className="input min-h-72 flex-1 resize-y font-mono text-sm leading-relaxed" value={draft} onChange={(e) => onChange(e.target.value)}
            placeholder={"# Titre\n\nMarkdown : **gras**, *italique*, - listes, `code`, [lien](https://…)"} />}
      <div className="flex gap-2 self-end">
        <button className="btn-ghost btn-sm" onClick={() => patch<Note>("notes", note.id, { pinned: note.pinned ? 0 : 1 })}>{note.pinned ? "Désépingler" : "Épingler"}</button>
        <button className="btn-ghost btn-sm hover:text-coral" onClick={() => { pending.current = null; void remove("notes", note.id); }}>Supprimer la note</button>
      </div>
    </div>
  );
}
