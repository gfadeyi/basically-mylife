import { useEffect, useRef, useState } from "react";
import { patch, remove, save, getVivant, type Rec } from "../../../core/db";
import { todayKey } from "../../../core/platform";
import { T, updateApplication, useApplications, useListe } from "../data";
import { STAR, promptEntretien, starManquant, starTexte, type Competence, type Debrief, type Projet, type Reponse } from "../preparation";
import type { Application, JobOffer } from "../types";
import { InterviewPanel } from "./InterviewPanel";
import { RdvPanel } from "./RdvPanel";
import { Card, StatusBadge } from "./ui";

const debriefRempli = (d?: Debrief) => !!d && (d.ressenti > 0 || !!(d.questions || d.bien || d.ameliorer || d.suite)?.trim());
const quand = (at: string) => new Date(at).toLocaleString("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Onglet Entretiens : préparation par candidature, débrief, et banque de réponses STAR avec entraînement. */
export function EntretiensPanel() {
  const apps = useApplications();
  const d = new Date();
  const now = `${todayKey(d)}T${d.toTimeString().slice(0, 5)}`; // heure locale, comme la fiche d'entretien
  const avenir = apps.filter((a) => a.rdv?.at && a.rdv.at >= now).sort((a, b) => a.rdv!.at!.localeCompare(b.rdv!.at!));
  const aDebriefer = apps.filter((a) => a.rdv?.at && a.rdv.at < now && !debriefRempli(a.rdv.debrief));
  // undefined : rien choisi encore (on propose le prochain entretien) ; "" : « Choisir… » explicitement
  const [sel, setSel] = useState<string | undefined>(undefined);
  const app = apps.find((a) => a.id === (sel ?? avenir[0]?.id ?? aDebriefer[0]?.id));

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[18rem_1fr]">
        <Card title="Mes entretiens">
          {avenir.length > 0 && <p className="label mb-1">À venir</p>}
          <ul className="mb-3 flex flex-col gap-1">{avenir.map((a) => <Item key={a.id} a={a} on={a.id === app?.id} pick={setSel} info={quand(a.rdv!.at!)} />)}</ul>
          {aDebriefer.length > 0 && <p className="label mb-1">À débriefer</p>}
          <ul className="mb-3 flex flex-col gap-1">{aDebriefer.map((a) => <Item key={a.id} a={a} on={a.id === app?.id} pick={setSel} info={quand(a.rdv!.at!)} />)}</ul>
          <label className="flex flex-col gap-1"><span className="label">Préparer une autre candidature</span>
            <select className="input" value={app?.id ?? ""} onChange={(e) => setSel(e.target.value)}>
              <option value="">Choisir…</option>
              {apps.map((a) => <option key={a.id} value={a.id}>{a.company} · {a.position}</option>)}
            </select></label>
          {avenir.length + aDebriefer.length === 0 && <p className="mt-3 text-sm text-muted">Note la date d'un entretien dans sa fiche : il apparaît ici, puis on te propose le débrief.</p>}
        </Card>
        {app ? (
          <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
            <RdvPanel app={app} />
            <PromptCard app={app} />
            <InterviewPanel app={app} />
            <DebriefCard key={app.id} app={app} />
          </div>
        ) : <p className="text-sm text-muted">Choisis une candidature pour la préparer.</p>}
      </div>
      <BanqueStar />
    </div>
  );
}

function Item({ a, on, pick, info }: { a: Application; on: boolean; pick: (id: string) => void; info: string }) {
  return (
    <li><button className={`w-full rounded-lg px-3 py-2 text-left text-sm ${on ? "bg-panel-2" : "hover:bg-panel-2/60"}`} aria-current={on} onClick={() => pick(a.id)}>
      <span className="flex items-center justify-between gap-2"><span className="truncate font-medium">{a.company}</span><StatusBadge id={a.status} /></span>
      <span className="block truncate text-xs text-muted">{info} · {a.position}</span>
    </button></li>
  );
}

/** Prompt prêt à coller dans n'importe quel assistant, construit avec l'offre et ce que tu as saisi (compétences, projets, réponses STAR). */
function PromptCard({ app }: { app: Application }) {
  const skills = useListe<Competence>(T.skills);
  const projets = useListe<Projet>(T.portfolio);
  const reponses = useListe<Reponse>(T.answers);
  const [copie, setCopie] = useState(false);
  async function copier() {
    const offer = app.offerId ? await getVivant<JobOffer>(T.offers, app.offerId) : undefined;
    const text = promptEntretien({
      poste: app.position, entreprise: app.company, offre: offer?.description ?? app.notes,
      competences: skills.map((s) => s.name), projets, reponses: reponses.filter((r) => starManquant(r).length < 4),
    });
    await navigator.clipboard.writeText(text);
    setCopie(true);
    setTimeout(() => setCopie(false), 3000);
  }
  return (
    <section className="panel" aria-label="Prompt d'entretien">
      <h3 className="text-base font-semibold">Préparer avec ton assistant</h3>
      <p className="text-sm text-muted">Copie un prompt complet (offre, tes compétences, tes projets, tes réponses STAR) et colle-le dans Gemini, ChatGPT ou un autre assistant. Rien n'est envoyé d'ici.</p>
      <div className="flex items-center gap-3">
        <button className="btn-accent" onClick={copier}>Copier le prompt</button>
        {copie && <span role="status" className="text-sm text-muted">Copié.</span>}
      </div>
    </section>
  );
}

function DebriefCard({ app }: { app: Application }) {
  const saved = app.rdv?.debrief ?? { ressenti: 0 };
  const [d, setD] = useState<Debrief>(saved);
  const [ok, setOk] = useState(false);
  const dirty = JSON.stringify(d) !== JSON.stringify(saved);
  const savedKey = JSON.stringify(app.rdv?.debrief ?? null);
  // relit le débrief s'il change ailleurs (synchro, autre onglet, fiche effacée) tant qu'on n'est pas en train de l'écrire
  const lastKey = useRef(savedKey);
  useEffect(() => {
    if (savedKey === lastKey.current) return;
    lastKey.current = savedKey;
    setD((cur) => (JSON.stringify(cur) === savedKey ? cur : app.rdv?.debrief ?? { ressenti: 0 }));
  }, [savedKey, app.rdv?.debrief]);
  const set = (k: keyof Debrief, v: string | number) => { setD({ ...d, [k]: v }); setOk(false); };
  async function enregistrer() {
    if (!debriefRempli(d)) return;
    const fresh = await getVivant<Application>(T.apps, app.id); // relu : la fiche d'entretien a pu changer à côté
    await updateApplication(app.id, { rdv: { ...(fresh?.rdv ?? {}), debrief: d } });
    setOk(true);
  }
  return (
    <section className="panel" aria-label="Débrief">
      <h3 className="text-base font-semibold">Débrief</h3>
      <div className="flex items-center gap-2 text-sm"><span className="label">Ressenti</span>
        <div role="radiogroup" aria-label="Ressenti" className="flex">
          {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={d.ressenti === n} aria-label={`${n} sur 5`} onClick={() => set("ressenti", n)} className={`px-0.5 text-lg ${n <= d.ressenti ? "text-amber" : "text-line"}`}>★</button>)}
        </div>
      </div>
      {([["questions", "Questions qu'on m'a posées"], ["bien", "Ce qui a bien marché"], ["ameliorer", "À améliorer la prochaine fois"], ["suite", "Suite annoncée"]] as const).map(([k, l]) => (
        <label key={k} className="flex flex-col gap-1"><span className="label">{l}</span>
          <textarea className="input" rows={k === "suite" ? 1 : 2} value={d[k] ?? ""} onChange={(e) => set(k, e.target.value)} /></label>
      ))}
      <div className="flex items-center gap-3">
        <button className="btn" disabled={!dirty || !debriefRempli(d)} onClick={enregistrer}>Enregistrer le débrief</button>
        {ok && <span role="status" className="text-sm text-muted">Débrief enregistré.</span>}
      </div>
    </section>
  );
}

// ---------- Banque de réponses STAR ----------

const VIDE: Reponse = { question: "", situation: "", tache: "", action: "", resultat: "" };

function BanqueStar() {
  const list = useListe<Reponse>(T.answers);
  const [edit, setEdit] = useState<Rec<Reponse> | "new" | null>(null);
  const [train, setTrain] = useState<{ i: number; shown: boolean; order: string[] } | null>(null);
  const card = train && list.find((r) => r.id === train.order[train.i]);

  return (
    <Card title="Banque de réponses (méthode STAR)" action={
      <div className="flex gap-2">
        <button className="btn" disabled={!list.length} onClick={() => setTrain({ i: 0, shown: false, order: list.map((r) => r.id).sort(() => Math.random() - 0.5) })}>S'entraîner</button>
        <button className="btn-accent" onClick={() => setEdit("new")}>+ Réponse</button>
      </div>}>
      {train && (
        <section className="mb-4 flex flex-col gap-3 rounded-xl border border-[var(--accent)] p-4" aria-label="Entraînement">
          {card ? (
            <>
              <p className="text-xs text-muted">{train.i + 1}/{train.order.length} · réponds à voix haute, puis compare</p>
              <p className="text-lg font-medium">{card.question}</p>
              {train.shown ? <p className="rounded-lg bg-panel-2 p-3 text-sm leading-relaxed">{starTexte(card)}</p>
                : <button className="btn self-start" onClick={() => setTrain({ ...train, shown: true })}>Voir ma réponse</button>}
              <div className="flex gap-2">
                <button className="btn-accent" onClick={() => setTrain({ ...train, i: train.i + 1, shown: false })}>Question suivante</button>
                <button className="btn-ghost" onClick={() => setTrain(null)}>Arrêter</button>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-3"><p>Tour terminé.</p><button className="btn" onClick={() => setTrain(null)}>Fermer</button></div>
          )}
        </section>
      )}
      {edit && <StarForm key={edit === "new" ? "new" : edit.id} r={edit === "new" ? null : edit} onDone={() => setEdit(null)} />}
      <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {list.map((r) => {
          const manque = starManquant(r);
          return (
            <li key={r.id} className="flex flex-col gap-1 rounded-xl border border-line p-3 text-sm">
              <div className="flex items-start gap-2">
                <p className="flex-1 font-medium">{r.question}</p>
                <button className="btn-ghost btn-sm" onClick={() => setEdit(r)} aria-label={`Modifier la réponse ${r.question}`}>Modifier</button>
              </div>
              <p className="line-clamp-3 text-muted">{starTexte(r)}</p>
              {manque.length > 0 && <p className="text-xs text-amber">À compléter : {manque.join(", ")}</p>}
            </li>
          );
        })}
      </ul>
      {list.length === 0 && !edit && <p className="text-sm text-muted">Prépare tes exemples une fois (un projet difficile, un conflit, une erreur…) : ils servent à chaque entretien et nourrissent le prompt.</p>}
    </Card>
  );
}

function StarForm({ r, onDone }: { r: Rec<Reponse> | null; onDone: () => void }) {
  const [f, setF] = useState<Reponse>(r ? { question: r.question, situation: r.situation, tache: r.tache, action: r.action, resultat: r.resultat } : VIDE);
  async function submit() {
    if (!f.question.trim()) return;
    if (r) await patch<Reponse>(T.answers, r.id, f);
    else await save<Reponse>(T.answers, f);
    onDone();
  }
  return (
    <form className="mb-4 grid grid-cols-1 gap-2 rounded-xl border border-line p-3 md:grid-cols-2" aria-label={r ? "Modifier la réponse" : "Nouvelle réponse"} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <label className="flex flex-col gap-1 md:col-span-2"><span className="label">Question</span>
        <input className="input" required value={f.question} onChange={(e) => setF({ ...f, question: e.target.value })} placeholder="Parlez-moi d'une situation où…" /></label>
      {STAR.map((s) => (
        <label key={s.k} className="flex flex-col gap-1"><span className="label">{s.label}</span>
          <textarea className="input" rows={2} value={f[s.k]} onChange={(e) => setF({ ...f, [s.k]: e.target.value })} placeholder={s.aide} /></label>
      ))}
      <div className="flex gap-2 md:col-span-2">
        <button className="btn-accent">Enregistrer</button>
        <button type="button" className="btn-ghost" onClick={onDone}>Annuler</button>
        {r && <button type="button" className="btn-ghost ml-auto hover:text-coral" onClick={() => { if (confirm("Supprimer cette réponse ?")) { void remove(T.answers, r.id); onDone(); } }}>Supprimer</button>}
      </div>
    </form>
  );
}
