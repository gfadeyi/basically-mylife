import { useState, type DragEvent, type FormEvent, type ReactNode } from "react";
import { remplacerModeleCv, enregistrerModeleCv, restaurerModeleCv, useModeleCv, useSauvegardeCv } from "../data";
import { controler, limitesCompetences, ModeleCvSchema, type Alertes, type Champ, type ModeleCv } from "../cv-canva/index.ts";
import { CATEGORIES, SECTION_IDS, TITRES_SECTIONS as TITRES, type SectionId } from "../cv-canva/modele.ts";
import { analyserCv } from "../cv";
import { FORMATS, lireFichier, texteDuJson } from "../extraction";
import { Card, Field, Input, Textarea } from "./ui";

const lignes = (t: string) => t.split("\n").map((l) => l.trim()).filter(Boolean);
/** Lien Canva collé ou identifiant seul. */
const idCanva = (v: string) => v.match(/design\/([A-Za-z0-9_-]+)/)?.[1] ?? v.trim();

type Message = { ok: boolean; t: string } | null;
/** CV lu dans un fichier ou un texte collé, à relire avant de remplacer le CV modèle. */
type Apercu = { m: ModeleCv; alertes: Alertes; origine: string; note?: string };

/** Onglet Mon CV : le CV modèle du compte, base de toutes les adaptations (CV, kit, entretien). Rien n'est inventé au-delà. */
export function MonCvPanel() {
  const m = useModeleCv();
  const sauvegarde = useSauvegardeCv();
  const [msg, setMsg] = useState<Message>(null); // ici : survit au rechargement du formulaire
  const [apercu, setApercu] = useState<Apercu | null>(null);
  const [lecture, setLecture] = useState<string | null>(null);
  const [colle, setColle] = useState("");
  const [survol, setSurvol] = useState(false);
  if (m === undefined) return null; // encore en lecture : pas de formulaire vide qui serait remplacé

  async function analyser(texte: string, origine: string) {
    if (!texte.trim()) return setMsg({ ok: false, t: `Aucun texte trouvé dans ${origine} (PDF scanné en image ?) : colle le texte à la main.` });
    setLecture(`Analyse de ${origine}…`);
    try {
      const r = await analyserCv(texte);
      // ce qu'un CV ne contient pas (lien Canva, situation, angles de candidature) est repris du CV actuel
      const garde = { designId: m?.designId ?? "", contexte: m?.contexte ?? "", profils: m?.profils ?? {} };
      setApercu({ ...r, m: { ...r.m, ...garde }, origine }); setMsg(null);
    }
    finally { setLecture(null); }
  }
  async function importer(file: File | undefined) {
    if (!file) return;
    setLecture(`Lecture de ${file.name}…`);
    try {
      const lu = await lireFichier(file);
      if ("json" in lu) {
        const r = ModeleCvSchema.safeParse(lu.json);
        // fichier exporté par Mon CV : repris tel quel, sans IA
        if (r.success) { setApercu({ m: r.data, alertes: controler(r.data), origine: file.name }); setMsg(null); return; }
        if ((lu.json as { format?: unknown } | null)?.format === "basically-mylife/cv-modele") {
          const i = r.error.issues[0];
          return setMsg({ ok: false, t: `À corriger dans le fichier : ${i.path.join(" › ") || "fichier"} (${i.message}).` });
        }
        return await analyser(texteDuJson(lu.json), file.name);
      }
      await analyser(lu.texte, file.name);
    } catch (e) {
      setMsg({ ok: false, t: e instanceof Error ? e.message : "Fichier illisible." });
    } finally { setLecture(null); }
  }
  function deposer(e: DragEvent) {
    e.preventDefault();
    setSurvol(false);
    // pendant une lecture ou un aperçu, un dépôt (même accidentel) n'écrase pas le travail en cours
    if (lecture || apercu) return setMsg({ ok: false, t: "Termine ou annule l'aperçu en cours avant d'importer un autre fichier." });
    void importer(e.dataTransfer.files[0]);
  }
  async function restaurer() {
    await restaurerModeleCv();
    setMsg({ ok: true, t: "CV d'avant l'import restauré (le CV remplacé est gardé à sa place)." });
  }

  const outils = (
    <div className="flex flex-wrap gap-2">
      <label className="btn cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--accent)]">Importer un fichier
        <input type="file" accept={FORMATS} className="sr-only" disabled={!!lecture} onChange={(e) => { void importer(e.target.files?.[0]); e.target.value = ""; }} /></label>
      <button type="button" className="btn" disabled={!m} onClick={() => m && exporter(m)}>Exporter</button>
    </div>
  );
  return (
    <div className={`grid grid-cols-1 gap-4 rounded-xl ${survol ? "outline-2 outline-dashed outline-[var(--accent)]" : ""}`}
      onDragOver={(e) => { e.preventDefault(); setSurvol(true); }} onDragLeave={() => setSurvol(false)} onDrop={deposer}>
      {apercu ? (
        <Formulaire key={JSON.stringify(apercu)} m={apercu.m} actuel={m} msg={msg} setMsg={setMsg} apercu={apercu}
          fin={(t) => { setApercu(null); setMsg({ ok: true, t }); }} annuler={() => { setApercu(null); setMsg(null); }} />
      ) : (
        // clé sur le modèle : un import ou une modification venue d'un autre appareil recharge le formulaire
        <Formulaire key={JSON.stringify(m)} m={m} actuel={m} msg={msg} setMsg={setMsg} outils={outils}>
          <p className="mt-2 text-sm text-muted">
            Formats acceptés : PDF, DOCX, Markdown, TXT, ou le JSON exporté ici. Tu peux aussi déposer le fichier sur cette page.
          </p>
          {lecture && <p className="mt-2 text-sm" role="status">{lecture}</p>}
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer">Coller le texte du CV</summary>
            <Field label="Texte du CV" className="mt-2"><Textarea rows={6} value={colle} onChange={(e) => setColle(e.target.value)} /></Field>
            <button type="button" className="btn mt-2" disabled={!colle.trim() || !!lecture} onClick={() => void analyser(colle, "texte collé")}>Analyser le texte</button>
          </details>
          {sauvegarde && (
            <p className="mt-2 text-sm">
              <button type="button" className="btn" onClick={() => void restaurer()}>Restaurer le CV d'avant l'import</button>
              {sauvegarde.le && <span className="ml-2 text-muted">sauvegardé le {new Date(sauvegarde.le).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}</span>}
            </p>
          )}
        </Formulaire>
      )}
    </div>
  );
}

function exporter(m: ModeleCv) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ format: "basically-mylife/cv-modele", version: 1, ...m }, null, 2)], { type: "application/json" }));
  a.download = "cv-modele.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Champ avec, s'il y a lieu, la remarque de l'aperçu (champ vide ou douteux) reliée au champ pour les lecteurs d'écran. */
function Zone({ champ, label, alertes, className, children }: { champ: Champ; label: string; alertes?: Alertes; className?: string; children: (aide?: string) => ReactNode }) {
  const a = alertes?.[champ];
  const id = `alerte-${champ}`;
  return (
    <div className={className}>
      <Field label={label}>{children(a ? id : undefined)}</Field>
      {a && <p id={id} className="mt-1 text-xs text-coral">⚠ {a}</p>}
    </div>
  );
}

function Formulaire({ m, actuel, msg, setMsg, apercu, outils, fin, annuler, children }: {
  m: ModeleCv | null; actuel: ModeleCv | null; msg: Message; setMsg: (x: Message) => void;
  apercu?: Apercu; outils?: ReactNode; fin?: (t: string) => void; annuler?: () => void; children?: ReactNode;
}) {
  const al = apercu?.alertes;

  async function enregistrer(brut: unknown) {
    const r = ModeleCvSchema.safeParse(brut);
    if (!r.success) {
      const i = r.error.issues[0];
      return setMsg({ ok: false, t: `À corriger : ${i.path.join(" › ") || "fichier"} (${i.message}).` });
    }
    // à l'import seulement : un CV déjà enregistré au-delà des limites reste modifiable
    const limite = apercu && limitesCompetences(r.data.competences);
    if (limite) return setMsg({ ok: false, t: `À corriger : ${limite}` });
    try { await (apercu ? remplacerModeleCv(r.data) : enregistrerModeleCv(r.data)); }
    catch { return setMsg({ ok: false, t: "Enregistrement impossible sur cet appareil (stockage plein ou bloqué) : réessaie." }); }
    if (fin) fin(`CV modèle importé depuis ${apercu!.origine}.${actuel ? " L'ancien est sauvegardé : « Restaurer le CV d'avant l'import »." : ""}`);
    else setMsg({ ok: true, t: "CV modèle enregistré." });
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
    });
  }

  const section = (id: SectionId) => m?.sections.find((s) => s.id === id)?.lignes.join("\n") ?? "";
  const angles = CATEGORIES.filter((c) => m?.profils[c]).length;
  const nbAlertes = Object.keys(al ?? {}).length;
  return (
    <Card title={apercu ? "Aperçu de l'import" : "Mon CV modèle"} action={outils}>
      {apercu ? (
        <div className="grid gap-1 text-sm">
          <p>Lu depuis <strong>{apercu.origine}</strong>. {apercu.note} Relis et corrige avant d'enregistrer.</p>
          <p className={nbAlertes ? "text-coral" : "text-lime"}>{nbAlertes ? `${nbAlertes} champ(s) vide(s) ou à revoir, signalés par ⚠.` : "Aucun champ vide ni douteux."}</p>
          {actuel && <p><strong>L'import remplace ton CV modèle actuel.</strong> Il est sauvegardé et restaurable depuis Mon CV.</p>}
        </div>
      ) : (
        <p className="text-sm text-muted">
          L'IA n'utilise que ce qui est écrit ici pour adapter ton CV, préparer un kit ou un entretien : rien n'est inventé.
          Les compétences doivent être recopiées au mot près depuis ton CV Canva (une ligne par paragraphe, 7 au maximum).
          {angles > 0 && ` ${angles} angle(s) de candidature importé(s) sont conservés.`}
        </p>
      )}
      {children}
      {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-lime" : "text-coral"}`} role={msg.ok ? "status" : "alert"}>{msg.t}</p>}
      <form onSubmit={soumettre} className="mt-4 grid gap-3 lg:grid-cols-2" aria-label="CV modèle">
        <Zone champ="nom" label="Nom (tel qu'écrit sur le CV)" alertes={al}>{(d) => <Input name="nom" required maxLength={80} defaultValue={m?.nom} aria-describedby={d} />}</Zone>
        <Field label="Lien ou identifiant du CV Canva (facultatif)"><Input name="designId" defaultValue={m?.designId} placeholder="https://www.canva.com/design/…" /></Field>
        <Field label="Ta situation en une phrase (formation, rythme, disponibilité)" className="lg:col-span-2">
          <Input name="contexte" maxLength={400} defaultValue={m?.contexte} placeholder="Ex. Étudiant en BTS SIO, alternance 1 semaine école / 2 semaines entreprise" /></Field>
        <Zone champ="coordonnees" label="Ligne de coordonnées recopiée dans le CV adapté (facultatif)" alertes={al} className="lg:col-span-2">
          {(d) => <Input name="coordonnees" maxLength={200} defaultValue={m?.coordonnees} placeholder="Ex. [Coordonnées : garde celles du modèle]" aria-describedby={d} />}</Zone>
        <Zone champ="titre" label="Titre" alertes={al} className="lg:col-span-2">{(d) => <Input name="titre" required maxLength={200} defaultValue={m?.titre} aria-describedby={d} />}</Zone>
        <Zone champ="accroche" label="Accroche (profil professionnel)" alertes={al} className="lg:col-span-2">
          {(d) => <Textarea name="accroche" required rows={4} maxLength={800} defaultValue={m?.accroche} aria-describedby={d} />}</Zone>
        <Zone champ="competences" label="Compétences clés (une ligne par paragraphe)" alertes={al} className="lg:col-span-2">
          {(d) => <Textarea name="competences" required rows={7} defaultValue={m?.competences.join("\n")} aria-describedby={d} />}</Zone>
        {SECTION_IDS.map((id) => (
          <Zone key={id} champ={id} label={`${TITRES[id].charAt(0)}${TITRES[id].slice(1).toLowerCase()} (une ligne par ligne du CV)`} alertes={al}>
            {(d) => <Textarea name={id} rows={5} defaultValue={section(id)} aria-describedby={d} />}</Zone>
        ))}
        <div className="flex flex-wrap gap-2 lg:col-span-2">
          <button className="btn-accent">{apercu ? (actuel ? "Remplacer mon CV" : "Enregistrer ce CV") : "Enregistrer"}</button>
          {annuler && <button type="button" className="btn" onClick={annuler}>Annuler</button>}
        </div>
      </form>
    </Card>
  );
}
