import { useState } from "react";
import type { Application } from "../types";
import { linkedinSearch, prepareKit } from "../cv";
import { ExtLink } from "./ui";

function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn-ghost btn-sm"
      onClick={async () => { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }}>
      {done ? "Copié ✓" : "Copier"}
    </button>
  );
}

function Block({ title, text }: { title: string; text: string }) {
  if (!text.trim()) return null;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2"><p className="font-medium">{title}</p><Copy text={text} /></div>
      <p className="whitespace-pre-wrap rounded-lg bg-panel-2/70 p-3 leading-relaxed">{text}</p>
    </div>
  );
}

/** Message court, réponses aux questions de l'annonce, lettre de motivation, personnes à contacter. */
export function KitPanel({ app }: { app: Application }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const k = app.kit;

  async function run() {
    setBusy(true); setError(null);
    try { await prepareKit(app); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  }

  return (
    <section className="panel" aria-label="Message, lettre et contacts">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-semibold">Message, lettre et contacts</h3>
        <button type="button" className={k ? "btn" : "btn-accent"} disabled={busy} onClick={run}>
          {busy ? "Préparation… (≈ 30 s)" : k ? "Refaire" : "Préparer"}
        </button>
      </div>
      {error && <p className="text-coral">{error}</p>}
      {k && (
        <>
          <Block title="Message court (formulaire, LinkedIn, e-mail)" text={k.message_court} />
          <details className="more">
          <summary>Voir plus : lettre, questions de l'annonce, contacts</summary>
          <div className="mt-3 space-y-3">
          {k.resume_entreprise && <p className="text-muted">{[k.secteur, k.lieu].filter(Boolean).join(", ")}{k.secteur || k.lieu ? " : " : ""}{k.resume_entreprise}</p>}
          <Block title="Lettre de motivation" text={k.lettre_motivation} />
          {k.questions.map((q) => <Block key={q.question} title={`Question de l'annonce : ${q.question}`} text={q.reponse} />)}
          {k.contacts.length > 0 && (
            <div className="space-y-1">
              <p className="font-medium">Personnes à contacter</p>
              <ul className="space-y-1">
                {k.contacts.map((c, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-text">{c.nom || c.role}</span>
                    {c.nom && <span className="text-muted">{c.role}</span>}
                    {c.email && <a className="text-[var(--accent)]" href={`mailto:${c.email}`}>{c.email}</a>}
                    <ExtLink href={linkedinSearch(c.recherche || `${c.role} ${k.entreprise}`)} className="ml-auto text-[var(--accent)]">Chercher sur LinkedIn ↗</ExtLink>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {k.conseils.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-4 text-muted">{k.conseils.map((c) => <li key={c}>{c}</li>)}</ul>
          )}
          </div>
          </details>
        </>
      )}
    </section>
  );
}
