import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { alive, patch, remove, save, type Rec } from "../../core/db";
import { todayKey } from "../../core/platform";
import { LIEU_COLOR } from "./EdtTab";
import { T, fmtJour, useCours, useLieu, useSubjects } from "./data";
import { LIEU_LABEL } from "./edt";

// ---------- Absences et retards ----------

interface Absence { date: string; kind: "absence" | "retard"; minutes?: number; hours?: number; subject?: string; justified: boolean; reason?: string }

/** Suivi des absences et retards : totaux, justifiées ou non. */
export function AbsencesTab() {
  const list = useLiveQuery(async () => (await alive<Absence>(T.absences).toArray()).sort((a, b) => b.date.localeCompare(a.date)), []) ?? [];
  const subjects = useSubjects();
  const [f, setF] = useState({ date: todayKey(), kind: "absence" as Absence["kind"], amount: "", subject: "", reason: "", justified: false });
  const abs = list.filter((a) => a.kind === "absence");
  const ret = list.filter((a) => a.kind === "retard");
  const hours = abs.reduce((t, a) => t + (a.hours ?? 0), 0);
  const unjust = abs.filter((a) => !a.justified).reduce((t, a) => t + (a.hours ?? 0), 0);

  async function add(e: FormEvent) {
    e.preventDefault();
    const n = Number(f.amount.replace(",", "."));
    const amount = Number.isFinite(n) && n > 0 ? n : undefined;
    setF({ ...f, amount: "", reason: "" });
    try {
      await save<Absence>(T.absences, {
      date: f.date, kind: f.kind, justified: f.justified, subject: f.subject.trim() || undefined, reason: f.reason.trim() || undefined,
      ...(f.kind === "absence" ? { hours: amount } : { minutes: amount }),
    });
    } catch { setF(f); }
  }

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[["Absences", abs.length], ["Heures manquées", hours], ["Dont non justifiées", unjust], ["Retards", ret.length]].map(([l, v]) => (
          <div key={l} className="rounded-xl border border-line p-3">
            <dt className="text-sm text-muted">{l}</dt>
            <dd className={`text-2xl font-semibold tabular-nums ${l === "Dont non justifiées" && Number(v) > 0 ? "text-coral" : ""}`}>{(Math.round(Number(v) * 100) / 100).toLocaleString("fr-FR")}</dd>
          </div>
        ))}
      </dl>
      <form onSubmit={add} className="flex flex-wrap items-end gap-2" aria-label="Ajouter une absence ou un retard">
        <label className="flex flex-col gap-1"><span className="label">Type</span>
          <select className="input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as Absence["kind"] })}>
            <option value="absence">Absence</option><option value="retard">Retard</option>
          </select></label>
        <label className="flex flex-col gap-1"><span className="label">Date</span><input className="input" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
        <label className="flex flex-col gap-1"><span className="label">{f.kind === "absence" ? "Heures" : "Minutes"}</span>
          <input className="input w-20" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
        <label className="flex flex-col gap-1"><span className="label">Matière</span>
          <input className="input w-36" list="abs-matieres" value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></label>
        <datalist id="abs-matieres">{subjects.map((s) => <option key={s} value={s} />)}</datalist>
        <label className="flex flex-col gap-1"><span className="label">Motif</span><input className="input w-40" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></label>
        <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" checked={f.justified} onChange={(e) => setF({ ...f, justified: e.target.checked })} /> Justifiée</label>
        <button className="btn-accent">+ Ajouter</button>
      </form>
      <ul className="flex flex-col gap-1">
        {list.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-panel-2">
            <span className="w-28 shrink-0 text-muted first-letter:uppercase">{fmtJour(a.date)}</span>
            <span className="flex-1">{a.kind === "absence" ? `Absence${a.hours ? ` · ${a.hours} h` : ""}` : `Retard${a.minutes ? ` · ${a.minutes} min` : ""}`}{a.subject ? ` · ${a.subject}` : ""}{a.reason ? ` · ${a.reason}` : ""}</span>
            <label className="flex items-center gap-1.5 text-xs text-muted">
              <input type="checkbox" checked={a.justified} onChange={() => patch<Absence>(T.absences, a.id, { justified: !a.justified })} /> Justifiée
            </label>
            <button className="btn-ghost btn-sm" onClick={() => remove(T.absences, a.id)} aria-label={`Supprimer ${a.kind} du ${a.date}`}>×</button>
          </li>
        ))}
        {list.length === 0 && <li className="text-sm text-muted">Aucune absence ni retard. Bien joué.</li>}
      </ul>
    </div>
  );
}

// ---------- Projets de groupe ----------

interface Tache { text: string; who?: string; due?: string; done: boolean }
interface Projet { name: string; subject?: string; due?: string; members: string[]; tasks: Tache[] }

/** Projets de groupe : membres, tâches attribuées avec échéance, avancement. */
export function ProjetsTab() {
  const list = useLiveQuery(() => alive<Projet>(T.projets).toArray(), []) ?? [];
  const [name, setName] = useState("");
  return (
    <div className="flex flex-col gap-4">
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { void save<Projet>(T.projets, { name: name.trim(), members: [], tasks: [] }); setName(""); } }}>
        <input className="input max-w-sm" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom du projet" aria-label="Nom du nouveau projet" />
        <button className="btn-accent">+ Projet</button>
      </form>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {list.map((p) => <ProjetCard key={p.id} p={p} />)}
      </div>
      {list.length === 0 && <p className="text-sm text-muted">Aucun projet de groupe. Crée le premier pour répartir les tâches.</p>}
    </div>
  );
}

function ProjetCard({ p }: { p: Rec<Projet> }) {
  const [member, setMember] = useState("");
  const [t, setT] = useState({ text: "", who: "", due: "" });
  const up = (c: Partial<Projet>) => patch<Projet>(T.projets, p.id, c);
  const done = p.tasks.filter((x) => x.done).length;
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-line p-4" aria-label={`Projet ${p.name}`}>
      <header className="flex flex-wrap items-center gap-2">
        <h3 className="mr-auto font-semibold">{p.name}</h3>
        <label className="flex items-center gap-1.5 text-sm text-muted">Rendu
          <input className="input w-auto py-1" type="date" value={p.due ?? ""} onChange={(e) => up({ due: e.target.value || undefined })} /></label>
        <button className="btn-ghost btn-sm hover:text-coral" onClick={() => confirm(`Supprimer le projet « ${p.name} » ?`) && remove(T.projets, p.id)}>Supprimer</button>
      </header>
      <div className="flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line"><div className="h-full bg-[var(--accent)]" style={{ width: `${p.tasks.length ? (done / p.tasks.length) * 100 : 0}%` }} /></div>
        <span className="text-xs tabular-nums text-muted">{done}/{p.tasks.length} tâches</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {p.members.map((m) => (
          <span key={m} className="flex items-center gap-1 rounded-full border border-line py-0.5 pl-2.5 pr-1 text-sm">
            {m}<button className="px-1 text-muted hover:text-coral" onClick={() => { void up({ members: p.members.filter((x) => x !== m), tasks: p.tasks.map((y) => (y.who === m ? { ...y, who: undefined } : y)) }); if (t.who === m) setT({ ...t, who: "" }); }} aria-label={`Retirer ${m}`}>×</button>
          </span>
        ))}
        <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); const m = member.trim(); if (m && !p.members.includes(m)) void up({ members: [...p.members, m] }); setMember(""); }}>
          <input className="input w-32 py-1" value={member} onChange={(e) => setMember(e.target.value)} placeholder="Prénom" aria-label={`Ajouter un membre à ${p.name}`} />
          <button className="btn btn-sm">+</button>
        </form>
      </div>
      <ul className="flex flex-col gap-1">
        {p.tasks.map((x, i) => (
          <li key={i} className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={x.done} aria-label={`Tâche faite : ${x.text}`}
              onChange={() => up({ tasks: p.tasks.map((y, k) => (k === i ? { ...y, done: !y.done } : y)) })} />
            <span className={`flex-1 ${x.done ? "text-muted line-through" : ""}`}>{x.text}</span>
            {x.who && <span className="badge">{x.who}</span>}
            {x.due && <span className={`text-xs ${!x.done && x.due < todayKey() ? "text-coral" : "text-muted"}`}>{fmtJour(x.due)}</span>}
            <button className="btn-ghost btn-sm" onClick={() => up({ tasks: p.tasks.filter((_, k) => k !== i) })} aria-label={`Supprimer la tâche ${x.text}`}>×</button>
          </li>
        ))}
      </ul>
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (t.text.trim()) { void up({ tasks: [...p.tasks, { text: t.text.trim(), who: t.who || undefined, due: t.due || undefined, done: false }] }); setT({ text: "", who: t.who, due: "" }); } }}>
        <input className="input min-w-0 flex-1" value={t.text} onChange={(e) => setT({ ...t, text: e.target.value })} placeholder="Nouvelle tâche" aria-label={`Nouvelle tâche pour ${p.name}`} />
        <select className="input w-auto" value={t.who} onChange={(e) => setT({ ...t, who: e.target.value })} aria-label="Attribuer à">
          <option value="">Personne</option>{p.members.map((m) => <option key={m}>{m}</option>)}
        </select>
        <input className="input w-auto" type="date" value={t.due} onChange={(e) => setT({ ...t, due: e.target.value })} aria-label="Échéance de la tâche" />
        <button className="btn">+</button>
      </form>
    </section>
  );
}

// ---------- Accueil et en-tête ----------

/** Heure courante, rafraîchie chaque minute (cours en cours, lieu du jour après minuit). */
function useMinute() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t); }, []);
  return now;
}

/** Tuile d'accueil : lieu du jour (alternance) et cours de la journée. */
export function CoursDuJourTile() {
  const clock = useMinute();
  const today = todayKey(clock);
  const cours = useCours(today, today) ?? [];
  const lieu = useLieu(today);
  const now = clock.toTimeString().slice(0, 5);
  return (
    <div className="flex flex-1 flex-col gap-3">
      {lieu && <p className="flex items-center gap-2 text-sm"><span className="badge" style={{ "--tint": LIEU_COLOR[lieu] } as CSSProperties}>{LIEU_LABEL[lieu]}</span> aujourd'hui</p>}
      <ul className="flex flex-col gap-1.5">
        {cours.map((c) => {
          const passe = c.end.slice(11) < now, encours = c.start.slice(11) <= now && !passe;
          return (
            <li key={c.id} className={`flex gap-3 text-sm ${passe ? "text-muted" : ""}`}>
              <span className="w-24 shrink-0 tabular-nums">{c.start.slice(11)}–{c.end.slice(11)}</span>
              <span className="min-w-0 flex-1 truncate">{c.title}{c.location ? <span className="text-muted"> · {c.location}</span> : null}</span>
              {encours && <span className="badge">En cours</span>}
            </li>
          );
        })}
      </ul>
      {cours.length === 0 && <p className="text-sm text-muted">{lieu === "entreprise" ? "Journée en entreprise." : "Pas de cours aujourd'hui."}</p>}
      <a className="mt-auto text-sm text-muted underline-offset-2 hover:text-text hover:underline" href="#/ecole/edt">Emploi du temps</a>
    </div>
  );
}

/** Pastille de l'en-tête : « École » ou « Entreprise » aujourd'hui, visible sur toutes les pages. */
export function LieuBadge() {
  const lieu = useLieu(todayKey(useMinute()));
  if (!lieu || lieu === "libre") return null;
  return (
    <a href="#/ecole/alternance" className="chip" style={{ "--accent": LIEU_COLOR[lieu] } as CSSProperties} title="Rythme d'alternance">
      Aujourd'hui : {LIEU_LABEL[lieu]}
    </a>
  );
}
