import { useState } from "react";
import type { Application } from "../types";
import { createCanvaCv, cvPreview, downloadCvPdf, prepareCvFor } from "../cv";
import { PROFILES } from "../profiles";
import { ExtLink } from "./ui";

/** Bloc CV d'une candidature : aperçu des modifications, puis création de la copie Canva après validation. */
export function CvPanel({ app }: { app: Application }) {
  const [busy, setBusy] = useState<null | "plan" | "canva" | "pdf">(null);
  const [error, setError] = useState<string | null>(null);
  const preview = cvPreview(app);

  const act = (kind: "plan" | "canva" | "pdf") => async () => {
    setBusy(kind); setError(null);
    try { await (kind === "plan" ? prepareCvFor(app) : kind === "canva" ? createCanvaCv(app) : downloadCvPdf(app)); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(null); }
  };

  return (
    <div className="space-y-2 rounded-xl border border-line bg-ink/40 p-3 text-xs">
      <p className="font-medium text-text">CV <span className="font-normal text-muted">· angle {PROFILES[app.profile].cv.libelle}</span></p>
      {app.cv_status === "cree" && app.cv_url ? (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-accent" disabled={!!busy} onClick={act("pdf")}>
            {busy === "pdf" ? "Export PDF…" : "Télécharger le CV (PDF)"}
          </button>
          <ExtLink href={app.cv_url} className="btn">Modifier sur Canva ↗</ExtLink>
        </div>
      ) : preview ? (
        <>
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-black/20 p-2 font-sans text-[11px] leading-relaxed text-text">{preview}</pre>
          <p className="text-muted">Relis l'aperçu : le CV modèle n'est jamais modifié, une copie est créée dans ton Canva.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-accent" disabled={!!busy} onClick={act("canva")}>
              {busy === "canva" ? "Création dans Canva… (1 à 2 min)" : "Valider et créer le CV dans Canva"}
            </button>
            <button type="button" className="btn" disabled={!!busy} onClick={act("plan")}>{busy === "plan" ? "Adaptation…" : "Refaire l'aperçu"}</button>
          </div>
        </>
      ) : (
        <button type="button" className="btn-accent" disabled={!!busy} onClick={act("plan")}>
          {busy === "plan" ? "Adaptation du CV… (≈ 30 s)" : app.kind === "spontanee" ? "Adapter mon CV à cette entreprise" : "Générer mon CV adapté à cette offre"}
        </button>
      )}
      {error && <p className="text-coral">{error}</p>}
    </div>
  );
}
