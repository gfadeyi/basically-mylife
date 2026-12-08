import { useState, type FormEvent } from "react";
import { patch, remove, save, type Rec } from "../../../core/db";
import { todayKey } from "../../../core/platform";
import { Markdown } from "../../../components/Markdown";
import { T, useListe } from "../data";
import { expirentBientot, frise, type Competence, type Etape, type EtapeKind, type Projet } from "../preparation";
import { Card, ExtLink, fmtDate } from "./ui";

const KINDS: { id: EtapeKind; label: string; color: string }[] = [
  { id: "formation", label: "Formation", color: "var(--color-sky)" },
  { id: "experience", label: "Expérience", color: "var(--color-lime)" },
  { id: "projet", label: "Projet", color: "var(--color-violet)" },
  { id: "certification", label: "Certification", color: "var(--color-amber)" },
  { id: "autre", label: "Autre", color: "var(--color-muted)" },
];
const http = (u?: string) => (u && /^https?:\/\//i.test(u.trim()) ? u.trim() : undefined);
const mois = (iso?: string) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("fr-FR", { month: "short", year: "numeric" }) : "");

/** Onglet Parcours : frise chronologique, portfolio de projets, compétences et certifications. */
export function ParcoursPanel() {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Frise />
      <div className="flex min-w-0 flex-col gap-4">
        <Competences />
        <Portfolio />
      </div>
    </div>
  );
}

// ---------- Frise ----------

function Frise() {
  const list = frise(useListe<Etape>(T.timeline));
  const [f, setF] = useState({ date: "", end: "", title: "", org: "", kind: "formation" as EtapeKind, description: "" });
  const [open, setOpen] = useState(false);
  async function add(e: FormEvent) {
    e.preventDefault();
    if (!f.date || !f.title.trim()) return;
    await save<Etape>(T.timeline, { date: f.date, end: f.end || undefined, title: f.title.trim(), org: f.org.trim() || undefined, kind: f.kind, description: f.description.trim() || undefined });
    setF({ ...f, date: "", end: "", title: "", org: "", description: "" });
    setOpen(false);
  }
  return (
    <Card title="Mon parcours" action={<button className="btn-accent" onClick={() => setOpen(!open)}>+ Étape</button>}>
      {open && (
        <form onSubmit={add} className="mb-4 grid grid-cols-1 gap-2 rounded-xl border border-line p-3 sm:grid-cols-2" aria-label="Nouvelle étape">
          <label className="flex flex-col gap-1"><span className="label">Intitulé</span><input className="input" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
          <label className="flex flex-col gap-1"><span className="label">École, entreprise…</span><input className="input" value={f.org} onChange={(e) => setF({ ...f, org: e.target.value })} /></label>
          <label className="flex flex-col gap-1"><span className="label">Début</span><input className="input" type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
          <label className="flex flex-col gap-1"><span className="label">Fin (vide si en cours)</span><input className="input" type="date" min={f.date} value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></label>
          <label className="flex flex-col gap-1"><span className="label">Type</span>
            <select className="input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as EtapeKind })}>{KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
          <label className="flex flex-col gap-1 sm:col-span-2"><span className="label">Ce que j'y ai fait ou appris</span><textarea className="input" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
          <div className="flex gap-2 sm:col-span-2"><button className="btn-accent">Ajouter</button><button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Annuler</button></div>
        </form>
      )}
      <ol className="relative ml-2 flex flex-col gap-5 border-l border-line pl-5">
        {list.map((x) => {
          const k = KINDS.find((y) => y.id === x.kind)!;
          return (
            <li key={x.id} className="relative">
              <span className="absolute -left-[1.6rem] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-panel" style={{ background: k.color }} aria-hidden="true" />
              <p className="text-xs text-muted">{mois(x.date)}{x.end ? ` – ${mois(x.end)}` : x.kind !== "certification" ? " – aujourd'hui" : ""} · {k.label}</p>
              <p className="font-medium">{x.title}{x.org && <span className="font-normal text-muted"> · {x.org}</span>}</p>
              {x.description && <p className="text-sm text-muted">{x.description}</p>}
              <button className="btn-ghost btn-sm -ml-2 mt-0.5" onClick={() => confirm(`Supprimer « ${x.title} » ?`) && remove(T.timeline, x.id)} aria-label={`Supprimer ${x.title}`}>Supprimer</button>
            </li>
          );
        })}
      </ol>
      {list.length === 0 && !open && <p className="text-sm text-muted">Formations, expériences, projets marquants : ta frise sert de mémoire pour le CV et les entretiens.</p>}
    </Card>
  );
}

// ---------- Compétences et certifications ----------

function Competences() {
  const list = useListe<Competence>(T.skills);
  const today = todayKey();
  const bientot = expirentBientot(list, today);
  const [f, setF] = useState({ name: "", kind: "competence" as Competence["kind"], obtainedAt: "", expiresAt: "", url: "" });
  async function add(e: FormEvent) {
    e.preventDefault();
    if (!f.name.trim()) return;
    const cert = f.kind === "certification"; // dates et lien seulement pour une certification (champs cachés sinon)
    await save<Competence>(T.skills, { name: f.name.trim(), kind: f.kind, level: cert ? undefined : 3, obtainedAt: cert ? f.obtainedAt || undefined : undefined, expiresAt: cert ? f.expiresAt || undefined : undefined, url: cert ? f.url.trim() || undefined : undefined });
    setF({ ...f, name: "", obtainedAt: "", expiresAt: "", url: "" });
  }
  const comps = list.filter((c) => c.kind === "competence").sort((a, b) => (b.level ?? 0) - (a.level ?? 0) || a.name.localeCompare(b.name));
  const certs = list.filter((c) => c.kind === "certification").sort((a, b) => (b.obtainedAt ?? "").localeCompare(a.obtainedAt ?? ""));
  return (
    <Card title="Compétences et certifications">
      {bientot.length > 0 && <p className="mb-3 text-sm text-amber">À renouveler : {bientot.map((c) => `${c.name} (${c.expiresAt! < today ? "expirée" : `le ${fmtDate(c.expiresAt)}`})`).join(", ")}.</p>}
      <form onSubmit={add} className="mb-4 flex flex-wrap items-end gap-2" aria-label="Nouvelle compétence ou certification">
        <label className="flex flex-col gap-1"><span className="label">Type</span>
          <select className="input w-auto" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as Competence["kind"] })}>
            <option value="competence">Compétence</option><option value="certification">Certification</option>
          </select></label>
        <label className="flex min-w-40 flex-1 flex-col gap-1"><span className="label">Nom</span><input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        {f.kind === "certification" && <>
          <label className="flex flex-col gap-1"><span className="label">Obtenue le</span><input className="input" type="date" value={f.obtainedAt} onChange={(e) => setF({ ...f, obtainedAt: e.target.value })} /></label>
          <label className="flex flex-col gap-1"><span className="label">Expire le</span><input className="input" type="date" value={f.expiresAt} onChange={(e) => setF({ ...f, expiresAt: e.target.value })} /></label>
          <label className="flex flex-col gap-1"><span className="label">Lien de vérification</span><input className="input" type="url" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></label>
        </>}
        <button className="btn">+ Ajouter</button>
      </form>
      <ul className="flex flex-col gap-1.5">
        {comps.map((c) => (
          <li key={c.id} className="flex items-center gap-3 text-sm">
            <span className="min-w-0 flex-1 truncate">{c.name}</span>
            <span role="radiogroup" aria-label={`Niveau en ${c.name}`} className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} role="radio" aria-checked={c.level === n} aria-label={`Niveau ${n} sur 5`} onClick={() => patch<Competence>(T.skills, c.id, { level: n })}
                  className={`h-2.5 w-5 rounded-full ${n <= (c.level ?? 0) ? "bg-[var(--accent)]" : "bg-line"}`} />
              ))}
            </span>
            <button className="btn-ghost btn-sm" onClick={() => remove(T.skills, c.id)} aria-label={`Supprimer ${c.name}`}>×</button>
          </li>
        ))}
      </ul>
      {certs.length > 0 && <ul className="mt-4 flex flex-col gap-1.5 border-t border-line pt-3">
        {certs.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-x-3 text-sm">
            <span className="font-medium">{c.name}</span>
            <span className="text-xs text-muted">{c.obtainedAt && `obtenue ${mois(c.obtainedAt)}`}{c.expiresAt && ` · expire ${mois(c.expiresAt)}`}</span>
            {http(c.url) && <ExtLink href={http(c.url)} className="text-xs text-muted">Vérifier</ExtLink>}
            <button className="btn-ghost btn-sm ml-auto" onClick={() => remove(T.skills, c.id)} aria-label={`Supprimer ${c.name}`}>×</button>
          </li>
        ))}
      </ul>}
      {list.length === 0 && <p className="text-sm text-muted">Liste tes compétences avec ton niveau et tes certifications avec leur date d'expiration.</p>}
    </Card>
  );
}

// ---------- Portfolio ----------

function Portfolio() {
  const list = [...useListe<Projet>(T.portfolio)].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  const [edit, setEdit] = useState<Rec<Projet> | "new" | null>(null);
  return (
    <Card title="Portfolio" action={<button className="btn-accent" onClick={() => setEdit("new")}>+ Projet</button>}>
      {edit && <ProjetForm key={edit === "new" ? "new" : edit.id} p={edit === "new" ? null : edit} onDone={() => setEdit(null)} />}
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {list.map((p) => (
          <li key={p.id} className="flex flex-col gap-2 rounded-xl border border-line p-3">
            <div className="flex items-start gap-2">
              <p className="flex-1 font-medium">{p.title}{p.date && <span className="block text-xs font-normal text-muted">{mois(p.date)}</span>}</p>
              <button className="btn-ghost btn-sm" onClick={() => setEdit(p)} aria-label={`Modifier ${p.title}`}>Modifier</button>
            </div>
            {p.description && <div className="text-sm text-muted"><Markdown text={p.description} /></div>}
            {p.tech.length > 0 && <p className="flex flex-wrap gap-1">{p.tech.map((t) => <span key={t} className="badge">{t}</span>)}</p>}
            <p className="flex gap-3 text-sm">
              {http(p.url) && <ExtLink href={http(p.url)}>Voir</ExtLink>}
              {http(p.repo) && <ExtLink href={http(p.repo)}>Code</ExtLink>}
            </p>
          </li>
        ))}
      </ul>
      {list.length === 0 && !edit && <p className="text-sm text-muted">Tes projets avec leurs technos et leurs liens : à montrer en entretien et à citer dans le prompt.</p>}
    </Card>
  );
}

function ProjetForm({ p, onDone }: { p: Rec<Projet> | null; onDone: () => void }) {
  const [f, setF] = useState({ title: p?.title ?? "", description: p?.description ?? "", url: p?.url ?? "", repo: p?.repo ?? "", tech: p?.tech.join(", ") ?? "", date: p?.date ?? "" });
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!f.title.trim()) return;
    const data: Projet = { title: f.title.trim(), description: f.description.trim() || undefined, url: f.url.trim() || undefined, repo: f.repo.trim() || undefined, date: f.date || undefined,
      tech: [...new Set(f.tech.split(",").map((t) => t.trim()).filter(Boolean))] };
    if (p) await patch<Projet>(T.portfolio, p.id, data);
    else await save<Projet>(T.portfolio, data);
    onDone();
  }
  return (
    <form onSubmit={submit} className="mb-4 grid grid-cols-1 gap-2 rounded-xl border border-line p-3 sm:grid-cols-2" aria-label={p ? `Modifier ${p.title}` : "Nouveau projet"}>
      <label className="flex flex-col gap-1"><span className="label">Titre</span><input className="input" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
      <label className="flex flex-col gap-1"><span className="label">Date</span><input className="input" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
      <label className="flex flex-col gap-1 sm:col-span-2"><span className="label">Description (Markdown)</span><textarea className="input" rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
      <label className="flex flex-col gap-1 sm:col-span-2"><span className="label">Technos (séparées par des virgules)</span><input className="input" value={f.tech} onChange={(e) => setF({ ...f, tech: e.target.value })} placeholder="React, Docker, PostgreSQL" /></label>
      <label className="flex flex-col gap-1"><span className="label">Lien de démo</span><input className="input" type="url" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></label>
      <label className="flex flex-col gap-1"><span className="label">Lien du code</span><input className="input" type="url" value={f.repo} onChange={(e) => setF({ ...f, repo: e.target.value })} /></label>
      <div className="flex gap-2 sm:col-span-2">
        <button className="btn-accent">Enregistrer</button>
        <button type="button" className="btn-ghost" onClick={onDone}>Annuler</button>
        {p && <button type="button" className="btn-ghost ml-auto hover:text-coral" onClick={() => { if (confirm(`Supprimer ${p.title} ?`)) { void remove(T.portfolio, p.id); onDone(); } }}>Supprimer</button>}
      </div>
    </form>
  );
}
