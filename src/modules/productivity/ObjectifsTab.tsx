import { useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { alive, db, patch, remove, save, table } from "../../core/db";
import { todayKey } from "../../core/platform";
import { avancement, partAnnee, rythme, type ObjectifAn } from "./vie";

const RYTHME = {
  avance: { l: "En avance", c: "var(--color-mint)" },
  temps: { l: "Dans les temps", c: "var(--color-sky)" },
  retard: { l: "En retard", c: "var(--color-amber)" },
  fait: { l: "Atteint", c: "var(--color-lime)" },
};

/** Relit l'objectif avant d'écrire : deux modifications rapides ne s'écrasent pas. */
const maj = (id: string, f: (o: ObjectifAn) => Partial<ObjectifAn>) =>
  db.transaction("rw", "prod_objectifs", async () => {
    const o = await table<ObjectifAn>("prod_objectifs").get(id);
    if (o && !o.deleted) await patch<ObjectifAn>("prod_objectifs", id, f(o));
  });

function Formulaire({ o, year, onDone }: { o?: ObjectifAn & { id: string }; year: number; onDone: () => void }) {
  const [title, setTitle] = useState(o?.title ?? "");
  const [chiffre, setChiffre] = useState(!!o?.target || !o);
  const [target, setTarget] = useState(o?.target ?? 12);
  const [unit, setUnit] = useState(o?.unit ?? "");
  const [err, setErr] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    if (chiffre && !(target > 0)) { setErr("Indique une cible supérieure à 0, ou choisis « Par étapes »."); return; }
    const f = { title: title.trim(), target: chiffre && target > 0 ? target : undefined, unit: chiffre ? unit.trim() || undefined : undefined };
    if (o) await patch<ObjectifAn>("prod_objectifs", o.id, f);
    else await save<ObjectifAn>("prod_objectifs", { ...f, year, progress: 0, steps: [] });
    onDone();
  }
  return (
    <form onSubmit={submit} className="panel flex flex-col gap-3 p-4" aria-label={o ? "Modifier l'objectif" : "Nouvel objectif"}>
      <label className="label">Objectif<input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="ex. Lire 12 livres" required autoFocus /></label>
      <fieldset className="flex flex-wrap gap-3 text-sm">
        <legend className="label mb-1">Suivi</legend>
        <label className="flex items-center gap-2"><input type="radio" name="suivi" checked={chiffre} onChange={() => setChiffre(true)} /> Chiffré</label>
        <label className="flex items-center gap-2"><input type="radio" name="suivi" checked={!chiffre} onChange={() => setChiffre(false)} /> Par étapes</label>
      </fieldset>
      {chiffre && (
        <div className="grid grid-cols-2 gap-3">
          <label className="label">Cible<input type="number" min={1} required className="input" value={target || ""} onChange={(e) => { setTarget(Number(e.target.value)); setErr(""); }} aria-invalid={!!err} /></label>
          <label className="label">Unité<input className="input" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="livres, km, €…" /></label>
        </div>
      )}
      {err && <p role="alert" className="text-sm text-coral">{err}</p>}
      <div className="flex gap-2">
        <button className="btn btn-accent">{o ? "Enregistrer" : "Ajouter"}</button>
        <button type="button" className="btn-ghost" onClick={onDone}>Annuler</button>
        {o && <button type="button" className="btn-ghost ml-auto hover:text-coral" onClick={() => { void remove("prod_objectifs", o.id); onDone(); }}>Supprimer l'objectif</button>}
      </div>
    </form>
  );
}

function Carte({ o, today, onEdit }: { o: ObjectifAn & { id: string }; today: string; onEdit: () => void }) {
  const [etape, setEtape] = useState("");
  const a = avancement(o);
  const r = RYTHME[rythme(o, today)];
  const enCours = o.year === Number(today.slice(0, 4));
  return (
    <article className="panel flex flex-col gap-3 p-4" aria-label={o.title}>
      <div className="flex items-start justify-between gap-2">
        <button className="text-left font-semibold hover:underline" onClick={onEdit}>{o.title}</button>
        {enCours && <span className="badge shrink-0" style={{ color: r.c, borderColor: r.c }}>{r.l}</span>}
      </div>
      <div className="relative h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-label={`Avancement de ${o.title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(a * 100)}>
        <div className="h-full bg-[var(--accent)]" style={{ width: `${a * 100}%` }} />
        {enCours && <div className="absolute inset-y-0 w-0.5 bg-text/60" style={{ left: `${partAnnee(o.year, today) * 100}%` }} title="Part de l'année écoulée" />}
      </div>
      {o.target ? (
        <div className="flex items-center gap-2">
          <button className="btn btn-sm" aria-label={`Retirer 1 à ${o.title}`} onClick={() => maj(o.id, (x) => ({ progress: Math.max(0, (x.progress ?? 0) - 1) }))}>−</button>
          <p className="flex-1 text-center tabular-nums"><strong>{o.progress ?? 0}</strong> / {o.target} {o.unit}</p>
          <button className="btn btn-sm" aria-label={`Ajouter 1 à ${o.title}`} onClick={() => maj(o.id, (x) => ({ progress: (x.progress ?? 0) + 1 }))}>+</button>
        </div>
      ) : (
        <>
          <ul className="flex flex-col gap-1">
            {(o.steps ?? []).map((s, i) => {
              // étape repérée par son id (ou son texte pour les plus anciennes), jamais par sa position
              const meme = (y: { id?: string; text: string }) => (s.id ? y.id === s.id : !y.id && y.text === s.text);
              return (
              <li key={s.id ?? i} className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={s.done} aria-label={s.text}
                  onChange={(e) => { const done = e.target.checked; void maj(o.id, (x) => ({ steps: (x.steps ?? []).map((y) => (meme(y) ? { ...y, done } : y)) })); }} />
                <span className={`flex-1 ${s.done ? "text-muted line-through" : ""}`}>{s.text}</span>
                <button className="text-muted hover:text-coral" aria-label={`Retirer l'étape ${s.text}`} onClick={() => maj(o.id, (x) => ({ steps: (x.steps ?? []).filter((y) => !meme(y)) }))}>×</button>
              </li>
              );
            })}
          </ul>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const t = etape.trim(); if (!t) return; setEtape(""); void maj(o.id, (x) => ({ steps: [...(x.steps ?? []), { id: crypto.randomUUID(), text: t, done: false }] })); }}>
            <input className="input" value={etape} onChange={(e) => setEtape(e.target.value)} placeholder="Nouvelle étape + Entrée" aria-label={`Nouvelle étape pour ${o.title}`} />
          </form>
        </>
      )}
    </article>
  );
}

/** Objectifs de l'année : chiffrés ou par étapes, avec le rythme par rapport à l'année écoulée. */
export function ObjectifsTab() {
  const today = todayKey();
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const all = useLiveQuery(() => alive<ObjectifAn>("prod_objectifs").toArray(), []);
  const [edit, setEdit] = useState<(ObjectifAn & { id: string }) | "new" | null>(null);
  const liste = (all ?? []).filter((o) => o.year === year).sort((a, b) => a.title.localeCompare(b.title, "fr"));
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-sm" aria-label="Année précédente" onClick={() => setYear(year - 1)}>←</button>
        <h3 className="font-semibold tabular-nums">{year}</h3>
        <button className="btn btn-sm" aria-label="Année suivante" onClick={() => setYear(year + 1)}>→</button>
        <button className="btn btn-accent ml-auto" onClick={() => setEdit("new")}>+ Objectif</button>
      </div>
      {edit && <Formulaire key={edit === "new" ? "new" : edit.id} o={edit === "new" ? undefined : edit} year={year} onDone={() => setEdit(null)} />}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {liste.map((o) => <Carte key={o.id} o={o} today={today} onEdit={() => setEdit(o)} />)}
      </div>
      {all && !liste.length && <p className="text-sm text-muted">Aucun objectif pour {year}. Ajoute-en un : chiffré (12 livres, 500 km) ou par étapes.</p>}
    </div>
  );
}
