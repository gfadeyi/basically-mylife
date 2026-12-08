import { useState } from "react";
import type { Application } from "../types";
import { applyCvResponse, cvPreview, cvPromptFor, cvText, isGeminiUnavailable, prepareCvFor, savePromptFile } from "../cv";
import { PROFILES } from "../profiles";
import { useModeleCv } from "../data";
import { isDesktop } from "../../../core/platform";
import { ExtLink } from "./ui";

const SAVE_KEY = "cv-prompts-save";

/** Bloc CV d'une candidature : aperçu des modifications, puis texte adapté à coller dans une copie du CV modèle Canva. */
export function CvPanel({ app }: { app: Application }) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const modele = useModeleCv();
  const preview = cvPreview(app);
  const text = cvText(app, modele);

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

  const unavailable = !!error && isGeminiUnavailable(error);

  return (
    <section className="panel" aria-label="CV adapté">
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="text-base font-semibold">CV adapté</h3>
        <span className="text-xs text-muted">angle {PROFILES[app.profile].label}</span>
      </header>
      {app.cv_status === "cree" && app.cv_url && <ExtLink href={app.cv_url} className="btn">Ouvrir le CV adapté sur Canva ↗</ExtLink>}
      {preview && text ? (
        <>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-accent" onClick={copy}>{copied ? "Copié ✓" : "Copier tout le CV"}</button>
            {modele?.designId && <ExtLink href={`https://www.canva.com/design/${modele.designId}/edit`} className="btn">Ouvrir le CV modèle ↗</ExtLink>}
            <button type="button" className="btn-ghost" disabled={busy} onClick={plan}>{busy ? "Adaptation…" : "Refaire l'aperçu"}</button>
          </div>
          <p className="text-muted">Dans Canva : Fichier → Faire une copie, puis colle dans la copie. Garde les lignes « [+ À ajouter si vrai] » seulement si c'est vrai.</p>
          <pre className="max-h-64 select-all overflow-auto whitespace-pre-wrap rounded-lg bg-panel-2/70 p-3 font-sans text-sm leading-relaxed">{text}</pre>
          <details className="more">
            <summary>Voir plus : analyse de l'offre et modifications</summary>
            <Apercu text={preview} />
          </details>
        </>
      ) : (
        <button type="button" className="btn-accent" disabled={busy} onClick={plan}>
          {busy ? "Adaptation du CV… (≈ 30 s)" : app.kind === "spontanee" ? "Adapter mon CV à cette entreprise" : "Générer mon CV adapté à cette offre"}
        </button>
      )}
      {!!app.cv_plan && !!modele && !text && <p className="text-sm text-muted" role="note">Cet aperçu a été fait avec une autre version de ton CV modèle : refais-le pour obtenir le texte à copier.</p>}
      {modele === null && <p className="text-sm text-muted">Pas encore de CV modèle : <a className="underline" href="#/career/moncv">renseigne-le dans Mon CV</a> (ou importe ton fichier).</p>}
      {error && <p className="text-coral" role="alert">{error}</p>}
      {modele !== undefined && (!text || unavailable) && <ManualMode key={String(unavailable)} app={app} open={unavailable} onDone={() => setError(null)} />}
    </section>
  );
}

/** Gras **…** dans une ligne de l'aperçu. */
const inline = (line: string) => line.split(/\*\*(.+?)\*\*/).map((part, i) => (i % 2 ? <strong key={i} className="font-semibold">{part}</strong> : part));

/** Affiche l'aperçu (Markdown simple produit par apercu()) sans balises visibles. */
function Apercu({ text }: { text: string }) {
  return (
    <div className="mt-3 space-y-1.5 text-sm leading-relaxed">
      {text.split("\n").map((l, i) => {
        if (!l.trim() || l.startsWith("# ")) return null; // le titre répète l'entreprise et le poste
        if (l.startsWith("## ")) return <h4 key={i} className="pt-2 font-semibold">{l.slice(3)}</h4>;
        if (l.startsWith("> ")) return <p key={i} className="border-l-2 border-[var(--accent)] pl-3 text-muted">{l.slice(2)}</p>;
        if (l.startsWith("- ")) return <p key={i} className="pl-3 text-muted">{inline(l.slice(2))}</p>;
        return <p key={i}>{inline(l)}</p>;
      })}
    </div>
  );
}

/** Mode secours sans API : prompt à coller dans une IA du navigateur, puis réponse JSON collée ici. */
function ManualMode({ app, open, onDone }: { app: Application; open: boolean; onDone: () => void }) {
  const [reponse, setReponse] = useState("");
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [save, setSave] = useState(() => localStorage.getItem(SAVE_KEY) === "1");
  const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

  const copyPrompt = async () => {
    setError(null); setInfo(null);
    try {
      const prompt = await cvPromptFor(app);
      await navigator.clipboard.writeText(prompt);
      let saved: string | null = null;
      if (save) saved = await savePromptFile(app, prompt).catch((e) => { setError(`Prompt copié, mais pas enregistré : ${msg(e)}`); return null; });
      setInfo(`Prompt copié : colle-le dans l'IA de ton navigateur, puis colle sa réponse ci-dessous.${saved ? ` Enregistré dans ${saved}` : ""}`);
    } catch (e) { setError(msg(e)); }
  };
  const apply = async () => {
    setError(null);
    try { await applyCvResponse(app, reponse); setReponse(""); setInfo(null); onDone(); }
    catch (e) { setError(msg(e)); }
  };
  const toggleSave = (v: boolean) => { setSave(v); localStorage.setItem(SAVE_KEY, v ? "1" : "0"); };

  return (
    <details className="more border-t border-line pt-3" open={open}>
      <summary>Sans API : passer par une IA dans ton navigateur</summary>
      <div className="mt-3 space-y-3">
        <p className="text-muted">Utile si Gemini est en quota ou surchargé : copie le prompt, colle-le dans l'IA de ton choix, puis colle sa réponse ici.</p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn" onClick={copyPrompt}>Copier le prompt (IA dans le navigateur)</button>
          {isDesktop && (
            <label className="flex items-center gap-2 text-muted">
              <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={save} onChange={(e) => toggleSave(e.target.checked)} />
              Enregistrer aussi le prompt en .md (Documents\Basically myLife\cv-prompts)
            </label>
          )}
        </div>
        {info && <p className="text-muted" role="status">{info}</p>}
        <label className="block space-y-1.5">
          <span className="label">Coller la réponse de l'IA</span>
          <textarea
            className="input h-28 font-mono text-xs"
            value={reponse}
            onChange={(e) => setReponse(e.target.value)}
            placeholder='{"categorie": "...", ...}'
          />
        </label>
        <button type="button" className="btn-accent" disabled={!reponse.trim()} onClick={apply}>Valider la réponse</button>
        {error && <p className="text-coral" role="alert">{error}</p>}
      </div>
    </details>
  );
}
