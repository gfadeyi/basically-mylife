import { useState, type FormEvent } from "react";
import { enregistrerModeleCv, useModeleCv } from "../data";
import { ModeleCvSchema, type ModeleCv } from "../cv-canva/index.ts";
import { CATEGORIES, SECTION_IDS, type SectionId } from "../cv-canva/modele.ts";
import { Card, Field, Input, Textarea } from "./ui";

const TITRES: Record<SectionId, string> = {
  experiences: "EXPÉRIENCES PROFESSIONNELLES", projets: "PROJETS", formation: "FORMATION", centres_interet: "CENTRES D'INTÉRÊT",
};
const lignes = (t: string) => t.split("\n").map((l) => l.trim()).filter(Boolean);
/** Lien Canva collé ou identifiant seul. */
const idCanva = (v: string) => v.match(/design\/([A-Za-z0-9_-]+)/)?.[1] ?? v.trim();

/** Onglet Mon CV : le CV modèle du compte, base de toutes les adaptations (CV, kit, entretien). Rien n'est inventé au-delà. */
export function MonCvPanel() {
  const m = useModeleCv();
  const [msg, setMsg] = useState<Message>(null); // ici : survit au rechargement du formulaire
  if (m === undefined) return null; // encore en lecture : pas de formulaire vide qui serait remplacé
  // clé sur le modèle : un import ou une modification venue d'un autre appareil recharge le formulaire
  return <Formulaire key={JSON.stringify(m)} m={m} msg={msg} setMsg={setMsg} />;
}

type Message = { ok: boolean; t: string } | null;
function Formulaire({ m, msg, setMsg }: { m: ModeleCv | null; msg: Message; setMsg: (x: Message) => void }) {

  async function enregistrer(brut: unknown, fait: string) {
    const r = ModeleCvSchema.safeParse(brut);
    if (!r.success) {
      const i = r.error.issues[0];
      return setMsg({ ok: false, t: `À corriger : ${i.path.join(" › ") || "fichier"} (${i.message}).` });
    }
    try { await enregistrerModeleCv(r.data); }
    catch { return setMsg({ ok: false, t: "Enregistrement impossible sur cet appareil (stockage plein ou bloqué) : réessaie." }); }
    setMsg({ ok: true, t: fait });
  }
  function soumettre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const v = (k: string) => String(f.get(k) ?? "");
    void enregistrer({
      nom: v("nom"), coordonnees: v("coordonnees"), contexte: v("contexte"), designId: idCanva(v("designId")),
      titre: v("titre"), accroche: v("accroche"), competences: lignes(v("competences")),
      // ordre du CV gardé (celui du modèle, puis les sections nouvelles)
      sections: [...(m?.sections.map((s) => s.id) ?? []), ...SECTION_IDS.filter((id) => !m?.sections.some((s) => s.id === id))]
        .map((id) => ({ id, titre: m?.sections.find((s) => s.id === id)?.titre ?? TITRES[id], lignes: lignes(v(id)) })).filter((s) => s.lignes.length),
      profils: m?.profils ?? {}, // angles importés : gardés tels quels
    }, "CV modèle enregistré.");
  }
  async function importer(file: File | undefined) {
    if (!file) return;
    let brut: unknown;
    try { brut = JSON.parse(await file.text()); } catch { return setMsg({ ok: false, t: "Fichier illisible : il faut le .json exporté depuis Mon CV." }); }
    await enregistrer(brut, `CV modèle importé depuis ${file.name}.`);
  }
  function exporter() {
    if (!m) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ format: "basically-mylife/cv-modele", version: 1, ...m }, null, 2)], { type: "application/json" }));
    a.download = "cv-modele.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  const section = (id: SectionId) => m?.sections.find((s) => s.id === id)?.lignes.join("\n") ?? "";
  const angles = CATEGORIES.filter((c) => m?.profils[c]).length;
  return (
    <div className="grid grid-cols-1 gap-4">
      <Card title="Mon CV modèle" action={
        <div className="flex flex-wrap gap-2">
          <label className="btn cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--accent)]">Importer un fichier
            <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { void importer(e.target.files?.[0]); e.target.value = ""; }} /></label>
          <button type="button" className="btn" disabled={!m} onClick={exporter}>Exporter</button>
        </div>
      }>
        <p className="text-sm text-muted">
          L'IA n'utilise que ce qui est écrit ici pour adapter ton CV, préparer un kit ou un entretien : rien n'est inventé.
          Les compétences doivent être recopiées au mot près depuis ton CV Canva (une ligne par paragraphe).
          {angles > 0 && ` ${angles} angle(s) de candidature importé(s) sont conservés.`}
        </p>
        {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-lime" : "text-coral"}`} role={msg.ok ? "status" : "alert"}>{msg.t}</p>}
        <form onSubmit={soumettre} className="mt-4 grid gap-3 lg:grid-cols-2" aria-label="CV modèle">
          <Field label="Nom (tel qu'écrit sur le CV)"><Input name="nom" required maxLength={80} defaultValue={m?.nom} /></Field>
          <Field label="Lien ou identifiant du CV Canva (facultatif)"><Input name="designId" defaultValue={m?.designId} placeholder="https://www.canva.com/design/…" /></Field>
          <Field label="Ta situation en une phrase (formation, rythme, disponibilité)" className="lg:col-span-2">
            <Input name="contexte" maxLength={400} defaultValue={m?.contexte} placeholder="Ex. Étudiant en BTS SIO, alternance 1 semaine école / 2 semaines entreprise" /></Field>
          <Field label="Ligne de coordonnées recopiée dans le CV adapté (facultatif)" className="lg:col-span-2">
            <Input name="coordonnees" maxLength={200} defaultValue={m?.coordonnees} placeholder="Ex. [Coordonnées : garde celles du modèle]" /></Field>
          <Field label="Titre" className="lg:col-span-2"><Input name="titre" required maxLength={200} defaultValue={m?.titre} /></Field>
          <Field label="Accroche (profil professionnel)" className="lg:col-span-2"><Textarea name="accroche" required rows={4} maxLength={800} defaultValue={m?.accroche} /></Field>
          <Field label="Compétences clés (une ligne par paragraphe)" className="lg:col-span-2"><Textarea name="competences" required rows={7} defaultValue={m?.competences.join("\n")} /></Field>
          {SECTION_IDS.map((id) => (
            <Field key={id} label={`${TITRES[id].charAt(0)}${TITRES[id].slice(1).toLowerCase()} (une ligne par ligne du CV)`}>
              <Textarea name={id} rows={5} defaultValue={section(id)} /></Field>
          ))}
          <div className="lg:col-span-2"><button className="btn-accent">Enregistrer</button></div>
        </form>
      </Card>
    </div>
  );
}
