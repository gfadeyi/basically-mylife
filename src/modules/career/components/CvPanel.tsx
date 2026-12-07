import { useState } from "react";
import type { Application } from "../types";
import { cvPreview, cvText, prepareCvFor } from "../cv";
import { MASTER_DESIGN_ID } from "../cv-canva/index.ts";
import { PROFILES } from "../profiles";
import { ExtLink } from "./ui";

/** Bloc CV d'une candidature : aperçu des modifications, puis texte adapté à coller dans une copie du CV modèle Canva. */
export function CvPanel({ app }: { app: Application }) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const preview = cvPreview(app);
  const text = cvText(app);

  const plan = async () => {
    setBusy(true); setError(null);
    try { await prepareCvFor(app); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(text ?? ""); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { setError("Copie impossible : sélectionne le texte à la main."); }
  };

  return (
    <div className="space-y-2 rounded-xl border border-line bg-ink/40 p-3 text-xs">
      <p className="font-medium text-text">CV <span className="font-normal text-muted">· angle {PROFILES[app.profile].cv.libelle}</span></p>
      {app.cv_status === "cree" && app.cv_url && <ExtLink href={app.cv_url} className="btn">Ouvrir le CV adapté sur Canva ↗</ExtLink>}
      {preview && text ? (
        <>
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-black/20 p-2 font-sans text-[11px] leading-relaxed text-text">{preview}</pre>
          <p className="font-medium text-text">Texte à coller dans le CV <span className="font-normal text-muted">· CV complet, dans l'ordre du modèle</span></p>
          <pre className="max-h-96 select-all overflow-auto whitespace-pre-wrap rounded-lg bg-black/20 p-2 font-sans text-[11px] leading-relaxed text-text">{text}</pre>
          <p className="text-muted">Les lignes « [+ À ajouter si vrai] » sont des suggestions : garde-les seulement si c'est vrai, et vérifie celles marquées « à vérifier ». Dans Canva : ouvre le CV modèle, Fichier → Faire une copie, puis colle dans la copie. Le modèle reste intact.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-accent" onClick={copy}>{copied ? "Copié ✓" : "Copier tout le CV"}</button>
            <ExtLink href={`https://www.canva.com/design/${MASTER_DESIGN_ID}/edit`} className="btn">Ouvrir le CV modèle ↗</ExtLink>
            <button type="button" className="btn" disabled={busy} onClick={plan}>{busy ? "Adaptation…" : "Refaire l'aperçu"}</button>
          </div>
        </>
      ) : (
        <button type="button" className="btn-accent" disabled={busy} onClick={plan}>
          {busy ? "Adaptation du CV… (≈ 30 s)" : app.kind === "spontanee" ? "Adapter mon CV à cette entreprise" : "Générer mon CV adapté à cette offre"}
        </button>
      )}
      {error && <p className="text-coral" role="alert">{error}</p>}
    </div>
  );
}
