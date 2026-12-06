import { useState, type FormEvent } from "react";
import { useApplications } from "../data";
import { importOffer, prepareCv } from "../cv";
import { CvPanel } from "./CvPanel";
import { Input, ProfileBadge, Textarea } from "./ui";

type Step = "idle" | "lecture" | "cv" | "fini";

/** « J'ai trouvé une offre » : coller le lien -> offre classée + candidature + aperçu du CV adapté. */
export function LinkImport() {
  const apps = useApplications();
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [showText, setShowText] = useState(false);
  const [step, setStep] = useState<Step>("idle");
  const [appId, setAppId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const app = apps.find((a) => a.id === appId);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null); setAppId(null); setStep("lecture");
    try {
      const res = await importOffer({ url, text: showText ? text : undefined });
      setAppId(res.app.id);
      if (res.app.cv_plan) { setStep("fini"); return; } // offre déjà importée : on montre l'existant
      setStep("cv");
      await prepareCv(res.app, res.offer, res.detected);
      setStep("fini"); setUrl(""); setText(""); setShowText(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      if (/colle le texte/i.test(msg)) setShowText(true);
      setStep("idle");
    }
  }

  return (
    <div className="space-y-3">
      <form onSubmit={submit} className="space-y-2">
        <div className="flex gap-2">
          <Input type="url" value={url} onChange={(e) => setUrl(e.target.value)} className="flex-1"
            placeholder="https://… lien de l'offre (Indeed, Welcome to the Jungle, LinkedIn, HelloWork…)" />
          <button className="btn-accent" type="submit" disabled={step === "lecture" || step === "cv" || (!url.trim() && !text.trim())}>
            {step === "lecture" ? "Lecture…" : step === "cv" ? "Adaptation du CV…" : "Ajouter"}
          </button>
        </div>
        {showText
          ? <Textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Colle ici le texte complet de l'offre" />
          : <button type="button" className="text-xs text-muted hover:text-text" onClick={() => setShowText(true)}>Le site bloque ? Coller le texte de l'offre</button>}
      </form>
      {error && <p className="text-xs text-coral">{error}</p>}
      {app && (
        <div className="space-y-2">
          <p className="flex items-center gap-2 text-sm">
            <ProfileBadge id={app.profile} />
            <span className="font-medium">{app.position}</span>
            <span className="text-muted">· {app.company}</span>
          </p>
          <p className="text-xs text-muted">Ajoutée aux candidatures (« À postuler »).</p>
          <CvPanel app={app} />
        </div>
      )}
    </div>
  );
}
