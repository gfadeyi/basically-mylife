import { useEffect, useRef, useState } from "react";
import { createProgram } from "./data";
import { AI_PROMPT, parseProgram, type DraftProgram } from "./importer";
import { KIND_LABEL, WEEKDAYS } from "./model";
import { TEMPLATES } from "./templates";

const EXAMPLE = `Push (lundi)
Développé couché 4x6 @ 80 kg repos 3 min
A1. Élévations latérales 3x12 à 8 kg
A2. Face pull 3x15

Pull (jeudi)
Tractions 4x8
Rowing barre 3x10 60 kg`;

/** Import d'un programme (texte, tableau, CSV, JSON) ou choix d'un modèle, avec aperçu avant d'enregistrer. */
export function ImportDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<DraftProgram | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => { ref.current?.showModal(); }, []);

  function preview() {
    try {
      setDraft(parseProgram(text));
      setError(null);
    } catch (e) {
      setDraft(null);
      setError((e as Error).message);
    }
  }

  async function onFile(f: File) {
    setText(await f.text());
    setDraft(null);
  }

  async function confirm() {
    if (!draft) return;
    setBusy(true);
    await createProgram(draft);
    setBusy(false);
    onClose();
  }

  return (
    <dialog ref={ref} onClose={onClose} className="panel m-auto bg-panel w-[min(56rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-1.5rem)] overflow-y-auto p-0 text-text backdrop:bg-black/70" aria-labelledby="imp-h">
      <div className="flex flex-col gap-4 p-5">
        <header className="flex items-center justify-between gap-3">
          <h2 id="imp-h" className="text-xl font-semibold">Importer un programme</h2>
          <button className="btn-ghost" onClick={onClose} aria-label="Fermer">✕</button>
        </header>

        {!draft ? (
          <>
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">Partir d'un modèle</h3>
              <div className="flex flex-wrap gap-2">
                {TEMPLATES.map((t) => (
                  <button key={t.name} className="btn" onClick={() => setDraft(t)}>{t.name}</button>
                ))}
              </div>
            </section>

            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">Ou coller le tien</h3>
              <p className="text-sm text-muted">
                Texte libre (« Squat 4x8 @ 80 kg repos 2 min »), tableau copié depuis Excel ou Sheets, CSV ou JSON.
                Le plus fiable : copie la consigne pour ton IA (ChatGPT, Gemini…), colle-lui ton programme, puis colle sa réponse ici.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  className="btn"
                  onClick={async () => {
                    await navigator.clipboard.writeText(AI_PROMPT);
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 2500);
                  }}
                >
                  {copied ? "Consigne copiée" : "Copier le prompt pour mon IA"}
                </button>
                <label className="btn cursor-pointer">
                  Ouvrir un fichier (.csv, .json, .txt)
                  <input type="file" accept=".csv,.tsv,.json,.txt,text/*" className="sr-only" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
                </label>
              </div>
              <textarea
                className="input min-h-56 font-mono text-sm"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={EXAMPLE}
                aria-label="Programme à importer"
              />
              {error && <p role="alert" className="text-sm text-coral">{error}</p>}
              <div><button className="btn-accent" onClick={preview} disabled={!text.trim()}>Voir l'aperçu</button></div>
            </section>
          </>
        ) : (
          <section className="flex flex-col gap-3" aria-label="Aperçu">
            <p className="text-sm text-muted">Vérifie avant d'enregistrer : tu pourras tout modifier ensuite.</p>
            <label className="flex flex-col gap-1">
              <span className="label">Nom du programme</span>
              <input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </label>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {draft.sessions.map((s, i) => (
                <div key={i} className="rounded-xl border border-line p-3">
                  <p className="mb-2 font-medium">{s.name} <span className="text-sm text-muted">· {WEEKDAYS[s.weekday]}</span></p>
                  <ul className="flex flex-col gap-1 text-sm">
                    {s.exercises.map((e, j) => (
                      <li key={j} className="flex justify-between gap-3">
                        <span className="truncate">{e.group ? `${e.group} · ` : ""}{e.name}</span>
                        <span className="shrink-0 text-muted tabular-nums">
                          {e.sets} × {e.reps}{e.load != null ? ` · ${e.load} kg` : ""}{e.kind && e.kind !== "normal" ? ` · ${KIND_LABEL[e.kind]}` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="btn-accent" onClick={confirm} disabled={busy}>Enregistrer et activer</button>
              <button className="btn-ghost" onClick={() => setDraft(null)}>Retour</button>
            </div>
          </section>
        )}
      </div>
    </dialog>
  );
}
