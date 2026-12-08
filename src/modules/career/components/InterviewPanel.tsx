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
    <section className="panel" aria-label="Préparer l'entretien">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-semibold">Préparer l'entretien</h3>
        <button type="button" className={e ? "btn" : app.status === "entretien" ? "btn-accent" : "btn"} disabled={busy} onClick={run}>
          {busy ? "Préparation… (≈ 40 s)" : e ? "Refaire" : "Préparer"}
        </button>
      </div>
      {error && <p className="text-coral">{error}</p>}
      {e && (
        <div className="space-y-3">
          <div><p className="mb-1 font-medium">« Présentez-vous »</p><p className="whitespace-pre-wrap rounded-lg bg-panel-2/70 p-3 leading-relaxed">{e.pitch}</p></div>
          <details className="more">
          <summary>Voir plus : questions probables, à demander, à réviser</summary>
          <div className="mt-3 space-y-3">
          <div className="space-y-1.5">
            <p className="font-medium">Questions probables</p>
            {e.questions.map((q) => (
              <details key={q.question} className="rounded-lg bg-panel-2/70 p-3">
                <summary>{q.question}</summary>
                <p className="mt-1 text-muted">{q.pourquoi}</p>
                <p className="mt-1 whitespace-pre-wrap leading-relaxed">{q.reponse}</p>
              </details>
            ))}
          </div>
          {e.questions_a_poser.length > 0 && (
            <div><p className="mb-1 font-medium">À demander au recruteur</p>
              <ul className="list-disc space-y-0.5 pl-4">{e.questions_a_poser.map((q) => <li key={q}>{q}</li>)}</ul></div>
          )}
          {e.a_reviser.length > 0 && (
            <div><p className="mb-1 font-medium">À réviser avant</p>
              <ul className="space-y-0.5">{e.a_reviser.map((r) => <li key={r.sujet}><span className="font-medium">{r.sujet}</span> <span className="text-muted">: {r.conseil}</span></li>)}</ul></div>
          )}
          </div>
          </details>
        </div>
      )}
    </section>
  );
}
