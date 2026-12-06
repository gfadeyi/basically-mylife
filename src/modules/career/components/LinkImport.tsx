import { useState, type FormEvent } from "react";
import { useApplications } from "../data";
import { importCompany, importOffer } from "../cv";
import { Workbench } from "./Workbench";
import { Input, Textarea } from "./ui";

const COPY = {
  offre: {
    placeholder: "Colle le lien de l'offre (Welcome to the Jungle, Indeed, LinkedIn, HelloWork, site carrière…)",
    paste: "Le site bloque ? Coller le texte de l'offre",
    area: "Colle ici le texte complet de l'offre",
    done: "Offre ajoutée aux candidatures (« À postuler »). Génère ton CV et ton message quand tu veux :",
  },
  spontanee: {
    placeholder: "Colle le lien de l'entreprise (site, page Welcome to the Jungle, page LinkedIn…)",
    paste: "Le site bloque ? Coller la présentation de l'entreprise",
    area: "Colle ici la présentation de l'entreprise (page « À propos », WTTJ…)",
    done: "Entreprise ajoutée aux candidatures (« À postuler »). Prépare ton CV, ton message et ta lettre :",
  },
};

/** Coller un lien suffit : la fiche se remplit seule, puis CV / message / lettre / contacts sont proposés. */
export function LinkImport({ mode }: { mode: "offre" | "spontanee" }) {
  const apps = useApplications();
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [showText, setShowText] = useState(false);
  const [busy, setBusy] = useState(false);
  const [appId, setAppId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const app = apps.find((a) => a.id === appId);
  const t = COPY[mode];

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null); setBusy(true);
    try {
      const input = { url, text: showText ? text : undefined };
      const res = await (mode === "offre" ? importOffer(input) : importCompany(input));
      setAppId(res.app.id); setUrl(""); setText(""); setShowText(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      if (/colle/i.test(msg)) setShowText(true);
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="space-y-2">
        <div className="flex gap-2">
          <Input type="url" value={url} onChange={(e) => setUrl(e.target.value)} className="flex-1" placeholder={t.placeholder} autoFocus />
          <button className="btn-accent" type="submit" disabled={busy || (!url.trim() && !text.trim())}>{busy ? "Lecture…" : "Ajouter"}</button>
        </div>
        {showText
          ? <Textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={t.area} />
          : <button type="button" className="text-xs text-muted hover:text-text" onClick={() => setShowText(true)}>{t.paste}</button>}
      </form>
      {error && <p className="text-xs text-coral">{error}</p>}
      {app && (
        <div className="space-y-2 border-t border-line pt-4">
          <p className="text-xs text-muted">{t.done}</p>
          <Workbench app={app} />
        </div>
      )}
    </div>
  );
}
