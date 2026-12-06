import { useState } from "react";
import type { Application } from "../types";
import { prepareInterview } from "../cv";

/** Préparation d'entretien : pitch, questions probables + réponses (tirées de ton CV), questions à poser, à réviser. */
export function InterviewPanel({ app }: { app: Application }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const e = app.entretien;

  async function run() {
    setBusy(true); setError(null);
    try { await prepareInterview(app); } catch (err) { setError(err instanceof Error ? err.message : String(err)); } finally { setBusy(false); }
  }

  return (
    <div className="space-y-3 rounded-xl border border-line bg-ink/40 p-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium text-text">Préparer l'entretien</p>
        <button type="button" className={e ? "btn" : app.status === "entretien" ? "btn-accent" : "btn"} disabled={busy} onClick={run}>
          {busy ? "Préparation… (≈ 40 s)" : e ? "Refaire" : "Préparer"}
        </button>
      </div>
      {error && <p className="text-coral">{error}</p>}
      {e && (
        <div className="space-y-3">
          <div><p className="mb-1 font-medium text-text">« Présentez-vous »</p><p className="whitespace-pre-wrap rounded-lg bg-black/20 p-2 leading-relaxed">{e.pitch}</p></div>
          <div className="space-y-1.5">
            <p className="font-medium text-text">Questions probables</p>
            {e.questions.map((q) => (
              <details key={q.question} className="rounded-lg bg-black/20 p-2">
                <summary className="cursor-pointer text-text">{q.question}</summary>
                <p className="mt-1 text-muted">{q.pourquoi}</p>
                <p className="mt-1 whitespace-pre-wrap leading-relaxed">{q.reponse}</p>
              </details>
            ))}
          </div>
          {e.questions_a_poser.length > 0 && (
            <div><p className="mb-1 font-medium text-text">À demander au recruteur</p>
              <ul className="list-disc space-y-0.5 pl-4">{e.questions_a_poser.map((q) => <li key={q}>{q}</li>)}</ul></div>
          )}
          {e.a_reviser.length > 0 && (
            <div><p className="mb-1 font-medium text-text">À réviser avant</p>
              <ul className="space-y-0.5">{e.a_reviser.map((r) => <li key={r.sujet}><span className="text-text">{r.sujet}</span> <span className="text-muted">— {r.conseil}</span></li>)}</ul></div>
          )}
        </div>
      )}
    </div>
  );
}
